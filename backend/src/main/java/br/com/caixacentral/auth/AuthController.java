package br.com.caixacentral.auth;

import java.time.Instant;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/auth")
public class AuthController {
    private static final int MAX_FAILURES = 5;
    private static final int BLOCK_SECONDS = 300;
    private record Failures(int count, Instant last) {}

    private final AppUserRepository users;
    private final UserService service;
    private final Map<String, Failures> failures = new ConcurrentHashMap<>();

    public AuthController(AppUserRepository users, UserService service) {
        this.users = users;
        this.service = service;
    }

    @Bean
    ApplicationRunner seedInitialAdministrator() {
        return args -> {
            String reset = System.getenv("RESET_ADMIN_PASSWORD");
            if (reset != null && !reset.isBlank() && users.count() != 0) {
                AppUser admin = users.findByLoginIgnoreCase("admin").orElseGet(this::newAdministrator);
                service.setPasswordFromServerConfig(admin, reset);
                admin.setRole(AppUser.ADMIN_ROLE);
                admin.setActive(true);
                users.save(admin);
                service.closeSessions(admin.getId(), null);
                System.out.println("Senha do admin redefinida. Apague RESET_ADMIN_PASSWORD do .env agora.");
                return;
            }
            if (users.count() != 0) return;
            String initialPassword = System.getenv("INITIAL_ADMIN_PASSWORD");
            if (initialPassword == null || initialPassword.isBlank()) {
                System.out.println("INITIAL_ADMIN_PASSWORD não definido; administrador inicial não foi criado.");
                return;
            }
            AppUser admin = newAdministrator();
            service.setPasswordFromServerConfig(admin, initialPassword);
            users.save(admin);
        };
    }

    private AppUser newAdministrator() {
        AppUser admin = new AppUser();
        admin.setLogin("admin");
        admin.setName("Administrador");
        admin.setRole(AppUser.ADMIN_ROLE);
        admin.setAccessMode("gestao");
        admin.setPermissionsJson(Permissions.write(Permissions.ALL));
        admin.setActive(true);
        return admin;
    }

    @PostMapping("/login")
    public Map<String, Object> login(@RequestBody LoginRequest request) {
        String login = request.login() == null ? "" : request.login().trim();
        String key = login.toLowerCase(Locale.ROOT);
        Failures before = failures.get(key);
        if (before != null && before.count() >= MAX_FAILURES && before.last().plusSeconds(BLOCK_SECONDS).isAfter(Instant.now()))
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "Muitas tentativas erradas. Espere cinco minutos e tente de novo.");

        AppUser user = users.findByLoginIgnoreCase(login).orElse(null);
        if (user == null || !user.isActive() || !service.matches(user, request.password())) {
            failures.merge(key, new Failures(1, Instant.now()), (old, one) -> new Failures(old.count() + 1, one.last()));
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Login ou senha inválidos.");
        }
        failures.remove(key);
        return Map.of("token", service.openSession(user), "user", UserView.of(user));
    }

    @PostMapping("/logout")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void logout(@RequestAttribute(ApiAuthInterceptor.TOKEN) String token) {
        service.closeSession(token);
    }

    @GetMapping("/me")
    public UserView me(@RequestAttribute(ApiAuthInterceptor.USER) AppUser user) {
        return UserView.of(user);
    }

    @PostMapping("/password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void changePassword(@RequestAttribute(ApiAuthInterceptor.USER) AppUser user,
                               @RequestAttribute(ApiAuthInterceptor.TOKEN) String token,
                               @RequestBody PasswordRequest request) {
        if (!service.matches(user, request.currentPassword()))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A senha atual não confere.");
        service.setPassword(user, request.newPassword());
        users.save(user);
        service.closeSessions(user.getId(), token);
    }

    public record LoginRequest(String login, String password) {}
    public record PasswordRequest(String currentPassword, String newPassword) {}
}
