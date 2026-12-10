package com.dropflow.echangesservice.service;

import com.dropflow.echangesservice.dto.ApproveRequest;
import com.dropflow.echangesservice.dto.CancelRequest;
import com.dropflow.echangesservice.dto.CreateExchangeRequest;
import com.dropflow.echangesservice.dto.ExchangeResponse;
import com.dropflow.echangesservice.dto.ExchangeStatusResponse;
import com.dropflow.echangesservice.dto.InspectionRequest;
import com.dropflow.echangesservice.dto.RejectRequest;
import com.dropflow.echangesservice.entity.ExchangeRequest;
import com.dropflow.echangesservice.entity.enums.ExchangeReason;
import com.dropflow.echangesservice.entity.enums.ExchangeStatus;
import com.dropflow.echangesservice.entity.enums.ItemCondition;
import com.dropflow.echangesservice.entity.enums.OrderVerification;
import com.dropflow.echangesservice.exception.DuplicateExchangeException;
import com.dropflow.echangesservice.exception.ExchangeNotFoundException;
import com.dropflow.echangesservice.exception.InvalidStateTransitionException;
import com.dropflow.echangesservice.mapper.ExchangeMapper;
import com.dropflow.echangesservice.repository.ExchangeRequestRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ExchangeServiceImplTest {

    private static final Instant NOW = Instant.parse("2026-12-10T10:00:00Z");

    @Mock
    private ExchangeRequestRepository repository;

    private ExchangeServiceImpl service;

    @BeforeEach
    void setUp() {
        service = new ExchangeServiceImpl(repository, new ExchangeMapper(), Clock.fixed(NOW, ZoneOffset.UTC));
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
        when(repository.findWithInspectionById(19L)).thenReturn(Optional.of(e));
        return e;
    }

    private static InspectionRequest intactInspection() {
        return new InspectionRequest("agt_log_03", ItemCondition.INTACT_SEALED, true, null);
    }

    @Nested
    class Create {

        private final CreateExchangeRequest body = new CreateExchangeRequest(
                " ord_1 ", "prd_1", "mrc_1", "agt_call_07", ExchangeReason.WRONG_SIZE, null, 1, null);

        @Test
        void startsPendingVerificationAndUnverified() {
            when(repository.existsByOrderIdAndProductIdAndStatusIn(eq("ord_1"), eq("prd_1"), anyCollection()))
                    .thenReturn(false);
            when(repository.save(any(ExchangeRequest.class))).thenAnswer(inv -> {
                ExchangeRequest e = inv.getArgument(0);
                e.setId(1L);
                return e;
            });

            ExchangeResponse response = service.create(body);

            assertThat(response.status()).isEqualTo(ExchangeStatus.PENDING_VERIFICATION);
            assertThat(response.orderVerification()).isEqualTo(OrderVerification.UNVERIFIED);
            assertThat(response.orderId()).isEqualTo("ord_1");
            assertThat(response.replacementProductId()).isEqualTo("prd_1");
        }

        @Test
        void refusesDuplicateOpenRequest() {
            when(repository.existsByOrderIdAndProductIdAndStatusIn(eq("ord_1"), eq("prd_1"), anyCollection()))
                    .thenReturn(true);

            assertThatThrownBy(() -> service.create(body)).isInstanceOf(DuplicateExchangeException.class);
            verify(repository, never()).save(any());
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

            ExchangeStatusResponse response = service.approve(19L, new ApproveRequest("adm_01", "ok"));

            assertThat(response.status()).isEqualTo(ExchangeStatus.APPROVED);
            assertThat(e.getDecidedBy()).isEqualTo("adm_01");
            assertThat(e.getDecisionReason()).isEqualTo("ok");
            assertThat(e.getDecidedAt()).isEqualTo(NOW);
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
}
