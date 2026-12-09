package br.com.caixacentral.auth;

import java.util.List;
import java.util.UUID;

/** What the screen may know about a user: never the password hash. */
public record UserView(UUID id, String login, String name, String role, String accessMode, List<String> permissions, boolean active) {
    public static UserView of(AppUser u) {
        return new UserView(u.getId(), u.getLogin(), u.getName(), u.getRole(), u.getAccessMode(), Permissions.of(u), u.isActive());
    }
}
