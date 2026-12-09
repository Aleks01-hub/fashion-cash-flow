package br.com.caixacentral;

import static org.junit.jupiter.api.Assertions.*;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.*;
import org.junit.jupiter.api.Test;

@SuppressWarnings("unchecked")
class SalesApiTest extends ApiTestSupport {

    @Test
    void privateEndpointsRefuseCallsWithoutToken() {
        assertEquals(401, call("GET", "/api/products", null, null).status());
        assertEquals(401, call("POST", "/api/sales", Map.of(), "token-invalido").status());
        assertEquals(200, call("GET", "/api/health", null, null).status());
    }

    @Test
    void saleReducesStockOnceAndRecordsMovement() {
        String p = product("Vestido venda", 100, 5);
        Resp created = post("/api/sales", sale(null, "Dinheiro", 200, item(p, 2, 100)));
        assertEquals(201, created.status());
        assertEquals("pago", created.body().get("paymentStatus").asText());
        assertEquals(3, stock(p));
        JsonNode movements = get("/api/stock/movements").body();
        boolean found = false;
        for (JsonNode m : movements) if (m.get("productId").asText().equals(p)) { found = true; assertEquals("venda", m.get("type").asText()); assertEquals(-2, m.get("quantity").asInt()); }
        assertTrue(found);
        // Reading the sale list serialises the items even with open-in-view disabled.
        JsonNode list = get("/api/sales").body();
        assertTrue(list.isArray() && list.size() > 0);
        assertEquals(2, get("/api/sales/" + created.body().get("id").asText()).body().get("items").get(0).get("quantity").asInt());
    }

    @Test
    void moneyIsStoredInWholeCents() {
        String p = product("Soma quebrada", 134.05, 3);
        Resp created = post("/api/sales", sale(null, "Pix", 134.05 + 159.9, item(p, 1, 134.05 + 159.9)));
        assertEquals(201, created.status());
        assertEquals("293.95", created.body().get("total").asText());
        assertEquals("293.95", created.body().get("items").get(0).get("total").asText());
    }

    @Test
    void insufficientStockRejectsWholeSaleWithReadableMessage() {
        String a = product("Peça A", 50, 5), b = product("Peça B", 50, 1);
        int salesBefore = get("/api/sales").body().size();
        Resp r = post("/api/sales", sale(null, "Pix", 150, item(a, 3, 50), item(b, 2, 50)));
        assertEquals(409, r.status());
        assertTrue(r.body().get("message").asText().contains("Estoque insuficiente"));
        assertEquals(5, stock(a));
        assertEquals(1, stock(b));
        assertEquals(salesBefore, get("/api/sales").body().size());
    }

    @Test
    void twoLinesOfTheSameVariationCannotOversell() {
        String p = product("Linhas repetidas", 10, 3);
        assertEquals(409, post("/api/sales", sale(null, "Pix", 40, item(p, 2, 10), item(p, 2, 10))).status());
        assertEquals(3, stock(p));
    }

    @Test
    void simultaneousSalesOfTheLastUnitNeverGoNegative() throws Exception {
        String p = product("Última unidade", 80, 1);
        int threads = 8;
        ExecutorService pool = Executors.newFixedThreadPool(threads);
        CountDownLatch start = new CountDownLatch(1);
        List<Future<Integer>> results = new ArrayList<>();
        for (int i = 0; i < threads; i++) results.add(pool.submit(() -> { start.await(); return post("/api/sales", sale(null, "Pix", 80, item(p, 1, 80))).status(); }));
        start.countDown();
        int created = 0, conflicts = 0;
        for (Future<Integer> f : results) { int s = f.get(30, TimeUnit.SECONDS); if (s == 201) created++; else if (s == 409) conflicts++; }
        pool.shutdown();
        assertEquals(1, created, "só uma venda pode ficar com a última unidade");
        assertEquals(threads - 1, conflicts);
        assertEquals(0, stock(p));
    }

    @Test
    void editingASaleRebalancesStockAndFicha() {
        String p = product("Edição", 100, 10), c = customer("Cliente edição");
        String id = post("/api/sales", sale(c, "Ficha (AV)", 0, item(p, 2, 100))).body().get("id").asText();
        assertEquals(8, stock(p));
        assertEquals(200, customerNow(c).get("avBalance").asDouble(), 0.001);

        Resp edited = put("/api/sales/" + id, sale(c, "Ficha (AV)", 50, item(p, 5, 100)));
        assertEquals(200, edited.status());
        assertEquals(5, stock(p));
        JsonNode customer = customerNow(c);
        assertEquals(500, customer.get("avTotal").asDouble(), 0.001);
        assertEquals(450, customer.get("avBalance").asDouble(), 0.001);

        assertEquals(409, put("/api/sales/" + id, sale(c, "Ficha (AV)", 0, item(p, 99, 100))).status());
        assertEquals(5, stock(p));
        assertEquals(450, customerNow(c).get("avBalance").asDouble(), 0.001);
    }

    @Test
    void cancellingRestoresStockAndFichaExactlyOnce() {
        String p = product("Cancelamento", 100, 4), c = customer("Cliente cancelamento");
        String id = post("/api/sales", sale(c, "Ficha (AV)", 0, item(p, 3, 100))).body().get("id").asText();
        assertEquals(1, stock(p));
        assertEquals(200, delete("/api/sales/" + id).status());
        assertEquals(4, stock(p));
        JsonNode customer = customerNow(c);
        assertEquals(0, customer.get("avBalance").asDouble(), 0.001);
        assertEquals(0, customer.get("avTotal").asDouble(), 0.001);
        assertEquals(404, delete("/api/sales/" + id).status());
        assertEquals(4, stock(p), "um segundo cancelamento não pode devolver estoque de novo");
    }

    @Test
    void exchangeMovesStockAdjustsFichaAndRespectsReturnableQuantity() {
        String old = product("Troca antiga", 100, 5), repl = product("Troca nova", 150, 5), c = customer("Cliente troca");
        Resp sale = post("/api/sales", sale(c, "Ficha (AV)", 0, item(old, 2, 100)));
        String saleId = sale.body().get("id").asText(), itemId = sale.body().get("items").get(0).get("id").asText();
        assertEquals(3, stock(old));

        Map<String, Object> body = Map.of("returnedItemId", itemId, "returnedQty", 1, "notes", "tamanho",
            "replacement", Map.of("productId", repl, "color", "Preto", "size", "M", "quantity", 1));
        Resp ex = post("/api/sales/" + saleId + "/exchanges", body);
        assertEquals(201, ex.status());
        assertEquals(50, ex.body().get("difference").asDouble(), 0.001);
        assertEquals(1, ex.body().get("returned").get("quantity").asInt());
        assertEquals(4, stock(old));
        assertEquals(4, stock(repl));
        assertEquals(250, customerNow(c).get("avBalance").asDouble(), 0.001);
        assertEquals(1, get("/api/exchanges").body().size() >= 1 ? 1 : 0);

        assertEquals(409, post("/api/sales/" + saleId + "/exchanges", Map.of("returnedItemId", itemId, "returnedQty", 2)).status());
        assertEquals(409, put("/api/sales/" + saleId, sale(c, "Ficha (AV)", 0, item(old, 2, 100))).status(), "venda com troca não pode ser editada");

        // Cancelling undoes the sale and the exchange together: the stock goes back to what it was before the sale.
        assertEquals(200, delete("/api/sales/" + saleId).status());
        assertEquals(5, stock(old));
        assertEquals(5, stock(repl));
        assertEquals(0, customerNow(c).get("avBalance").asDouble(), 0.001);
    }

    @Test
    void fichaStatementAlwaysAddsUpToTheBalanceAfterReturnsAndExchanges() {
        String cheap = product("Extrato barato", 100, 5), pricey = product("Extrato caro", 150, 5), c = customer("Cliente extrato");
        Resp sale = post("/api/sales", sale(c, "Ficha (AV)", 0, item(cheap, 3, 100)));
        String saleId = sale.body().get("id").asText(), itemId = sale.body().get("items").get(0).get("id").asText();

        assertEquals(201, post("/api/sales/" + saleId + "/exchanges", Map.of("returnedItemId", itemId, "returnedQty", 1)).status());
        assertEquals(200, customerNow(c).get("avBalance").asDouble(), 0.001);
        assertEquals(200, statementTotal(c), 0.001, "a devolução precisa aparecer no extrato");

        assertEquals(201, post("/api/sales/" + saleId + "/exchanges", Map.of("returnedItemId", itemId, "returnedQty", 1,
            "replacement", Map.of("productId", pricey, "color", "Preto", "size", "M", "quantity", 1))).status());
        assertEquals(250, customerNow(c).get("avBalance").asDouble(), 0.001);
        assertEquals(250, statementTotal(c), 0.001, "a diferença da troca precisa aparecer no extrato");

        assertEquals(200, delete("/api/sales/" + saleId).status());
        assertEquals(0, statementTotal(c), 0.001);
        assertEquals("[]", customerNow(c).get("purchasesJson").asText());
        assertEquals("[]", customerNow(c).get("paymentsJson").asText());
    }

    /** What the customer reads on the ficha: everything bought minus everything paid or credited. */
    private double statementTotal(String customerId) {
        try {
            JsonNode customer = customerNow(customerId);
            double total = 0;
            for (JsonNode p : mapper.readTree(customer.get("purchasesJson").asText())) total += p.get("price").asDouble();
            for (JsonNode p : mapper.readTree(customer.get("paymentsJson").asText())) total -= p.get("amount").asDouble();
            return total;
        } catch (Exception e) { throw new RuntimeException(e); }
    }
}
