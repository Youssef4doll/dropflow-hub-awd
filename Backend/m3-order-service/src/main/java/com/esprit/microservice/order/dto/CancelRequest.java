package com.esprit.microservice.order.dto;

import jakarta.validation.constraints.NotBlank;

// Corps de PUT /api/orders/{id}/cancel
public record CancelRequest(
        @NotBlank String agentId,
        String reason) {
}
