package br.com.caixacentral.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * Spring Boot 4 serves HTTP with Jackson 3 (tools.jackson) and no longer creates a Jackson 2 ObjectMapper.
 * The services read and write the JSON columns (variations, ficha history) with Jackson 2, so provide it here.
 */
@Configuration
public class JsonConfig {
    @Bean
    ObjectMapper objectMapper() { return new ObjectMapper(); }
}
