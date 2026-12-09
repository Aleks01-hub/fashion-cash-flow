package br.com.caixacentral.reservation;

import jakarta.persistence.*;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/** Pieces set aside ("reserva") or taken home to try ("bag"). While open they are out of the stock. */
@Entity
@Table(name = "reservations")
public class Reservation {
    @Id @GeneratedValue private UUID id;
    @Column(nullable = false) private Instant createdAt;
    @Column(nullable = false) private String kind;
    private UUID customerId;
    @Column(nullable = false) private String customerName;
    @Column(columnDefinition = "text", nullable = false) private String itemsJson;
    private double total;
    private LocalDate untilDate;
    @Column(columnDefinition = "text") private String notes;
    @Column(nullable = false) private String status = "aberta";
    private UUID saleId;

    public UUID getId() { return id; }
    public Instant getCreatedAt() { return createdAt; } void setCreatedAt(Instant v) { createdAt = v; }
    public String getKind() { return kind; } void setKind(String v) { kind = v; }
    public UUID getCustomerId() { return customerId; } void setCustomerId(UUID v) { customerId = v; }
    public String getCustomerName() { return customerName; } void setCustomerName(String v) { customerName = v; }
    public String getItemsJson() { return itemsJson; } void setItemsJson(String v) { itemsJson = v; }
    public double getValue() { return total; } void setValue(double v) { total = v; }
    public LocalDate getUntil() { return untilDate; } void setUntil(LocalDate v) { untilDate = v; }
    public String getNotes() { return notes; } void setNotes(String v) { notes = v; }
    public String getStatus() { return status; } void setStatus(String v) { status = v; }
    public UUID getSaleId() { return saleId; } void setSaleId(UUID v) { saleId = v; }
}
