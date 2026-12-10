package com.esprit.microservice.order.client;

// Corps envoye a M1 : PUT /api/products/{id}/deduct
// (le contrat exact avec M1 est a confirmer avec le camarade responsable de M1)
public record DeductRequest(int quantity) {
}
