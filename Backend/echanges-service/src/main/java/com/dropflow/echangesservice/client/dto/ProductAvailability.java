package com.dropflow.echangesservice.client.dto;

/**
 * M1's answer to GET /api/products/{productId}/availability?quantity=N on produits-service.
 * Proposed in Documentation/contracts/m6.md section 6.
 */
public record ProductAvailability(String productId, boolean available, int stock) {
}
