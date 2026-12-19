package za.kaapspoor.server.mail;

import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.MediaType;
import org.springframework.web.client.RestClient;

/**
 * Email goes out through Resend when {@code kaapspoor.mail.resend-api-key} is set
 * (KAAPSPOOR_MAIL_RESEND_API_KEY). Without it nothing can be sent, and every send fails loudly
 * in the log rather than pretending.
 */
@Configuration
public class MailConfig {

    private static final Logger log = LoggerFactory.getLogger(MailConfig.class);

    @Bean
    Mailer mailer(
            @Value("${kaapspoor.mail.resend-api-key:}") String apiKey,
            @Value("${kaapspoor.mail.from}") String from) {
        if (apiKey.isBlank()) {
            log.warn("No mail sender is configured (kaapspoor.mail.resend-api-key): password reset emails cannot be sent");
            return (to, subject, text) -> {
                throw new IllegalStateException("No mail sender is configured");
            };
        }
        RestClient resend = RestClient.builder()
                .baseUrl("https://api.resend.com")
                .defaultHeader("Authorization", "Bearer " + apiKey.trim())
                .build();
        return (to, subject, text) -> resend.post()
                .uri("/emails")
                .contentType(MediaType.APPLICATION_JSON)
                .body(Map.of("from", from, "to", List.of(to), "subject", subject, "text", text))
                .retrieve()
                .toBodilessEntity();
    }
}
