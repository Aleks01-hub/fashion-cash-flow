package br.com.caixacentral.supply;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

/** Merchandise bought for the store. Registering one puts the pieces in stock. */
@Entity
@Table(name = "purchases")
public class Purchase {
    @Id @GeneratedValue private UUID id;
    @Column(nullable = false) private Instant date;
    @Column(nullable = false) private String supplier;
    private double total;
    @Column(columnDefinition = "text") private String notes;
    @Column(columnDefinition = "text", nullable = false) private String itemsJson = "[]";

    public UUID getId() { return id; }
    public Instant getDate() { return date; } void setDate(Instant v) { date = v; }
    public String getSupplier() { return supplier; } void setSupplier(String v) { supplier = v; }
    public double getTotal() { return total; } void setTotal(double v) { total = v; }
    public String getNotes() { return notes; } void setNotes(String v) { notes = v; }
    public String getItemsJson() { return itemsJson; } void setItemsJson(String v) { itemsJson = v; }
}
