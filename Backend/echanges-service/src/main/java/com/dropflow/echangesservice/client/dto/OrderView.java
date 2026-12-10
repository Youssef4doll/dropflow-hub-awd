package com.dropflow.echangesservice.client.dto;

import java.util.List;

/**
 * The part of M3's order that M6 reads: GET /api/orders/{orderId} on commandes-service.
 * Proposed in Documentation/contracts/m6.md section 6; unknown fields are ignored.
 */
public record OrderView(String id, String status, List<Line> lines) {

    public record Line(String productId, int quantity) {
    }
}
