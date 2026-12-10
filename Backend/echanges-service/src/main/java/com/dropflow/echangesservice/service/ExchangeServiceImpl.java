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
import com.dropflow.echangesservice.exception.DuplicateExchangeException;
import com.dropflow.echangesservice.exception.ExchangeNotFoundException;
import com.dropflow.echangesservice.exception.InvalidStateTransitionException;
import com.dropflow.echangesservice.mapper.ExchangeMapper;
import com.dropflow.echangesservice.repository.ExchangeRequestRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.util.List;

import static com.dropflow.echangesservice.repository.ExchangeRequestSpecifications.withFilters;

/**
 * Business rules of the exchange lifecycle. Every status change goes through
 * {@link #transition}, which enforces {@link ExchangeStatus#canTransitionTo}.
 */
@Slf4j
@Service
@RequiredArgsConstructor
@Transactional
public class ExchangeServiceImpl implements ExchangeService {

    private final ExchangeRequestRepository exchangeRepository;
    private final ExchangeMapper mapper;
    private final Clock clock;

    @Override
    public ExchangeResponse create(CreateExchangeRequest request) {
        ExchangeRequest exchange = mapper.toEntity(request);

        if (exchangeRepository.existsByOrderIdAndProductIdAndStatusIn(
                exchange.getOrderId(), exchange.getProductId(), ExchangeStatus.openStatuses())) {
            throw new DuplicateExchangeException(exchange.getOrderId(), exchange.getProductId());
        }

        exchange.setStatus(ExchangeStatus.PENDING_VERIFICATION);
        // S6: Feign call to commandes-service (order DELIVERED?) and produits-service;
        // Resilience4j fallback keeps UNVERIFIED instead of blocking the user.
        exchange.setOrderVerification(OrderVerification.UNVERIFIED);

        ExchangeRequest saved = exchangeRepository.save(exchange);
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
        log.info("Exchange {} inspected by {}: {} (restock={})", id, request.inspectorAgentId(),
                request.itemCondition(), request.restockEligible());
        return mapper.toStatusResponse(exchange);
    }

    @Override
    public ExchangeStatusResponse approve(Long id, ApproveRequest request) {
        ExchangeRequest exchange = load(id);
        transition(exchange, ExchangeStatus.APPROVED);
        // S6: if orderVerification is UNVERIFIED, re-check commandes-service;
        // still unreachable -> DependencyUnavailableException (503).
        decide(exchange, request.decidedBy(), request.comment());
        exchangeRepository.saveAndFlush(exchange);
        // S7: publish EXCHANGE_APPROVED (M4 reship, M1 deduct replacement / restock returned item)
        //     and EXCHANGE_LOGGED (M7 audit).
        log.info("Exchange {} approved by {}", id, request.decidedBy());
        return mapper.toStatusResponse(exchange);
    }

    @Override
    public ExchangeStatusResponse reject(Long id, RejectRequest request) {
        ExchangeRequest exchange = load(id);
        transition(exchange, ExchangeStatus.REJECTED);
        decide(exchange, request.decidedBy(), request.reason());
        exchangeRepository.saveAndFlush(exchange);
        log.info("Exchange {} rejected by {}: {}", id, request.decidedBy(), request.reason());
        return mapper.toStatusResponse(exchange);
    }

    @Override
    public ExchangeStatusResponse cancel(Long id, CancelRequest request) {
        ExchangeRequest exchange = load(id);
        transition(exchange, ExchangeStatus.CANCELLED);
        decide(exchange, request.cancelledBy(), request.reason());
        exchangeRepository.saveAndFlush(exchange);
        log.info("Exchange {} cancelled by {}", id, request.cancelledBy());
        return mapper.toStatusResponse(exchange);
    }

    private ExchangeRequest load(Long id) {
        return exchangeRepository.findWithInspectionById(id)
                .orElseThrow(() -> new ExchangeNotFoundException(id));
    }

    private static void transition(ExchangeRequest exchange, ExchangeStatus target) {
        ExchangeStatus current = exchange.getStatus();
        if (!current.canTransitionTo(target)) {
            throw new InvalidStateTransitionException(exchange.getId(), current, target);
        }
        exchange.setStatus(target);
    }

    private void decide(ExchangeRequest exchange, String decidedBy, String reason) {
        exchange.setDecidedBy(decidedBy.trim());
        exchange.setDecisionReason(reason);
        exchange.setDecidedAt(Instant.now(clock));
    }
}
