package br.com.caixacentral.cash;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

/** Money taken out of (sangria) or put into (suprimento) the drawer by hand. */
@Entity
@Table(name = "cash_movements", indexes = @Index(columnList = "sessionId"))
public class CashMovement {
    @Id @GeneratedValue private UUID id;
    @Column(nullable = false) private UUID sessionId;
    @Column(nullable = false) private Instant date;
    @Column(nullable = false) private String type;
    private double amount;
    private String note;
    private String userName;

    protected CashMovement() {}

    CashMovement(UUID sessionId, String type, double amount, String note, String userName) {
        this.sessionId = sessionId;
        this.date = Instant.now();
        this.type = type;
        this.amount = amount;
        this.note = note;
        this.userName = userName;
    }

    public UUID getId() { return id; }
    public Instant getDate() { return date; }
    public String getType() { return type; }
    public double getAmount() { return amount; }
    public String getNote() { return note; }
    public String getUserName() { return userName; }
}
