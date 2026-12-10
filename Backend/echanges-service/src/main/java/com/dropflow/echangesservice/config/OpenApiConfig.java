package com.dropflow.echangesservice.config;

import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Info;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class OpenApiConfig {

    @Bean
    public OpenAPI echangesOpenApi() {
        return new OpenAPI().info(new Info()
                .title("DropFlow Hub - M6 Exchange Requests API")
                .version("0.0.1")
                .description("""
                        Post-delivery after-sales: open an exchange request, record the return inspection,
                        then approve (replacement shipped) or reject it.
                        Lifecycle: PENDING_VERIFICATION -> INSPECTED -> APPROVED | REJECTED;
                        PENDING_VERIFICATION -> REJECTED | CANCELLED.
                        Errors use RFC 7807 Problem Details (application/problem+json)."""));
    }
}
