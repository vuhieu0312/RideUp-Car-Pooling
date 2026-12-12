package com.rideup.config;

import com.rideup.security.DocumentAccessInterceptor;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

@Configuration
public class WebMvcConfig implements WebMvcConfigurer {

    private final DocumentAccessInterceptor documentAccessInterceptor;

    public WebMvcConfig(DocumentAccessInterceptor documentAccessInterceptor) {
        this.documentAccessInterceptor = documentAccessInterceptor;
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(documentAccessInterceptor).addPathPatterns("/uploads/**");
    }
}
