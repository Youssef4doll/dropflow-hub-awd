package com.dropflow.echangesservice.integration;

import com.dropflow.echangesservice.client.ProduitsClient;
import com.dropflow.echangesservice.client.dto.ProductAvailability;
import lombok.extern.slf4j.Slf4j;
import org.springframework.cloud.client.circuitbreaker.CircuitBreaker;
import org.springframework.cloud.client.circuitbreaker.CircuitBreakerFactory;
import org.springframework.stereotype.Component;

import java.util.Optional;

/**
 * Asks M1 whether the replacement product is in stock, behind the "produits-service" circuit breaker.
 * Optional.empty() means M1 could not be asked (fallback).
 */
@Slf4j
@Component
public class StockChecker {

    public static final String BREAKER = "produits-service";

    private final ProduitsClient produitsClient;
    private final CircuitBreaker circuitBreaker;

    public StockChecker(ProduitsClient produitsClient, CircuitBreakerFactory<?, ?> circuitBreakerFactory) {
        this.produitsClient = produitsClient;
        this.circuitBreaker = circuitBreakerFactory.create(BREAKER);
    }

    public Optional<ProductAvailability> availability(String productId, int quantity) {
        return circuitBreaker.run(
                () -> Optional.ofNullable(produitsClient.availability(productId, quantity)),
                failure -> {
                    log.warn("produits-service unavailable for product {}: {}", productId, failure.toString());
                    return Optional.empty();
                });
    }
}
