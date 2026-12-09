package br.com.caixacentral.config;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import br.com.caixacentral.auth.ApiAuthInterceptor;
import org.springframework.web.servlet.config.annotation.CorsRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

@Configuration
public class WebConfig implements WebMvcConfigurer {
    private final ApiAuthInterceptor authInterceptor;
    private final String[] extraOrigins;

    public WebConfig(ApiAuthInterceptor authInterceptor, @Value("${app.allowed-origins:}") String allowedOrigins) {
        this.authInterceptor = authInterceptor;
        this.extraOrigins = Arrays.stream(allowedOrigins.split(",")).map(String::trim).filter(s -> !s.isEmpty()).toArray(String[]::new);
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(authInterceptor).addPathPatterns("/api/**")
                .excludePathPatterns("/api/auth/login", "/api/health");
    }

    @Override
    public void addCorsMappings(CorsRegistry registry) {
        // Phones open the screen by the computer's address on the store network. Pages on the internet are only
        // allowed when listed in APP_ALLOWED_ORIGINS (the deployed screen).
        List<String> origins = new ArrayList<>(List.of("http://localhost:[*]", "http://127.0.0.1:[*]",
                "http://192.168.*.*:[*]", "http://10.*.*.*:[*]", "http://172.*.*.*:[*]"));
        origins.addAll(Arrays.asList(extraOrigins));
        registry.addMapping("/api/**")
                .allowedOriginPatterns(origins.toArray(String[]::new))
                .allowedMethods("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS")
                .allowedHeaders("*");
    }
}
