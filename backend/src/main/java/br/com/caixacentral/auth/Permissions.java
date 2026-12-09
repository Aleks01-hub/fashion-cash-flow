package br.com.caixacentral.auth;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.List;

/**
 * Which permission each request needs. The screen hides what a user cannot do, but this is what enforces it.
 * Administrators may do everything.
 */
public final class Permissions {
    public static final List<String> ALL = List.of("dashboard", "clientes", "vendas", "produtos", "gestao", "configuracoes", "estoque", "reservas");
    private static final ObjectMapper JSON = new ObjectMapper();

    private Permissions() {}

    public static List<String> of(AppUser user) {
        try { return JSON.readValue(user.getPermissionsJson(), new TypeReference<List<String>>() {}); }
        catch (Exception ex) { return List.of(); }
    }

    static String write(List<String> permissions) {
        try { return JSON.writeValueAsString(permissions.stream().filter(ALL::contains).distinct().toList()); }
        catch (Exception ex) { throw new IllegalStateException(ex); }
    }

    static boolean allows(AppUser user, String method, String path) {
        if (user.isAdmin()) return true;
        if (under(path, "/api/users")) return false;
        if (under(path, "/api/auth")) return true;
        if (under(path, "/api/cash") || under(path, "/api/purchases") || under(path, "/api/suppliers")) return any(user, "gestao");
        if ("GET".equals(method) || "HEAD".equals(method)) return true;

        if (under(path, "/api/sales")) {
            // Every seller registers sales; changing or undoing one needs the sales permission.
            return ("POST".equals(method) && path.equals("/api/sales")) || any(user, "vendas");
        }
        if (under(path, "/api/customers")) return ("POST".equals(method) && path.equals("/api/customers")) || any(user, "clientes");
        if (under(path, "/api/products")) return any(user, "produtos");
        if (under(path, "/api/stock")) return any(user, "produtos", "estoque", "gestao", "reservas");
        if (under(path, "/api/reservations")) return any(user, "reservas", "vendas");
        if (under(path, "/api/events")) return any(user, "gestao");
        if (under(path, "/api/settings")) return any(user, "configuracoes");
        return under(path, "/api/whatsapp");
    }

    private static boolean under(String path, String base) { return path.equals(base) || path.startsWith(base + "/"); }

    private static boolean any(AppUser user, String... wanted) {
        List<String> has = of(user);
        for (String permission : wanted) if (has.contains(permission)) return true;
        return false;
    }
}
