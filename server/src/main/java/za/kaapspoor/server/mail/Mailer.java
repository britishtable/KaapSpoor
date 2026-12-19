package za.kaapspoor.server.mail;

/** Sends one plain-text email. Throws when the message could not be handed over. */
public interface Mailer {
    void send(String to, String subject, String text);
}
