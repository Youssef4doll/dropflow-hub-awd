package com.esprit.microservice.order.event;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

import java.math.BigDecimal;

// Message publie par M2 quand une commande externe (Shopify...) est importee.
// Champs de la spec : event, merchantId, productId, clientName, clientPhone, codAmount.
// Champs ajoutes (a valider avec M2, facultatifs) : externalId, source, quantity, clientAddress, clientCity.
// Les champs inconnus sont ignores : M2 peut en ajouter sans casser M3.
@JsonIgnoreProperties(ignoreUnknown = true)
public record ExternalOrderImportedEvent(
        String event,
        String externalId,
        String source,
        String merchantId,
        String productId,
        Integer quantity,
        String clientName,
        String clientPhone,
        String clientAddress,
        String clientCity,
        BigDecimal codAmount) {

    public static final String NAME = "EXTERNAL_ORDER_IMPORTED";
}
