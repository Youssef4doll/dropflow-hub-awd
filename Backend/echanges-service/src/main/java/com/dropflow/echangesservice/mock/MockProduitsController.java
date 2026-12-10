package com.dropflow.echangesservice.mock;

import com.dropflow.echangesservice.client.dto.ProductAvailability;
import io.swagger.v3.oas.annotations.Hidden;
import org.springframework.context.annotation.Profile;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Stand-in for M1 produits-service until it exists ("mock" profile only).
 * <ul>
 *   <li>{@code prd_oos...} → out of stock (0)</li>
 *   <li>{@code prd_down...} → 503 (M1 failing)</li>
 *   <li>anything else → 50 in stock</li>
 * </ul>
 */
@Hidden
@Profile("mock")
@RestController
@RequestMapping("/mock/produits-service/api/products")
public class MockProduitsController {

    @GetMapping("/{productId}/availability")
    public ResponseEntity<ProductAvailability> availability(@PathVariable String productId,
                                                            @RequestParam int quantity) {
        if (productId.startsWith("prd_down")) {
            return ResponseEntity.status(503).build();
        }
        int stock = productId.startsWith("prd_oos") ? 0 : 50;
        return ResponseEntity.ok(new ProductAvailability(productId, stock >= quantity, stock));
    }
}
