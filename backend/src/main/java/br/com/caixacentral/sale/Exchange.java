package br.com.caixacentral.sale;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

/** A return/exchange registered against one item of a sale. */
@Entity
@Table(name = "exchanges", indexes = @Index(name = "idx_exchanges_sale", columnList = "saleId"))
public class Exchange {
    @Id @GeneratedValue private UUID id;
    @Column(nullable = false) private Instant date;
    @Column(nullable = false) private UUID saleId;
    private long saleNumber;
    private UUID customerId;
    private String customerName;
    private UUID returnedItemId;
    private UUID returnedProductId;
    private String returnedProductName;
    private String returnedColor;
    private String returnedSize;
    private int returnedQuantity;
    private double returnedUnitPrice;
    private UUID replacementProductId;
    private String replacementProductName;
    private String replacementColor;
    private String replacementSize;
    private Integer replacementQuantity;
    private Double replacementUnitPrice;
    private double difference;
    @Column(columnDefinition = "text") private String notes;

    public UUID getId() { return id; }
    public Instant getDate() { return date; } public void setDate(Instant v) { date = v; }
    public UUID getSaleId() { return saleId; } public void setSaleId(UUID v) { saleId = v; }
    public long getSaleNumber() { return saleNumber; } public void setSaleNumber(long v) { saleNumber = v; }
    public UUID getCustomerId() { return customerId; } public void setCustomerId(UUID v) { customerId = v; }
    public String getCustomerName() { return customerName; } public void setCustomerName(String v) { customerName = v; }
    public UUID getReturnedItemId() { return returnedItemId; } public void setReturnedItemId(UUID v) { returnedItemId = v; }
    public UUID getReturnedProductId() { return returnedProductId; } public void setReturnedProductId(UUID v) { returnedProductId = v; }
    public String getReturnedProductName() { return returnedProductName; } public void setReturnedProductName(String v) { returnedProductName = v; }
    public String getReturnedColor() { return returnedColor; } public void setReturnedColor(String v) { returnedColor = v; }
    public String getReturnedSize() { return returnedSize; } public void setReturnedSize(String v) { returnedSize = v; }
    public int getReturnedQuantity() { return returnedQuantity; } public void setReturnedQuantity(int v) { returnedQuantity = v; }
    public double getReturnedUnitPrice() { return returnedUnitPrice; } public void setReturnedUnitPrice(double v) { returnedUnitPrice = v; }
    public UUID getReplacementProductId() { return replacementProductId; } public void setReplacementProductId(UUID v) { replacementProductId = v; }
    public String getReplacementProductName() { return replacementProductName; } public void setReplacementProductName(String v) { replacementProductName = v; }
    public String getReplacementColor() { return replacementColor; } public void setReplacementColor(String v) { replacementColor = v; }
    public String getReplacementSize() { return replacementSize; } public void setReplacementSize(String v) { replacementSize = v; }
    public Integer getReplacementQuantity() { return replacementQuantity; } public void setReplacementQuantity(Integer v) { replacementQuantity = v; }
    public Double getReplacementUnitPrice() { return replacementUnitPrice; } public void setReplacementUnitPrice(Double v) { replacementUnitPrice = v; }
    public double getDifference() { return difference; } public void setDifference(double v) { difference = v; }
    public String getNotes() { return notes; } public void setNotes(String v) { notes = v; }
}
