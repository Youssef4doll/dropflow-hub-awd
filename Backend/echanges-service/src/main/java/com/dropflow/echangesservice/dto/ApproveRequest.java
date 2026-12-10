package com.dropflow.echangesservice.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Body of PUT /api/exchanges/{id}/approve (decidedBy will come from the Keycloak token in S8). */
public record ApproveRequest(

        @Schema(example = "adm_01")
        @NotBlank @Size(max = 64)
        String decidedBy,

        @Schema(example = "Item intact, replacement approved")
        @Size(max = 500)
        String comment
) {
}
