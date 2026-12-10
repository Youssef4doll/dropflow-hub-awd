package com.esprit.microservice.order.client;

import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;

// Client OpenFeign vers M1 (Produits & Stock).
// - Si m1.url est renseignee : appel direct a cette URL (mock WireMock ou M1 reel)
// - Si m1.url est vide : Feign cherche "produits-service" dans Eureka (nom de M1 dans la Gateway)
@FeignClient(name = "produits-service", url = "${m1.url:}")
public interface ProductClient {

    // Decremente le stock du produit (contrat de la spec : PUT /api/products/{id}/deduct)
    @PutMapping("/api/products/{id}/deduct")
    DeductResponse deduct(@PathVariable("id") String productId, @RequestBody DeductRequest request);
}
