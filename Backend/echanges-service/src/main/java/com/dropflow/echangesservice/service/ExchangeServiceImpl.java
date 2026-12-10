package com.dropflow.echangesservice.service;

import com.dropflow.echangesservice.dto.ApproveRequest;
import com.dropflow.echangesservice.dto.CancelRequest;
import com.dropflow.echangesservice.dto.CreateExchangeRequest;
import com.dropflow.echangesservice.dto.ExchangeResponse;
import com.dropflow.echangesservice.dto.ExchangeStatusResponse;
import com.dropflow.echangesservice.dto.InspectionRequest;
import com.dropflow.echangesservice.dto.RejectRequest;
import com.dropflow.echangesservice.entity.ExchangeRequest;
import com.dropflow.echangesservice.entity.enums.ExchangeStatus;
import com.dropflow.echangesservice.entity.enums.OrderVerification;
import com.dropflow.echangesservice.client.dto.ProductAvailability;
import com.dropflow.echangesservice.exception.DependencyUnavailableException;
import com.dropflow.echangesservice.exception.DuplicateExchangeException;
import com.dropflow.echangesservice.exception.ExchangeNotFoundException;
import com.dropflow.echangesservice.exception.InvalidStateTransitionException;
import com.dropflow.echangesservice.exception.OrderNotEligibleException;
import com.dropflow.echangesservice.exception.ReplacementUnavailableException;
import com.dropflow.echangesservice.event.ExchangeApprovedEvent;
import com.dropflow.echangesservice.event.ExchangeLoggedEvent;
import com.dropflow.echangesservice.integration.OrderCheck;
import com.dropflow.echangesservice.integration.OrderVerifier;
import com.dropflow.echangesservice.integration.StockChecker;
import com.dropflow.echangesservice.mapper.ExchangeMapper;
import com.dropflow.echangesservice.repository.ExchangeRequestRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.util.List;

import static com.dropflow.echangesservice.repository.ExchangeRequestSpecifications.withFilters;

/**
 * Business rules of the exchange lifecycle. Every status change goes through
 * {@link #transition}, which enforces {@link ExchangeStatus#canTransitionTo}.
 * <p>
 * Each change also raises S7 events (event package); they reach RabbitMQ only once the transaction commits.
 */
@Slf4j
@Service
@RequiredArgsConstructor
@Transactional
public class ExchangeServiceImpl implements ExchangeService {

    private final ExchangeRequestRepository exchangeRepository;
    private final ExchangeMapper mapper;
    private final Clock clock;
    private final OrderVerifier orderVerifier;
    private final StockChecker stockChecker;
    private final ApplicationEventPublisher events;

    @Override
    public ExchangeResponse create(CreateExchangeRequest request) {
        ExchangeRequest exchange = mapper.toEntity(request);

        if (exchangeRepository.existsByOrderIdAndProductIdAndStatusIn(
                exchange.getOrderId(), exchange.getProductId(), ExchangeStatus.openStatuses())) {
            throw new DuplicateExchangeException(exchange.getOrderId(), exchange.getProductId());
        }

        // M3 check. If commandes-service is down the fallback answers UNAVAILABLE: the request is still
        // accepted, but stays UNVERIFIED and is checked again on approval.
        OrderCheck check = orderVerifier.check(exchange.getOrderId(), exchange.getProductId(), exchange.getQuantity());
        if (check.isRejection()) {
            throw new OrderNotEligibleException(exchange.getOrderId(), exchange.getProductId(), check, HttpStatus.BAD_REQUEST);
        }
        exchange.setStatus(ExchangeStatus.PENDING_VERIFICATION);
        exchange.setOrderVerification(check == OrderCheck.VERIFIED ? OrderVerification.VERIFIED : OrderVerification.UNVERIFIED);

        ExchangeRequest saved = exchangeRepository.save(exchange);
        events.publishEvent(ExchangeLoggedEvent.of(saved, saved.getRequestedBy(), null, Instant.now(clock)));
        log.info("Exchange {} created for order {} / product {}", saved.getId(), saved.getOrderId(), saved.getProductId());
        return mapper.toResponse(saved);
    }

    @Override
    @Transactional(readOnly = true)
    public List<ExchangeResponse> findAll(ExchangeStatus status, String orderId, String merchantId) {
        return exchangeRepository.findAll(withFilters(status, orderId, merchantId),
                        Sort.by(Sort.Direction.DESC, "createdAt").and(Sort.by(Sort.Direction.DESC, "id")))
                .stream()
                .map(mapper::toResponse)
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public ExchangeResponse findById(Long id) {
        return mapper.toResponse(load(id));
    }

    @Override
    public ExchangeStatusResponse inspect(Long id, InspectionRequest request) {
        ExchangeRequest exchange = load(id);
        transition(exchange, ExchangeStatus.INSPECTED);
        exchange.attachInspection(mapper.toEntity(request));
        exchangeRepository.saveAndFlush(exchange);
        events.publishEvent(ExchangeLoggedEvent.of(exchange, request.inspectorAgentId(), request.notes(), Instant.now(clock)));
        log.info("Exchange {} inspected by {}: {} (restock={})", id, request.inspectorAgentId(),
                request.itemCondition(), request.restockEligible());
        return mapper.toStatusResponse(exchange);
    }

    @Override
    public ExchangeStatusResponse approve(Long id, ApproveRequest request) {
        ExchangeRequest exchange = load(id);
        requireTransition(exchange, ExchangeStatus.APPROVED);
        verifyOrderBeforeApproval(exchange);
        requireReplacementInStock(exchange);
        transition(exchange, ExchangeStatus.APPROVED);
        decide(exchange, request.decidedBy(), request.comment());
        exchangeRepository.saveAndFlush(exchange);
        // M4 ships the replacement; M1 deducts it and restocks the returned unit if eligible. M7 logs it.
        events.publishEvent(ExchangeApprovedEvent.of(exchange, exchange.getDecidedAt()));
        events.publishEvent(ExchangeLoggedEvent.of(exchange, request.decidedBy(), request.comment(), exchange.getDecidedAt()));
        log.info("Exchange {} approved by {}", id, request.decidedBy());
        return mapper.toStatusResponse(exchange);
    }

    @Override
    public ExchangeStatusResponse reject(Long id, RejectRequest request) {
        ExchangeRequest exchange = load(id);
        transition(exchange, ExchangeStatus.REJECTED);
        decide(exchange, request.decidedBy(), request.reason());
        exchangeRepository.saveAndFlush(exchange);
        events.publishEvent(ExchangeLoggedEvent.of(exchange, request.decidedBy(), request.reason(), exchange.getDecidedAt()));
        log.info("Exchange {} rejected by {}: {}", id, request.decidedBy(), request.reason());
        return mapper.toStatusResponse(exchange);
    }

    @Override
    public ExchangeStatusResponse cancel(Long id, CancelRequest request) {
        ExchangeRequest exchange = load(id);
        transition(exchange, ExchangeStatus.CANCELLED);
        decide(exchange, request.cancelledBy(), request.reason());
        exchangeRepository.saveAndFlush(exchange);
        events.publishEvent(ExchangeLoggedEvent.of(exchange, request.cancelledBy(), request.reason(), exchange.getDecidedAt()));
        log.info("Exchange {} cancelled by {}", id, request.cancelledBy());
        return mapper.toStatusResponse(exchange);
    }

    private ExchangeRequest load(Long id) {
        return exchangeRepository.findWithInspectionById(id)
                .orElseThrow(() -> new ExchangeNotFoundException(id));
    }

    /** A request created while M3 was down must be verified before anything is shipped. */
    private void verifyOrderBeforeApproval(ExchangeRequest exchange) {
        if (exchange.getOrderVerification() == OrderVerification.VERIFIED) {
            return;
        }
        OrderCheck check = orderVerifier.check(exchange.getOrderId(), exchange.getProductId(), exchange.getQuantity());
        if (check == OrderCheck.UNAVAILABLE) {
            throw new DependencyUnavailableException(OrderVerifier.BREAKER,
                    "Order " + exchange.getOrderId() + " could not be verified: commandes-service is unavailable, retry later");
        }
        if (check.isRejection()) {
            throw new OrderNotEligibleException(exchange.getOrderId(), exchange.getProductId(), check, HttpStatus.CONFLICT);
        }
        exchange.setOrderVerification(OrderVerification.VERIFIED);
    }

    private void requireReplacementInStock(ExchangeRequest exchange) {
        String productId = exchange.getReplacementProductId();
        ProductAvailability availability = stockChecker.availability(productId, exchange.getQuantity())
                .orElseThrow(() -> new DependencyUnavailableException(StockChecker.BREAKER,
                        "Stock of " + productId + " could not be checked: produits-service is unavailable, retry later"));
        if (!availability.available()) {
            throw new ReplacementUnavailableException(productId, exchange.getQuantity(), availability.stock());
        }
    }

    private static void requireTransition(ExchangeRequest exchange, ExchangeStatus target) {
        ExchangeStatus current = exchange.getStatus();
        if (!current.canTransitionTo(target)) {
            throw new InvalidStateTransitionException(exchange.getId(), current, target);
        }
    }

    private static void transition(ExchangeRequest exchange, ExchangeStatus target) {
        requireTransition(exchange, target);
        exchange.setStatus(target);
    }

    private void decide(ExchangeRequest exchange, String decidedBy, String reason) {
        exchange.setDecidedBy(decidedBy.trim());
        exchange.setDecisionReason(reason);
        exchange.setDecidedAt(Instant.now(clock));
    }
}
