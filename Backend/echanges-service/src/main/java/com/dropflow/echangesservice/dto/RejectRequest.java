package com.dropflow.echangesservice.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Body of PUT /api/exchanges/{id}/reject: a reason is mandatory. */
public record RejectRequest(

        @Schema(example = "adm_01")
        @NotBlank @Size(max = 64)
        String decidedBy,

        @Schema(example = "Item damaged by the customer (broken zipper, stains)")
        @NotBlank @Size(max = 500)
        String reason
) {
}
