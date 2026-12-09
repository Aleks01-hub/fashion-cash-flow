package br.com.caixacentral.cash;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

/** The cash drawer from opening to closing. */
@Entity
@Table(name = "cash_sessions")
public class CashSession {
    @Id @GeneratedValue private UUID id;
    @Column(nullable = false) private Instant openedAt;
    private String openedBy;
    private double opening;
    private Instant closedAt;
    private String closedBy;
    private Double counted;
    /** Kept at closing time, so later corrections to old sales do not rewrite the history of the drawer. */
    private Double expectedAtClose;

    public UUID getId() { return id; }
    public Instant getOpenedAt() { return openedAt; } void setOpenedAt(Instant v) { openedAt = v; }
    public String getOpenedBy() { return openedBy; } void setOpenedBy(String v) { openedBy = v; }
    public double getOpening() { return opening; } void setOpening(double v) { opening = v; }
    public Instant getClosedAt() { return closedAt; } void setClosedAt(Instant v) { closedAt = v; }
    public String getClosedBy() { return closedBy; } void setClosedBy(String v) { closedBy = v; }
    public Double getCounted() { return counted; } void setCounted(Double v) { counted = v; }
    public Double getExpectedAtClose() { return expectedAtClose; } void setExpectedAtClose(Double v) { expectedAtClose = v; }
}
