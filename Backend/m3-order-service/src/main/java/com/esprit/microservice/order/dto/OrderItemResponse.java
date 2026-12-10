package com.esprit.microservice.order.dto;

import java.math.BigDecimal;

public record OrderItemResponse(Long id, String productId, int quantity,
                                BigDecimal supplierPrice, BigDecimal sellingPrice) {
}
