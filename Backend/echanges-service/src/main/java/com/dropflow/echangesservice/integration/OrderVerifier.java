package com.dropflow.echangesservice.integration;

import com.dropflow.echangesservice.client.CommandesClient;
import com.dropflow.echangesservice.client.dto.OrderView;
import feign.FeignException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.cloud.client.circuitbreaker.CircuitBreaker;
import org.springframework.cloud.client.circuitbreaker.CircuitBreakerFactory;
import org.springframework.stereotype.Component;

import java.util.Optional;

/**
 * Asks M3 whether an exchange is legitimate, behind the "commandes-service" circuit breaker.
 * A 404 from M3 is a normal answer (ORDER_NOT_FOUND), caught inside the protected call so it never counts
 * as a failure. Any real failure (connection refused, 5xx, timeout, no instance in Eureka, circuit open)
 * goes to the fallback, which answers UNAVAILABLE instead of throwing.
 */
@Slf4j
@Component
public class OrderVerifier {

    public static final String BREAKER = "commandes-service";

    private final CommandesClient commandesClient;
    private final CircuitBreaker circuitBreaker;

    public OrderVerifier(CommandesClient commandesClient, CircuitBreakerFactory<?, ?> circuitBreakerFactory) {
        this.commandesClient = commandesClient;
        this.circuitBreaker = circuitBreakerFactory.create(BREAKER);
    }

    public OrderCheck check(String orderId, String productId, int quantity) {
        return circuitBreaker.run(
                () -> evaluate(fetchOrder(orderId), productId, quantity),
                failure -> {
                    log.warn("commandes-service unavailable for order {}: {}", orderId, failure.toString());
                    return OrderCheck.UNAVAILABLE;
                });
    }

    private Optional<OrderView> fetchOrder(String orderId) {
        try {
            return Optional.ofNullable(commandesClient.findOrder(orderId));
        } catch (FeignException.NotFound notFound) {
            return Optional.empty();
        }
    }

    static OrderCheck evaluate(Optional<OrderView> order, String productId, int quantity) {
        if (order.isEmpty()) {
            return OrderCheck.ORDER_NOT_FOUND;
        }
        OrderView o = order.get();
        if (!"DELIVERED".equalsIgnoreCase(o.status())) {
            return OrderCheck.NOT_DELIVERED;
        }
        int ordered = o.lines() == null ? 0 : o.lines().stream()
                .filter(line -> productId.equals(line.productId()))
                .mapToInt(OrderView.Line::quantity)
                .sum();
        if (ordered == 0) {
            return OrderCheck.PRODUCT_NOT_IN_ORDER;
        }
        return quantity > ordered ? OrderCheck.QUANTITY_EXCEEDED : OrderCheck.VERIFIED;
    }
}
