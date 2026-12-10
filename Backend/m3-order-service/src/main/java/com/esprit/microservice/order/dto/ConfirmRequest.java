package com.esprit.microservice.order.dto;

import jakarta.validation.constraints.NotBlank;

// Corps de PUT /api/orders/{id}/confirm
public record ConfirmRequest(
        @NotBlank String agentId,
        @NotBlank String verifiedAddress,
        String notes) {
}
