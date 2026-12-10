package com.esprit.microservice.order.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.amqp.core.Binding;
import org.springframework.amqp.core.BindingBuilder;
import org.springframework.amqp.core.Queue;
import org.springframework.amqp.core.TopicExchange;
import org.springframework.amqp.support.converter.DefaultJackson2JavaTypeMapper;
import org.springframework.amqp.support.converter.Jackson2JavaTypeMapper;
import org.springframework.amqp.support.converter.Jackson2JsonMessageConverter;
import org.springframework.amqp.support.converter.MessageConverter;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class RabbitMQConfig {

    // Exchange commun a toute l'equipe (spec : topic "dropflow.events")
    public static final String EXCHANGE = "dropflow.events";

    // Queue que M3 CONSOMME (publiee par M2)
    public static final String ORDERS_IMPORTED_QUEUE = "dropflow.orders.imported";
    public static final String ORDER_IMPORTED_KEY = "order.imported";

    // Queues dans lesquelles M3 PUBLIE (consommees par M4 et M7)
    public static final String ORDERS_CONFIRMED_QUEUE = "dropflow.orders.confirmed";
    public static final String ORDER_CONFIRMED_KEY = "order.confirmed";
    public static final String ORDERS_CANCELLED_QUEUE = "dropflow.orders.cancelled";
    public static final String ORDER_CANCELLED_KEY = "order.cancelled";

    // Exchange de type topic : route un message vers les queues selon sa "routing key"
    @Bean
    public TopicExchange dropflowExchange() {
        return new TopicExchange(EXCHANGE, true, false);   // durable, pas auto-supprime
    }

    // Queues durables : leur definition survit a un redemarrage de RabbitMQ
    @Bean
    public Queue ordersImportedQueue() {
        return new Queue(ORDERS_IMPORTED_QUEUE, true);
    }

    @Bean
    public Queue ordersConfirmedQueue() {
        return new Queue(ORDERS_CONFIRMED_QUEUE, true);
    }

    @Bean
    public Queue ordersCancelledQueue() {
        return new Queue(ORDERS_CANCELLED_QUEUE, true);
    }

    // Bindings : "les messages de l'exchange avec cette cle vont dans cette queue"
    @Bean
    public Binding ordersImportedBinding() {
        return BindingBuilder.bind(ordersImportedQueue()).to(dropflowExchange()).with(ORDER_IMPORTED_KEY);
    }

    @Bean
    public Binding ordersConfirmedBinding() {
        return BindingBuilder.bind(ordersConfirmedQueue()).to(dropflowExchange()).with(ORDER_CONFIRMED_KEY);
    }

    @Bean
    public Binding ordersCancelledBinding() {
        return BindingBuilder.bind(ordersCancelledQueue()).to(dropflowExchange()).with(ORDER_CANCELLED_KEY);
    }

    // Conversion automatique objet Java <-> JSON (Spring Boot l'applique a RabbitTemplate et aux listeners)
    @Bean
    public MessageConverter jsonMessageConverter(ObjectMapper objectMapper) {
        Jackson2JsonMessageConverter converter = new Jackson2JsonMessageConverter(objectMapper);
        // Le type est deduit du parametre de la methode @RabbitListener, pas d'un en-tete
        // contenant un nom de classe Java (les autres services n'ont pas nos classes)
        DefaultJackson2JavaTypeMapper typeMapper = new DefaultJackson2JavaTypeMapper();
        typeMapper.setTypePrecedence(Jackson2JavaTypeMapper.TypePrecedence.INFERRED);
        converter.setJavaTypeMapper(typeMapper);
        return converter;
    }
}
