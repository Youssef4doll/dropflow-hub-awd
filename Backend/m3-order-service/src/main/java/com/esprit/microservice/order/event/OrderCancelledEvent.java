package com.esprit.microservice.order.event;

import java.time.Instant;

// Message publie par M3 quand une commande est annulee (journalisation M7, liberation de stock)
public record OrderCancelledEvent(
        String event,
        Long orderId,
        String merchantId,
        String reason,
        Instant timestamp) {

    public static final String NAME = "ORDER_CANCELLED";
}
