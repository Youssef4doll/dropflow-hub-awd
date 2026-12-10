package com.esprit.microservice.order.client;

// Reponse de M1 (DTO distant : memes cles que le JSON renvoye par M1)
public record DeductResponse(String productId, String status) {
}
