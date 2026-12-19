package za.kaapspoor.server.mail;

import java.util.ArrayList;
import java.util.List;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;

/** Replaces the application's mailer with one that keeps what it was asked to send. */
@TestConfiguration
public class RecordingMailerConfig {

    public static class RecordingMailer implements Mailer {
        public record Sent(String to, String subject, String text) {}

        public final List<Sent> sent = new ArrayList<>();
        public boolean failing;

        @Override
        public void send(String to, String subject, String text) {
            if (failing) throw new IllegalStateException("mail is down");
            sent.add(new Sent(to, subject, text));
        }
    }

    @Bean
    @Primary
    public RecordingMailer recordingMailer() {
        return new RecordingMailer();
    }
}
