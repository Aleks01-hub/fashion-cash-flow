package br.com.caixacentral.sale;

import java.util.UUID;

/** JSON shape of an exchange as the frontend's ExchangeRecord expects it. */
public record ExchangeView(UUID id, String date, UUID saleId, long saleNumber, UUID customerId, String customerName,
                           Returned returned, Replacement replacement, double difference, String notes) {
    public record Returned(UUID saleItemId, UUID productId, String productName, String color, String size, int quantity, double unitPrice) {}
    public record Replacement(UUID productId, String productName, String color, String size, int quantity, double unitPrice) {}

    public static ExchangeView of(Exchange e) {
        Replacement replacement = e.getReplacementProductId() == null ? null : new Replacement(
            e.getReplacementProductId(), e.getReplacementProductName(), e.getReplacementColor(), e.getReplacementSize(),
            e.getReplacementQuantity() == null ? 0 : e.getReplacementQuantity(), e.getReplacementUnitPrice() == null ? 0 : e.getReplacementUnitPrice());
        return new ExchangeView(e.getId(), e.getDate().toString(), e.getSaleId(), e.getSaleNumber(), e.getCustomerId(), e.getCustomerName(),
            new Returned(e.getReturnedItemId(), e.getReturnedProductId(), e.getReturnedProductName(), e.getReturnedColor(), e.getReturnedSize(), e.getReturnedQuantity(), e.getReturnedUnitPrice()),
            replacement, e.getDifference(), e.getNotes());
    }
}
