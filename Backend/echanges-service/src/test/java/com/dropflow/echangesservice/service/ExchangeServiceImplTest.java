package com.dropflow.echangesservice.service;

import com.dropflow.echangesservice.client.dto.ProductAvailability;
import com.dropflow.echangesservice.dto.ApproveRequest;
import com.dropflow.echangesservice.dto.CancelRequest;
import com.dropflow.echangesservice.dto.CreateExchangeRequest;
import com.dropflow.echangesservice.dto.ExchangeResponse;
import com.dropflow.echangesservice.dto.ExchangeStatusResponse;
import com.dropflow.echangesservice.dto.InspectionRequest;
import com.dropflow.echangesservice.dto.RejectRequest;
import com.dropflow.echangesservice.entity.ExchangeRequest;
import com.dropflow.echangesservice.event.ExchangeApprovedEvent;
import com.dropflow.echangesservice.event.ExchangeLoggedEvent;
import com.dropflow.echangesservice.entity.enums.ExchangeReason;
import com.dropflow.echangesservice.entity.enums.ExchangeStatus;
import com.dropflow.echangesservice.entity.enums.ItemCondition;
import com.dropflow.echangesservice.entity.enums.OrderVerification;
import com.dropflow.echangesservice.exception.DependencyUnavailableException;
import com.dropflow.echangesservice.exception.DuplicateExchangeException;
import com.dropflow.echangesservice.exception.ExchangeNotFoundException;
import com.dropflow.echangesservice.exception.InvalidStateTransitionException;
import com.dropflow.echangesservice.exception.OrderNotEligibleException;
import com.dropflow.echangesservice.exception.ReplacementUnavailableException;
import com.dropflow.echangesservice.integration.OrderCheck;
import com.dropflow.echangesservice.integration.OrderVerifier;
import com.dropflow.echangesservice.integration.StockChecker;
import com.dropflow.echangesservice.mapper.ExchangeMapper;
import com.dropflow.echangesservice.repository.ExchangeRequestRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.atLeastOnce;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ExchangeServiceImplTest {

    private static final Instant NOW = Instant.parse("2026-12-10T10:00:00Z");

    @Mock
    private ExchangeRequestRepository repository;

    @Mock
    private OrderVerifier orderVerifier;

    @Mock
    private StockChecker stockChecker;

    @Mock
    private ApplicationEventPublisher events;

    private ExchangeServiceImpl service;

    @BeforeEach
    void setUp() {
        service = new ExchangeServiceImpl(repository, new ExchangeMapper(), Clock.fixed(NOW, ZoneOffset.UTC),
                orderVerifier, stockChecker, events);
    }

    private void orderCheckReturns(OrderCheck check) {
        when(orderVerifier.check(eq("ord_1"), eq("prd_1"), eq(1))).thenReturn(check);
    }

    private void stockOf(String productId, int stock) {
        when(stockChecker.availability(eq(productId), anyInt()))
                .thenReturn(Optional.of(new ProductAvailability(productId, stock >= 1, stock)));
    }

    private ExchangeRequest existing(ExchangeStatus status) {
        ExchangeRequest e = new ExchangeRequest();
        e.setId(19L);
        e.setOrderId("ord_1");
        e.setProductId("prd_1");
        e.setMerchantId("mrc_1");
        e.setRequestedBy("agt_call_07");
        e.setReason(ExchangeReason.WRONG_SIZE);
        e.setQuantity(1);
        e.setReplacementProductId("prd_1");
        e.setStatus(status);
        e.setOrderVerification(OrderVerification.UNVERIFIED);
        if (status == ExchangeStatus.INSPECTED) {
            e.attachInspection(new ExchangeMapper().toEntity(intactInspection()));
        }
        when(repository.findWithInspectionById(19L)).thenReturn(Optional.of(e));
        return e;
    }

    private static InspectionRequest intactInspection() {
        return new InspectionRequest("agt_log_03", ItemCondition.INTACT_SEALED, true, null);
    }

    /** Every event the service raised, in order. */
    private List<Object> publishedEvents() {
        ArgumentCaptor<Object> captor = ArgumentCaptor.forClass(Object.class);
        verify(events, atLeastOnce()).publishEvent(captor.capture());
        return captor.getAllValues();
    }

    @Nested
    class Create {

        private final CreateExchangeRequest body = new CreateExchangeRequest(
                " ord_1 ", "prd_1", "mrc_1", "agt_call_07", ExchangeReason.WRONG_SIZE, null, 1, null);

        private void noDuplicateAndSaveAssignsId() {
            when(repository.existsByOrderIdAndProductIdAndStatusIn(eq("ord_1"), eq("prd_1"), anyCollection()))
                    .thenReturn(false);
            when(repository.save(any(ExchangeRequest.class))).thenAnswer(inv -> {
                ExchangeRequest e = inv.getArgument(0);
                e.setId(1L);
                return e;
            });
        }

        @Test
        void verifiedByM3StartsPendingAndVerified() {
            noDuplicateAndSaveAssignsId();
            orderCheckReturns(OrderCheck.VERIFIED);

            ExchangeResponse response = service.create(body);

            assertThat(response.status()).isEqualTo(ExchangeStatus.PENDING_VERIFICATION);
            assertThat(response.orderVerification()).isEqualTo(OrderVerification.VERIFIED);
            assertThat(response.orderId()).isEqualTo("ord_1");
            assertThat(response.replacementProductId()).isEqualTo("prd_1");
        }

        @Test
        void m3DownStillAcceptsButUnverified() {
            noDuplicateAndSaveAssignsId();
            orderCheckReturns(OrderCheck.UNAVAILABLE);

            ExchangeResponse response = service.create(body);

            assertThat(response.status()).isEqualTo(ExchangeStatus.PENDING_VERIFICATION);
            assertThat(response.orderVerification()).isEqualTo(OrderVerification.UNVERIFIED);
        }

        @ParameterizedTest
        @EnumSource(value = OrderCheck.class, names = {"VERIFIED", "UNAVAILABLE"}, mode = EnumSource.Mode.EXCLUDE)
        void refusedWhenM3SaysNo(OrderCheck check) {
            when(repository.existsByOrderIdAndProductIdAndStatusIn(eq("ord_1"), eq("prd_1"), anyCollection()))
                    .thenReturn(false);
            orderCheckReturns(check);

            assertThatThrownBy(() -> service.create(body))
                    .isInstanceOfSatisfying(OrderNotEligibleException.class, ex -> {
                        assertThat(ex.getCheck()).isEqualTo(check);
                        assertThat(ex.getStatus()).isEqualTo(HttpStatus.BAD_REQUEST);
                    });
            verify(repository, never()).save(any());
        }

        @Test
        void refusesDuplicateOpenRequest() {
            when(repository.existsByOrderIdAndProductIdAndStatusIn(eq("ord_1"), eq("prd_1"), anyCollection()))
                    .thenReturn(true);

            assertThatThrownBy(() -> service.create(body)).isInstanceOf(DuplicateExchangeException.class);
            verify(repository, never()).save(any());
            verify(orderVerifier, never()).check(anyString(), anyString(), anyInt());
        }
    }

    @Nested
    class Inspect {

        @Test
        void pendingBecomesInspectedWithReport() {
            ExchangeRequest e = existing(ExchangeStatus.PENDING_VERIFICATION);

            ExchangeStatusResponse response = service.inspect(19L, intactInspection());

            assertThat(response).isEqualTo(new ExchangeStatusResponse(19L, ExchangeStatus.INSPECTED));
            assertThat(e.getInspection().getInspectorAgentId()).isEqualTo("agt_log_03");
            assertThat(e.getInspection().getExchangeRequest()).isSameAs(e);
        }

        @ParameterizedTest
        @EnumSource(value = ExchangeStatus.class, names = "PENDING_VERIFICATION", mode = EnumSource.Mode.EXCLUDE)
        void refusedFromAnyOtherStatus(ExchangeStatus status) {
            existing(status);

            assertThatThrownBy(() -> service.inspect(19L, intactInspection()))
                    .isInstanceOf(InvalidStateTransitionException.class);
        }

        @Test
        void unknownIdIsNotFound() {
            when(repository.findWithInspectionById(99L)).thenReturn(Optional.empty());

            assertThatThrownBy(() -> service.inspect(99L, intactInspection()))
                    .isInstanceOf(ExchangeNotFoundException.class);
        }
    }

    @Nested
    class Approve {

        @Test
        void inspectedBecomesApprovedWithDecision() {
            ExchangeRequest e = existing(ExchangeStatus.INSPECTED);
            e.setOrderVerification(OrderVerification.VERIFIED);
            stockOf("prd_1", 50);

            ExchangeStatusResponse response = service.approve(19L, new ApproveRequest("adm_01", "ok"));

            assertThat(response.status()).isEqualTo(ExchangeStatus.APPROVED);
            assertThat(e.getDecidedBy()).isEqualTo("adm_01");
            assertThat(e.getDecisionReason()).isEqualTo("ok");
            assertThat(e.getDecidedAt()).isEqualTo(NOW);
            verify(orderVerifier, never()).check(anyString(), anyString(), anyInt());
        }

        @Test
        void unverifiedIsCheckedAgainAndBecomesVerified() {
            ExchangeRequest e = existing(ExchangeStatus.INSPECTED);
            orderCheckReturns(OrderCheck.VERIFIED);
            stockOf("prd_1", 50);

            service.approve(19L, new ApproveRequest("adm_01", null));

            assertThat(e.getStatus()).isEqualTo(ExchangeStatus.APPROVED);
            assertThat(e.getOrderVerification()).isEqualTo(OrderVerification.VERIFIED);
        }

        @Test
        void unverifiedAndM3StillDownIs503AndNothingChanges() {
            ExchangeRequest e = existing(ExchangeStatus.INSPECTED);
            orderCheckReturns(OrderCheck.UNAVAILABLE);

            assertThatThrownBy(() -> service.approve(19L, new ApproveRequest("adm_01", null)))
                    .isInstanceOfSatisfying(DependencyUnavailableException.class,
                            ex -> assertThat(ex.getDependency()).isEqualTo("commandes-service"));
            assertThat(e.getStatus()).isEqualTo(ExchangeStatus.INSPECTED);
            verify(repository, never()).saveAndFlush(any());
            verify(stockChecker, never()).availability(anyString(), anyInt());
        }

        @Test
        void unverifiedAndM3SaysNoIs409() {
            existing(ExchangeStatus.INSPECTED);
            orderCheckReturns(OrderCheck.NOT_DELIVERED);

            assertThatThrownBy(() -> service.approve(19L, new ApproveRequest("adm_01", null)))
                    .isInstanceOfSatisfying(OrderNotEligibleException.class,
                            ex -> assertThat(ex.getStatus()).isEqualTo(HttpStatus.CONFLICT));
        }

        @Test
        void replacementOutOfStockIs409() {
            ExchangeRequest e = existing(ExchangeStatus.INSPECTED);
            e.setOrderVerification(OrderVerification.VERIFIED);
            stockOf("prd_1", 0);

            assertThatThrownBy(() -> service.approve(19L, new ApproveRequest("adm_01", null)))
                    .isInstanceOfSatisfying(ReplacementUnavailableException.class,
                            ex -> assertThat(ex.getStock()).isZero());
            assertThat(e.getStatus()).isEqualTo(ExchangeStatus.INSPECTED);
            verify(repository, never()).saveAndFlush(any());
        }

        @Test
        void m1DownIs503() {
            ExchangeRequest e = existing(ExchangeStatus.INSPECTED);
            e.setOrderVerification(OrderVerification.VERIFIED);
            when(stockChecker.availability(anyString(), anyInt())).thenReturn(Optional.empty());

            assertThatThrownBy(() -> service.approve(19L, new ApproveRequest("adm_01", null)))
                    .isInstanceOfSatisfying(DependencyUnavailableException.class,
                            ex -> assertThat(ex.getDependency()).isEqualTo("produits-service"));
        }

        @ParameterizedTest
        @EnumSource(value = ExchangeStatus.class, names = "INSPECTED", mode = EnumSource.Mode.EXCLUDE)
        void refusedUnlessInspected(ExchangeStatus status) {
            ExchangeRequest e = existing(status);

            assertThatThrownBy(() -> service.approve(19L, new ApproveRequest("adm_01", null)))
                    .isInstanceOf(InvalidStateTransitionException.class)
                    .hasMessageContaining(status.name());
            assertThat(e.getStatus()).isEqualTo(status);
            verify(repository, never()).saveAndFlush(any());
            verify(orderVerifier, never()).check(anyString(), anyString(), anyInt());
        }
    }

    @Nested
    class Reject {

        @ParameterizedTest
        @EnumSource(value = ExchangeStatus.class, names = {"PENDING_VERIFICATION", "INSPECTED"})
        void allowedBeforeDecision(ExchangeStatus status) {
            ExchangeRequest e = existing(status);

            ExchangeStatusResponse response = service.reject(19L, new RejectRequest("adm_01", "Damaged by customer"));

            assertThat(response.status()).isEqualTo(ExchangeStatus.REJECTED);
            assertThat(e.getDecisionReason()).isEqualTo("Damaged by customer");
        }

        @ParameterizedTest
        @EnumSource(value = ExchangeStatus.class, names = {"APPROVED", "REJECTED", "CANCELLED"})
        void refusedFromFinalStatus(ExchangeStatus status) {
            existing(status);

            assertThatThrownBy(() -> service.reject(19L, new RejectRequest("adm_01", "x")))
                    .isInstanceOf(InvalidStateTransitionException.class)
                    .hasMessageContaining("final status");
        }
    }

    @Nested
    class Cancel {

        @Test
        void allowedOnlyBeforeInspection() {
            existing(ExchangeStatus.PENDING_VERIFICATION);
            assertThat(service.cancel(19L, new CancelRequest("mrc_1", null)).status())
                    .isEqualTo(ExchangeStatus.CANCELLED);
        }

        @Test
        void refusedOnceInspected() {
            existing(ExchangeStatus.INSPECTED);
            assertThatThrownBy(() -> service.cancel(19L, new CancelRequest("mrc_1", null)))
                    .isInstanceOf(InvalidStateTransitionException.class);
        }
    }

    @Nested
    class Events {

        @Test
        void createLogsPendingRequest() {
            when(repository.existsByOrderIdAndProductIdAndStatusIn(eq("ord_1"), eq("prd_1"), anyCollection()))
                    .thenReturn(false);
            when(repository.save(any(ExchangeRequest.class))).thenAnswer(inv -> {
                ExchangeRequest e = inv.getArgument(0);
                e.setId(1L);
                return e;
            });
            orderCheckReturns(OrderCheck.VERIFIED);

            service.create(new CreateExchangeRequest("ord_1", "prd_1", "mrc_1", " agt_call_07 ",
                    ExchangeReason.WRONG_SIZE, null, 1, null));

            assertThat(publishedEvents()).singleElement().isInstanceOfSatisfying(ExchangeLoggedEvent.class, ev -> {
                assertThat(ev.eventType()).isEqualTo("EXCHANGE_LOGGED");
                assertThat(ev.exchangeId()).isEqualTo(1L);
                assertThat(ev.status()).isEqualTo(ExchangeStatus.PENDING_VERIFICATION);
                assertThat(ev.actor()).isEqualTo("agt_call_07");
                assertThat(ev.occurredAt()).isEqualTo(NOW);
                assertThat(ev.eventId()).hasSize(36);
            });
        }

        @Test
        void inspectLogsInspectorAndNotes() {
            existing(ExchangeStatus.PENDING_VERIFICATION);

            service.inspect(19L, new InspectionRequest("agt_log_03", ItemCondition.DEFECTIVE, false, "Screen cracked"));

            assertThat(publishedEvents()).singleElement().isInstanceOfSatisfying(ExchangeLoggedEvent.class, ev -> {
                assertThat(ev.status()).isEqualTo(ExchangeStatus.INSPECTED);
                assertThat(ev.actor()).isEqualTo("agt_log_03");
                assertThat(ev.reason()).isEqualTo("Screen cracked");
            });
        }

        @Test
        void approvePublishesApprovedThenLogged() {
            ExchangeRequest e = existing(ExchangeStatus.INSPECTED);
            e.setOrderVerification(OrderVerification.VERIFIED);
            e.setReplacementProductId("prd_2");
            stockOf("prd_2", 50);

            service.approve(19L, new ApproveRequest("adm_01", "ok"));

            List<Object> published = publishedEvents();
            assertThat(published).hasSize(2);
            assertThat(published.get(0)).isInstanceOfSatisfying(ExchangeApprovedEvent.class, ev -> {
                assertThat(ev.eventType()).isEqualTo("EXCHANGE_APPROVED");
                assertThat(ev.exchangeId()).isEqualTo(19L);
                assertThat(ev.orderId()).isEqualTo("ord_1");
                assertThat(ev.merchantId()).isEqualTo("mrc_1");
                assertThat(ev.productId()).isEqualTo("prd_1");
                assertThat(ev.replacementProductId()).isEqualTo("prd_2");
                assertThat(ev.quantity()).isEqualTo(1);
                assertThat(ev.restock()).isTrue();
                assertThat(ev.itemCondition()).isEqualTo(ItemCondition.INTACT_SEALED);
                assertThat(ev.occurredAt()).isEqualTo(NOW);
            });
            assertThat(published.get(1)).isInstanceOfSatisfying(ExchangeLoggedEvent.class, ev -> {
                assertThat(ev.status()).isEqualTo(ExchangeStatus.APPROVED);
                assertThat(ev.actor()).isEqualTo("adm_01");
                assertThat(ev.reason()).isEqualTo("ok");
            });
        }

        @ParameterizedTest
        @EnumSource(value = ItemCondition.class, names = {"DEFECTIVE", "DAMAGED_IN_TRANSIT", "DAMAGED_BY_CUSTOMER", "MISSING_PARTS"})
        void damagedItemIsNeverRestockedEvenIfFlagged(ItemCondition condition) {
            ExchangeRequest e = existing(ExchangeStatus.INSPECTED);
            e.setOrderVerification(OrderVerification.VERIFIED);
            e.getInspection().setItemCondition(condition);
            stockOf("prd_1", 50);

            service.approve(19L, new ApproveRequest("adm_01", null));

            assertThat(publishedEvents().get(0)).isInstanceOfSatisfying(ExchangeApprovedEvent.class,
                    ev -> assertThat(ev.restock()).isFalse());
        }

        @Test
        void intactButNotEligibleIsNotRestocked() {
            ExchangeRequest e = existing(ExchangeStatus.INSPECTED);
            e.setOrderVerification(OrderVerification.VERIFIED);
            e.getInspection().setRestockEligible(false);
            stockOf("prd_1", 50);

            service.approve(19L, new ApproveRequest("adm_01", null));

            assertThat(publishedEvents().get(0)).isInstanceOfSatisfying(ExchangeApprovedEvent.class,
                    ev -> assertThat(ev.restock()).isFalse());
        }

        @Test
        void refusedApprovalPublishesNothing() {
            ExchangeRequest e = existing(ExchangeStatus.INSPECTED);
            e.setOrderVerification(OrderVerification.VERIFIED);
            stockOf("prd_1", 0);

            assertThatThrownBy(() -> service.approve(19L, new ApproveRequest("adm_01", null)))
                    .isInstanceOf(ReplacementUnavailableException.class);
            verifyNoInteractions(events);
        }

        @Test
        void rejectLogsDeciderAndReason() {
            existing(ExchangeStatus.INSPECTED);

            service.reject(19L, new RejectRequest("adm_01", "Item damaged by the customer"));

            assertThat(publishedEvents()).singleElement().isInstanceOfSatisfying(ExchangeLoggedEvent.class, ev -> {
                assertThat(ev.status()).isEqualTo(ExchangeStatus.REJECTED);
                assertThat(ev.actor()).isEqualTo("adm_01");
                assertThat(ev.reason()).isEqualTo("Item damaged by the customer");
            });
        }

        @Test
        void cancelLogsWhoCancelled() {
            existing(ExchangeStatus.PENDING_VERIFICATION);

            service.cancel(19L, new CancelRequest("agt_call_07", "Customer changed their mind"));

            assertThat(publishedEvents()).singleElement().isInstanceOfSatisfying(ExchangeLoggedEvent.class, ev -> {
                assertThat(ev.status()).isEqualTo(ExchangeStatus.CANCELLED);
                assertThat(ev.actor()).isEqualTo("agt_call_07");
            });
        }
    }
}
