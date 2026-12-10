package com.esprit.microservice.order.dto;

import com.esprit.microservice.order.enums.CallOutcome;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

// Corps de POST /api/orders/{id}/calls
public record CallRequest(
        @NotBlank String agentId,
        @NotNull CallOutcome outcome) {
}
