package br.com.caixacentral;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class UsersApiTest extends ApiTestSupport {

    private record Created(String id, String login) {}

    private static String unique(String prefix) { return prefix + "-" + UUID.randomUUID().toString().substring(0, 8); }

    private Created user(String role, List<String> permissions) {
        String login = unique("u");
        Resp r = post("/api/users", Map.of("login", login, "password", "senha-teste-1", "name", "Pessoa", "role", role,
            "accessMode", "vendedor", "permissions", permissions, "active", true));
        assertEquals(201, r.status(), r.body().toString());
        return new Created(r.body().get("id").asText(), login);
    }

    private Resp login(String login, String password) {
        return call("POST", "/api/auth/login", Map.of("login", login, "password", password), null);
    }

    private String tokenOf(Created u) { return login(u.login(), "senha-teste-1").body().get("token").asText(); }

    @Test
    void anAdministratorCreatesAUserWhoCanThenSignIn() {
        Created u = user("Vendedor", List.of("clientes", "estoque"));

        Resp r = login(u.login(), "senha-teste-1");

        assertEquals(200, r.status());
        assertEquals("clientes", r.body().get("user").get("permissions").get(0).asText());
        assertTrue(get("/api/users").body().toString().contains(u.login()));
        assertTrue(!get("/api/users").body().toString().contains("passwordHash"));
    }

    @Test
    void signingInOnASecondDeviceKeepsTheFirstOneSignedIn() {
        Created u = user("Vendedor", List.of("clientes"));
        String computer = tokenOf(u);
        String phone = tokenOf(u);

        assertEquals(200, call("GET", "/api/auth/me", null, computer).status());
        assertEquals(200, call("GET", "/api/auth/me", null, phone).status());

        call("POST", "/api/auth/logout", Map.of(), phone);
        assertEquals(401, call("GET", "/api/auth/me", null, phone).status());
        assertEquals(200, call("GET", "/api/auth/me", null, computer).status());
    }

    @Test
    void onlyAnAdministratorManagesUsers() {
        String seller = tokenOf(user("Vendedor", List.of("clientes", "configuracoes", "gestao")));

        assertEquals(403, call("GET", "/api/users", null, seller).status());
        assertEquals(403, call("POST", "/api/users", Map.of("login", unique("x"), "password", "senha-teste-1",
            "name", "X", "role", "Administrador"), seller).status());
    }

    @Test
    void changingTheOwnPasswordNeedsTheCurrentOneAndSignsOutTheOtherDevices() {
        Created u = user("Vendedor", List.of("clientes"));
        String computer = tokenOf(u);
        String phone = tokenOf(u);

        assertEquals(400, call("POST", "/api/auth/password",
            Map.of("currentPassword", "errada", "newPassword", "senha-nova-2"), computer).status());
        assertEquals(204, call("POST", "/api/auth/password",
            Map.of("currentPassword", "senha-teste-1", "newPassword", "senha-nova-2"), computer).status());

        assertEquals(200, call("GET", "/api/auth/me", null, computer).status());
        assertEquals(401, call("GET", "/api/auth/me", null, phone).status());
        assertEquals(401, login(u.login(), "senha-teste-1").status());
        assertEquals(200, login(u.login(), "senha-nova-2").status());
    }

    @Test
    void deactivatingAUserEndsTheirSessions() {
        Created u = user("Vendedor", List.of("clientes"));
        String session = tokenOf(u);

        Resp r = put("/api/users/" + u.id(), Map.of("login", u.login(), "name", "Pessoa", "role", "Vendedor",
            "accessMode", "vendedor", "permissions", List.of("clientes"), "active", false));

        assertEquals(200, r.status(), r.body().toString());
        assertEquals(401, call("GET", "/api/auth/me", null, session).status());
        assertEquals(401, login(u.login(), "senha-teste-1").status());
    }

    @Test
    void nobodyCanDeleteOrDemoteTheirOwnAccount() {
        String me = get("/api/auth/me").body().get("id").asText();

        assertEquals(409, delete("/api/users/" + me).status());
        assertEquals(409, put("/api/users/" + me, Map.of("login", "tester", "name", "Tester", "role", "Vendedor",
            "accessMode", "gestao", "permissions", List.of(), "active", true)).status());
        assertEquals(200, get("/api/users").status());
    }

    @Test
    void duplicateLoginsAndShortPasswordsAreRefused() {
        Created u = user("Vendedor", List.of());

        assertEquals(409, post("/api/users", Map.of("login", u.login().toUpperCase(), "password", "senha-teste-1",
            "name", "Outra", "role", "Vendedor")).status());
        assertEquals(400, post("/api/users", Map.of("login", unique("y"), "password", "123",
            "name", "Outra", "role", "Vendedor")).status());
    }

    @Test
    void aSellerCanSellButNotChangeProductsOrUndoSales() {
        String seller = tokenOf(user("Vendedor", List.of("clientes", "estoque", "reservas")));
        String productId = product("Blusa do vendedor", 50, 5);

        Resp sold = call("POST", "/api/sales", sale(null, "Pix", 50, item(productId, 1, 50)), seller);

        assertEquals(201, sold.status(), sold.body().toString());
        assertEquals(403, call("POST", "/api/products", Map.of("name", "X", "price", 1), seller).status());
        assertEquals(403, call("DELETE", "/api/sales/" + sold.body().get("id").asText(), null, seller).status());
    }

    @Test
    void theSaleRecordsWhoIsSignedInAsTheSeller() {
        String seller = tokenOf(user("Vendedor", List.of()));
        String productId = product("Saia do turno", 40, 3);

        Resp sold = call("POST", "/api/sales", sale(null, "Pix", 40, item(productId, 1, 40)), seller);

        assertEquals("Pessoa", sold.body().get("seller").asText());
    }

    @Test
    void repeatedWrongPasswordsBlockTheLoginForAWhile() {
        Created u = user("Vendedor", List.of());
        for (int i = 0; i < 5; i++) assertEquals(401, login(u.login(), "errada").status());

        assertEquals(429, login(u.login(), "senha-teste-1").status());
    }
}
