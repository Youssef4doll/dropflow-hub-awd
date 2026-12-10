package com.dropflow.echangesservice.dto;

import com.dropflow.echangesservice.entity.enums.ExchangeReason;
import com.dropflow.echangesservice.entity.enums.ExchangeStatus;
import com.dropflow.echangesservice.entity.enums.OrderVerification;

import java.time.Instant;

/** Full view of an exchange request; inspection is null until the item is inspected. */
public record ExchangeResponse(
        Long id,
        String orderId,
        String productId,
        String merchantId,
        String requestedBy,
        ExchangeReason reason,
        String description,
        int quantity,
        String replacementProductId,
        ExchangeStatus status,
        OrderVerification orderVerification,
        String decidedBy,
        String decisionReason,
        Instant decidedAt,
        Instant createdAt,
        Instant updatedAt,
        InspectionResponse inspection
) {
}
