package br.com.caixacentral;

import static org.junit.jupiter.api.Assertions.*;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.Map;
import org.junit.jupiter.api.Test;

class FichaAndCatalogueApiTest extends ApiTestSupport {

    @Test
    void fichaPaymentsReduceBalanceAndKeepHistory() throws Exception {
        String p = product("Ficha", 100, 10), c = customer("Cliente ficha");
        post("/api/sales", sale(c, "Ficha (AV)", 0, item(p, 3, 100)));
        assertEquals(300, customerNow(c).get("avBalance").asDouble(), 0.001);

        Resp partial = post("/api/customers/" + c + "/av/payments", Map.of("amount", 100, "method", "Pix"));
        assertEquals(201, partial.status());
        assertEquals(200, partial.body().get("avBalance").asDouble(), 0.001);

        Resp tooMuch = post("/api/customers/" + c + "/av/payments", Map.of("amount", 500, "method", "Pix"));
        assertEquals(409, tooMuch.status());
        assertTrue(tooMuch.body().get("message").asText().contains("saldo"));
        assertEquals(400, post("/api/customers/" + c + "/av/payments", Map.of("amount", 0, "method", "Pix")).status());

        Resp full = post("/api/customers/" + c + "/av/payments", Map.of("amount", 200, "method", "Dinheiro"));
        assertEquals(0, full.body().get("avBalance").asDouble(), 0.001);
        assertEquals(300, full.body().get("avTotal").asDouble(), 0.001);
        JsonNode payments = mapper.readTree(full.body().get("paymentsJson").asText());
        assertEquals(2, payments.size());
        assertEquals(0, payments.get(0).get("balanceAfter").asDouble(), 0.001);
        assertEquals(100, payments.get(1).get("amount").asDouble(), 0.001);
        assertEquals(1, mapper.readTree(full.body().get("purchasesJson").asText()).size());
    }

    @Test
    void ledgerPurchaseAndInstalmentPlan() throws Exception {
        String c = customer("Cliente plano");
        assertEquals(409, put("/api/customers/" + c + "/av/plan", Map.of("installments", 3)).status(), "sem ficha ainda");
        Resp purchase = post("/api/customers/" + c + "/av/purchases", Map.of("items", "Blusa", "price", 90));
        assertEquals(201, purchase.status());
        assertEquals(90, purchase.body().get("avBalance").asDouble(), 0.001);
        assertNotNull(purchase.body().get("avDueDate"));

        Resp plan = put("/api/customers/" + c + "/av/plan", Map.of("installments", 3));
        assertEquals("parcelado", mapper.readTree(plan.body().get("avPlanJson").asText()).get("plan").get("mode").asText());
        Resp paid = post("/api/customers/" + c + "/av/payments", Map.of("amount", 30, "method", "Pix"));
        assertEquals(3, mapper.readTree(paid.body().get("avPlanJson").asText()).get("plan").get("remainingInstallments").asInt());
        assertEquals(400, put("/api/customers/" + c + "/av/plan", Map.of("installments", 0)).status());
    }

    @Test
    void staleCustomerUpdateCannotOverwriteFichaBalance() {
        String p = product("Cliente velho", 100, 10), c = customer("Cliente velho");
        JsonNode stale = customerNow(c);
        post("/api/sales", sale(c, "Ficha (AV)", 0, item(p, 1, 100)));
        Map<String, Object> body = Map.of("name", "Nome corrigido", "whatsapp", "11999990000", "avTotal", 0, "avBalance", 0,
            "paymentsJson", "[]", "purchasesJson", "[]");
        assertEquals(200, put("/api/customers/" + c, body).status());
        JsonNode now = customerNow(c);
        assertEquals("Nome corrigido", now.get("name").asText());
        assertEquals(100, now.get("avBalance").asDouble(), 0.001);
        assertEquals("[]", stale.get("purchasesJson").asText());
        assertNotEquals("[]", now.get("purchasesJson").asText());
    }

    @Test
    void staleProductUpdateCannotOverwriteStock() {
        String p = product("Produto velho", 100, 10);
        post("/api/sales", sale(null, "Pix", 200, item(p, 4, 50)));
        assertEquals(6, stock(p));
        // A device that still shows 10 units saves a new price.
        Map<String, Object> body = Map.of("name", "Produto velho", "price", 120, "variationsJson",
            "[{\"color\":\"Preto\",\"size\":\"M\",\"qty\":10,\"reserved\":0,\"inBag\":0}]");
        Resp r = put("/api/products/" + p, body);
        assertEquals(200, r.status());
        assertEquals(120, r.body().get("price").asDouble(), 0.001);
        assertEquals(6, stock(p));
    }

    @Test
    void productEditCanAddAndRemoveVariationsWithMovements() throws Exception {
        String p = product("Variações", 100, 4);
        Map<String, Object> body = Map.of("name", "Variações", "price", 100, "variationsJson",
            "[{\"color\":\"Azul\",\"size\":\"G\",\"qty\":7,\"reserved\":0,\"inBag\":0}]");
        Resp r = put("/api/products/" + p, body);
        JsonNode variations = mapper.readTree(r.body().get("variationsJson").asText());
        assertEquals(1, variations.size());
        assertEquals("Azul", variations.get(0).get("color").asText());
        assertEquals(7, variations.get(0).get("qty").asInt());
        int related = 0, sum = 0;
        for (JsonNode m : get("/api/stock/movements").body()) if (m.get("productId").asText().equals(p)) { related++; sum += m.get("quantity").asInt(); }
        assertEquals(2, related, "estoque inicial da nova variação + baixa da removida");
        assertEquals(3, sum);
    }

    @Test
    void stockAdjustmentNeverLeavesNegativeStock() {
        String p = product("Ajuste", 10, 2);
        assertEquals(201, post("/api/stock/adjustments", Map.of("productId", p, "color", "Preto", "size", "M", "quantity", 3, "type", "entrada", "note", "x")).status());
        assertEquals(5, stock(p));
        assertEquals(409, post("/api/stock/adjustments", Map.of("productId", p, "color", "Preto", "size", "M", "quantity", -6, "type", "ajuste", "note", "x")).status());
        assertEquals(5, stock(p));
    }
}
