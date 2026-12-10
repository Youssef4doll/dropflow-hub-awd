package com.dropflow.echangesservice.dto;

import com.dropflow.echangesservice.entity.enums.ItemCondition;
import com.fasterxml.jackson.annotation.JsonIgnore;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** Body of POST /api/exchanges/{id}/inspect. */
public record InspectionRequest(

        @Schema(example = "agt_log_03")
        @NotBlank @Size(max = 64)
        String inspectorAgentId,

        @Schema(example = "INTACT_SEALED")
        @NotNull
        ItemCondition itemCondition,

        @Schema(example = "true")
        @NotNull
        Boolean restockEligible,

        @Schema(example = "Original packaging, seal not broken")
        @Size(max = 1000)
        String notes
) {

    /** Only an intact item (INTACT_SEALED / INTACT_OPENED) can be eligible for restock. */
    @JsonIgnore
    @Schema(hidden = true)
    @AssertTrue(message = "restockEligible can only be true when itemCondition is INTACT_SEALED or INTACT_OPENED")
    public boolean isRestockConsistent() {
        return itemCondition == null || restockEligible == null || !restockEligible || itemCondition.isIntact();
    }
}
