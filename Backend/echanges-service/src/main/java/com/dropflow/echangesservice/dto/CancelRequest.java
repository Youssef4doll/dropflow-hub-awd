package com.dropflow.echangesservice.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Body of PUT /api/exchanges/{id}/cancel (only before inspection). */
public record CancelRequest(

        @Schema(example = "mrc_007")
        @NotBlank @Size(max = 64)
        String cancelledBy,

        @Schema(example = "Customer decided to keep the item")
        @Size(max = 500)
        String reason
) {
}
