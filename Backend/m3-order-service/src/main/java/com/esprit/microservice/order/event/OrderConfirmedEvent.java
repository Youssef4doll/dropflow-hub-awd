package com.esprit.microservice.order.event;

import java.math.BigDecimal;
import java.time.Instant;

// Message publie par M3 quand une commande est confirmee (destinataires : M4 et M7)
// Champs de la spec : event, orderId, merchantId, productId, codAmount (+ timestamp)
public record OrderConfirmedEvent(
        String event,
        Long orderId,
        String merchantId,
        String productId,
        BigDecimal codAmount,
        Instant timestamp) {

    public static final String NAME = "ORDER_CONFIRMED";
}
