package vn.moccamp;

import java.util.TimeZone;
import org.salespointframework.EnableSalespoint;
import org.springframework.boot.SpringApplication;
import org.springframework.context.annotation.Bean;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.web.SecurityFilterChain;

@EnableSalespoint
@EnableScheduling
public class Store {
    public static void main(String[] args) {
        TimeZone.setDefault(TimeZone.getTimeZone("Asia/Ho_Chi_Minh"));
        SpringApplication.run(Store.class, args);
    }

    @Bean
    SecurityFilterChain web(HttpSecurity http, UserDetailsService users, Accounts accounts) throws Exception {
        return http.userDetailsService(users)
            .authorizeHttpRequests(a -> a
                .requestMatchers("/", "/index.html", "/assets/**", "/favicon.ico", "/error",
                    "/api/session","/api/register","/api/categories","/api/products","/api/suggest","/payment/**").permitAll()
                .anyRequest().authenticated())
            .formLogin(f -> f.loginProcessingUrl("/login").permitAll()
                .successHandler((req,res,auth)-> {accounts.track(auth.getName(),req.getSession());res.setStatus(204);})
                .failureHandler((req,res,ex)->res.setStatus(401)))
            .logout(l -> l.logoutSuccessHandler((req,res,a)->res.setStatus(204)))
            .exceptionHandling(e -> e.authenticationEntryPoint((req,res,ex)->res.setStatus(401)))
            .build();
    }
}
