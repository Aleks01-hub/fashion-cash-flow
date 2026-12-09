package br.com.caixacentral;

import static org.junit.jupiter.api.Assertions.assertEquals;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/** Cash drawer, purchases, suppliers, agenda, reservations and shared settings. */
class StoreOperationsApiTest extends ApiTestSupport {

    @BeforeEach
    void closeAnyOpenCashDrawer() {
        post("/api/cash/close", Map.of("counted", 0));
    }

    private double money(JsonNode node, String field) { return node.get(field).asDouble(); }

    @Test
    void theCashDrawerExpectsOnlyTheMoneyThatReallyEnteredIt() {
        String productId = product("Vestido do caixa", 100, 10);
        String customerId = customer("Cliente do caixa");

        assertEquals(201, post("/api/cash/open", Map.of("opening", 50)).status());
        assertEquals(409, post("/api/cash/open", Map.of("opening", 50)).status());

        post("/api/sales", sale(null, "Dinheiro", 100, item(productId, 1, 100)));
        post("/api/sales", sale(null, "Pix", 100, item(productId, 1, 100)));
        Map<String, Object> onFicha = sale(customerId, "Ficha (AV)", 30, item(productId, 1, 100));
        onFicha.put("entryMethod", "Dinheiro");
        post("/api/sales", onFicha);
        post("/api/customers/" + customerId + "/av/payments", Map.of("amount", 20, "method", "Dinheiro"));
        post("/api/customers/" + customerId + "/av/payments", Map.of("amount", 10, "method", "Pix"));
        post("/api/cash/movements", Map.of("type", "sangria", "amount", 40, "note", "Troco do banco"));
        post("/api/cash/movements", Map.of("type", "suprimento", "amount", 5, "note", "Moedas"));

        JsonNode current = get("/api/cash").body().get("current");
        // 50 + 100 (venda) + 30 (entrada) + 20 (abatimento) - 40 + 5
        assertEquals(165, money(current, "expected"));

        Resp closed = post("/api/cash/close", Map.of("counted", 160));
        assertEquals(200, closed.status(), closed.body().toString());
        assertEquals(-5, money(closed.body(), "difference"));
        assertEquals(true, get("/api/cash").body().get("current").isNull());
        assertEquals(165, money(get("/api/cash").body().get("history").get(0), "expected"));
    }

    @Test
    void aPurchaseEntersTheStockAndUpdatesTheCostTogether() {
        String productId = product("Calça comprada", 120, 2);

        Resp r = post("/api/purchases", Map.of("supplier", "Confecções Sol", "notes", "",
            "items", List.of(Map.of("productId", productId, "color", "Preto", "size", "M", "quantity", 5, "cost", 45))));

        assertEquals(201, r.status(), r.body().toString());
        assertEquals(225, money(r.body(), "total"));
        assertEquals(7, stock(productId));
        assertEquals(45, money(get("/api/products/" + productId).body(), "cost"));

        assertEquals(204, delete("/api/purchases/" + r.body().get("id").asText()).status());
        assertEquals(2, stock(productId));
    }

    @Test
    void suppliersAndAgendaEventsAreSavedOnTheServer() {
        Resp supplier = post("/api/suppliers", Map.of("name", "Tecidos Norte", "phone", "85999990000", "contact", "Bia"));
        Resp event = post("/api/events", Map.of("date", "2030-05-10", "title", "Liquidação", "type", "Promoção", "notes", ""));

        assertEquals(201, supplier.status(), supplier.body().toString());
        assertEquals(201, event.status(), event.body().toString());
        assertEquals(true, get("/api/suppliers").body().toString().contains("Tecidos Norte"));
        assertEquals(true, get("/api/events").body().toString().contains("Liquidação"));

        assertEquals(204, delete("/api/suppliers/" + supplier.body().get("id").asText()).status());
        assertEquals(204, delete("/api/events/" + event.body().get("id").asText()).status());
    }

    private Resp reserve(String productId, int qty) {
        return post("/api/reservations", Map.of("kind", "bag", "customerName", "Marina", "until", "2030-01-01",
            "items", List.of(Map.of("productId", productId, "color", "Preto", "size", "M", "quantity", qty))));
    }

    @Test
    void aReservationHoldsThePiecesAndGivesThemBack() {
        String productId = product("Blazer reservado", 200, 4);

        Resp r = reserve(productId, 3);

        assertEquals(201, r.status(), r.body().toString());
        assertEquals(600, money(r.body(), "value"));
        assertEquals(1, stock(productId));
        assertEquals(409, reserve(productId, 2).status());

        String id = r.body().get("id").asText();
        assertEquals(200, post("/api/reservations/" + id + "/return", Map.of()).status());
        assertEquals(4, stock(productId));
        assertEquals(409, post("/api/reservations/" + id + "/return", Map.of()).status());
    }

    @Test
    void sellingPartOfABagSellsWhatWasKeptAndReturnsTheRest() {
        String productId = product("Camisa condicional", 80, 5);
        String id = reserve(productId, 3).body().get("id").asText();

        Resp r = post("/api/reservations/" + id + "/sell", Map.of("paymentMethod", "Pix",
            "items", List.of(Map.of("productId", productId, "color", "Preto", "size", "M", "quantity", 1))));

        assertEquals(200, r.status(), r.body().toString());
        assertEquals("vendida", r.body().get("status").asText());
        assertEquals(4, stock(productId));
        JsonNode sale = get("/api/sales/" + r.body().get("saleId").asText()).body();
        assertEquals(80, money(sale, "total"));
        assertEquals("Marina", sale.get("customerName").asText());
    }

    @Test
    void settingsAreSharedByEveryDevice() {
        Resp saved = put("/api/settings", Map.of("businessName", "Loja da Praça", "defaultDueDays", 15,
            "stores", List.of("Matriz", "Quiosque"), "whatsapp", Map.of("enabled", true, "compra", "Oi {cliente}")));

        assertEquals(200, saved.status(), saved.body().toString());
        assertEquals("Loja da Praça", get("/api/settings").body().get("businessName").asText());
        assertEquals("Quiosque", get("/api/settings").body().get("stores").get(1).asText());
        assertEquals(400, put("/api/settings", Map.of("businessName", "", "defaultDueDays", 15,
            "stores", List.of())).status());
    }

    @Test
    void cancellingAFichaSaleThatWasPartlyPaidSaysHowMuchToGiveBack() {
        String productId = product("Jaqueta devolvida", 100, 3);
        String customerId = customer("Cliente que pagou parte");
        String saleId = post("/api/sales", sale(customerId, "Ficha (AV)", 0, item(productId, 1, 100))).body().get("id").asText();
        post("/api/customers/" + customerId + "/av/payments", Map.of("amount", 40, "method", "Dinheiro"));

        Resp r = delete("/api/sales/" + saleId);

        assertEquals(200, r.status(), r.body().toString());
        assertEquals(40, money(r.body(), "refund"));
        assertEquals(0, money(customerNow(customerId), "avBalance"));
        // The statement still adds up to the balance.
        assertEquals(0, statementTotal(customerNow(customerId)));
    }

    private double statementTotal(JsonNode customer) {
        try {
            double total = 0;
            for (JsonNode p : mapper.readTree(customer.get("purchasesJson").asText())) total += p.get("price").asDouble();
            for (JsonNode p : mapper.readTree(customer.get("paymentsJson").asText())) total -= p.get("amount").asDouble();
            return total;
        } catch (Exception e) { throw new RuntimeException(e); }
    }
}
