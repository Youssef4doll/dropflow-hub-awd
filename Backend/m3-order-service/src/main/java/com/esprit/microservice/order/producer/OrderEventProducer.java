package com.esprit.microservice.order.producer;

import com.esprit.microservice.order.config.RabbitMQConfig;
import com.esprit.microservice.order.entity.Order;
import com.esprit.microservice.order.entity.OrderItem;
import com.esprit.microservice.order.event.OrderCancelledEvent;
import com.esprit.microservice.order.event.OrderConfirmedEvent;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.amqp.AmqpException;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.time.Instant;

@Service
public class OrderEventProducer {

    private static final Logger log = LoggerFactory.getLogger(OrderEventProducer.class);

    private final RabbitTemplate rabbitTemplate;

    public OrderEventProducer(RabbitTemplate rabbitTemplate) {
        this.rabbitTemplate = rabbitTemplate;
    }

    public void publishOrderConfirmed(Order order) {
        // Spec : un seul productId ; on prend celui du premier article
        String productId = order.getItems().isEmpty() ? null : order.getItems().get(0).getProductId();
        OrderConfirmedEvent event = new OrderConfirmedEvent(OrderConfirmedEvent.NAME, order.getId(),
                order.getMerchantId(), productId, order.getTotalAmount(), Instant.now());
        sendAfterCommit(RabbitMQConfig.ORDER_CONFIRMED_KEY, event);
    }

    public void publishOrderCancelled(Order order) {
        OrderCancelledEvent event = new OrderCancelledEvent(OrderCancelledEvent.NAME, order.getId(),
                order.getMerchantId(), order.getNotes(), Instant.now());
        sendAfterCommit(RabbitMQConfig.ORDER_CANCELLED_KEY, event);
    }

    // On publie APRES le commit MySQL : on n'annonce jamais une confirmation qui serait annulee en base
    private void sendAfterCommit(String routingKey, Object event) {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    send(routingKey, event);
                }
            });
        } else {
            send(routingKey, event);
        }
    }

    private void send(String routingKey, Object event) {
        try {
            rabbitTemplate.convertAndSend(RabbitMQConfig.EXCHANGE, routingKey, event);
            log.info("Evenement publie sur {} (cle {}) : {}", RabbitMQConfig.EXCHANGE, routingKey, event);
        } catch (AmqpException e) {
            // La commande est deja enregistree : on ne fait pas echouer la requete REST
            log.error("Echec de publication RabbitMQ (cle {}) : {}", routingKey, e.getMessage());
        }
    }
}
