package br.com.caixacentral.auth;

import jakarta.persistence.*;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;

/** One signed-in device. A user can be on the till computer and on a phone at the same time. */
@Entity
@Table(name = "user_sessions", indexes = @Index(columnList = "userId"))
public class UserSession {
    private static final Duration LIFETIME = Duration.ofDays(30);

    @Id @Column(length = 64) private String token;
    @Column(nullable = false) private UUID userId;
    @Column(nullable = false) private Instant createdAt;

    protected UserSession() {}

    public UserSession(String token, UUID userId) {
        this.token = token;
        this.userId = userId;
        this.createdAt = Instant.now();
    }

    public String getToken() { return token; }
    public UUID getUserId() { return userId; }
    public boolean isExpired() { return createdAt.plus(LIFETIME).isBefore(Instant.now()); }
}
