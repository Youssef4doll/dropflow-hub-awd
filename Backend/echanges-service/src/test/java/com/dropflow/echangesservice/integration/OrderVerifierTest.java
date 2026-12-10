package com.dropflow.echangesservice.integration;

import com.dropflow.echangesservice.client.dto.OrderView;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;

/** The rules applied to M3's answer (the HTTP call and fallback are covered by MockServicesIntegrationTest). */
class OrderVerifierTest {

    private static Optional<OrderView> order(String status, OrderView.Line... lines) {
        return Optional.of(new OrderView("ord_1", status, List.of(lines)));
    }

    @Test
    void deliveredOrderContainingTheProductIsVerified() {
        assertThat(OrderVerifier.evaluate(order("DELIVERED", new OrderView.Line("prd_1", 2)), "prd_1", 2))
                .isEqualTo(OrderCheck.VERIFIED);
    }

    @Test
    void statusIsCaseInsensitiveAndLinesOfTheSameProductAddUp() {
        Optional<OrderView> o = order("delivered", new OrderView.Line("prd_1", 1), new OrderView.Line("prd_1", 1));
        assertThat(OrderVerifier.evaluate(o, "prd_1", 2)).isEqualTo(OrderCheck.VERIFIED);
    }

    @Test
    void missingOrder() {
        assertThat(OrderVerifier.evaluate(Optional.empty(), "prd_1", 1)).isEqualTo(OrderCheck.ORDER_NOT_FOUND);
    }

    @Test
    void notDeliveredYet() {
        assertThat(OrderVerifier.evaluate(order("SHIPPED", new OrderView.Line("prd_1", 1)), "prd_1", 1))
                .isEqualTo(OrderCheck.NOT_DELIVERED);
    }

    @Test
    void productNotInOrder() {
        assertThat(OrderVerifier.evaluate(order("DELIVERED", new OrderView.Line("prd_2", 1)), "prd_1", 1))
                .isEqualTo(OrderCheck.PRODUCT_NOT_IN_ORDER);
        assertThat(OrderVerifier.evaluate(Optional.of(new OrderView("ord_1", "DELIVERED", null)), "prd_1", 1))
                .isEqualTo(OrderCheck.PRODUCT_NOT_IN_ORDER);
    }

    @Test
    void moreThanOrdered() {
        assertThat(OrderVerifier.evaluate(order("DELIVERED", new OrderView.Line("prd_1", 1)), "prd_1", 2))
                .isEqualTo(OrderCheck.QUANTITY_EXCEEDED);
    }
}
