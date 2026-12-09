package br.com.caixacentral;

import br.com.caixacentral.auth.AppUser;
import br.com.caixacentral.auth.AppUserRepository;
import br.com.caixacentral.auth.UserSession;
import br.com.caixacentral.auth.UserSessionRepository;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;

/** Boots the whole API on a random port and talks to it over real HTTP, authentication included. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
public abstract class ApiTestSupport {
    public record Resp(int status, JsonNode body) {}

    @Value("${local.server.port}") protected int port;
    @Autowired protected ObjectMapper mapper;
    @Autowired private AppUserRepository users;
    @Autowired private UserSessionRepository sessions;
    private final HttpClient http = HttpClient.newHttpClient();
    protected String token;

    @BeforeEach
    void authenticate() {
        AppUser user = users.findByLoginIgnoreCase("tester").orElseGet(() -> {
            AppUser u = new AppUser();
            u.setLogin("tester"); u.setName("Tester"); u.setPasswordHash("x");
            return users.save(u);
        });
        token = "test-token";
        if (!sessions.existsById(token)) sessions.save(new UserSession(token, user.getId()));
    }

    protected Resp call(String method, String path, Object body, String bearer) {
        try {
            HttpRequest.Builder b = HttpRequest.newBuilder(URI.create("http://localhost:" + port + path)).header("Content-Type", "application/json");
            if (bearer != null) b.header("Authorization", "Bearer " + bearer);
            b.method(method, body == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofString(mapper.writeValueAsString(body)));
            HttpResponse<String> r = http.send(b.build(), HttpResponse.BodyHandlers.ofString());
            return new Resp(r.statusCode(), r.body().isBlank() ? mapper.nullNode() : mapper.readTree(r.body()));
        } catch (Exception e) { throw new RuntimeException(e); }
    }
    protected Resp get(String path) { return call("GET", path, null, token); }
    protected Resp post(String path, Object body) { return call("POST", path, body, token); }
    protected Resp put(String path, Object body) { return call("PUT", path, body, token); }
    protected Resp delete(String path) { return call("DELETE", path, null, token); }

    /** Creates a product with one variation (Preto / M). */
    protected String product(String name, double price, int qty) {
        Map<String, Object> body = Map.of("name", name, "price", price, "variationsJson",
            "[{\"color\":\"Preto\",\"size\":\"M\",\"qty\":" + qty + ",\"reserved\":0,\"inBag\":0}]");
        return post("/api/products", body).body().get("id").asText();
    }
    protected String customer(String name) {
        return post("/api/customers", Map.of("name", name, "whatsapp", "11999990000")).body().get("id").asText();
    }
    protected int stock(String productId) {
        try { return mapper.readTree(get("/api/products/" + productId).body().get("variationsJson").asText()).get(0).get("qty").asInt(); }
        catch (Exception e) { throw new RuntimeException(e); }
    }
    protected Map<String, Object> item(String productId, int qty, double unitPrice) {
        return Map.of("productId", productId, "productName", "Produto", "color", "Preto", "size", "M",
            "quantity", qty, "unitPrice", unitPrice, "discount", 0, "total", qty * unitPrice);
    }
    protected Map<String, Object> sale(String customerId, String method, double paid, Map<String, Object>... items) {
        double total = 0;
        for (Map<String, Object> i : items) total += ((Number) i.get("total")).doubleValue();
        java.util.HashMap<String, Object> body = new java.util.HashMap<>();
        body.put("customerId", customerId); body.put("customerName", "Cliente"); body.put("seller", "Alex"); body.put("store", "Loja");
        body.put("items", java.util.List.of(items)); body.put("subtotal", total); body.put("discount", 0); body.put("total", total);
        body.put("paymentMethod", method); body.put("amountPaid", paid); body.put("change", 0);
        body.put("dueDate", "Ficha (AV)".equals(method) ? "2030-01-31" : null); body.put("notes", "");
        return body;
    }
    protected JsonNode customerNow(String id) { return get("/api/customers/" + id).body(); }
    protected UUID uuid(String s) { return UUID.fromString(s); }
}
