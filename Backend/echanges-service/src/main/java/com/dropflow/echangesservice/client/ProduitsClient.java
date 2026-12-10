package com.dropflow.echangesservice.client;

import com.dropflow.echangesservice.client.dto.ProductAvailability;
import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;

/**
 * M1 produits-service. Without a url the call goes through Eureka (lb://produits-service);
 * the "mock" profile points it at the stub in {@code mock.MockProduitsController}.
 */
@FeignClient(name = "produits-service", url = "${dropflow.clients.produits-service.url:}")
public interface ProduitsClient {

    @GetMapping("/api/products/{productId}/availability")
    ProductAvailability availability(@PathVariable("productId") String productId,
                                     @RequestParam("quantity") int quantity);
}
