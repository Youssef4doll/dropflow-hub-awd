package com.dropflow.echangesservice.event;

import com.dropflow.echangesservice.entity.ExchangeRequest;
import com.dropflow.echangesservice.entity.ReturnInspection;
import com.dropflow.echangesservice.entity.enums.ItemCondition;

import java.time.Instant;
import java.util.UUID;

/**
 * Routing key {@code exchange.approved}: M4 ships the replacement, M1 deducts it from stock and,
 * if {@code restock} is true, puts the returned unit back in stock.
 */
public record ExchangeApprovedEvent(
        String eventType,
        String eventId,
        Instant occurredAt,
        Long exchangeId,
        String orderId,
        String merchantId,
        String productId,
        String replacementProductId,
        int quantity,
        boolean restock,
        ItemCondition itemCondition) implements ExchangeEvent {

    /** Call only for an approved request: it always has an inspection. */
    public static ExchangeApprovedEvent of(ExchangeRequest exchange, Instant now) {
        ReturnInspection inspection = exchange.getInspection();
        return new ExchangeApprovedEvent(
                ExchangeEvents.APPROVED_TYPE,
                UUID.randomUUID().toString(),
                now,
                exchange.getId(),
                exchange.getOrderId(),
                exchange.getMerchantId(),
                exchange.getProductId(),
                exchange.getReplacementProductId(),
                exchange.getQuantity(),
                inspection.isRestockEligible() && inspection.getItemCondition().isIntact(),
                inspection.getItemCondition());
    }

    @Override
    public String routingKey() {
        return ExchangeEvents.APPROVED_ROUTING_KEY;
    }
}
