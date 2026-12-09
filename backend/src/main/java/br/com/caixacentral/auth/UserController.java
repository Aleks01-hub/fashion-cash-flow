package br.com.caixacentral.auth;

import java.util.Comparator;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

/** User administration. The interceptor only lets administrators reach these routes. */
@RestController
@RequestMapping("/api/users")
public class UserController {
    private static final Set<String> ROLES = Set.of(AppUser.ADMIN_ROLE, "Gerente", "Vendedor", "Caixa");
    public record UserRequest(String login, String password, String name, String role, String accessMode, List<String> permissions, Boolean active) {}

    private final AppUserRepository users;
    private final UserService service;

    public UserController(AppUserRepository users, UserService service) {
        this.users = users;
        this.service = service;
    }

    @GetMapping
    public List<UserView> all() {
        return users.findAll().stream().sorted(Comparator.comparing(AppUser::getName, String.CASE_INSENSITIVE_ORDER)).map(UserView::of).toList();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public UserView create(@RequestBody UserRequest request) {
        AppUser user = new AppUser();
        apply(user, request);
        service.setPassword(user, request.password());
        return UserView.of(users.save(user));
    }

    @PutMapping("/{id}")
    public UserView update(@PathVariable UUID id, @RequestBody UserRequest request,
                           @RequestAttribute(ApiAuthInterceptor.USER) AppUser me,
                           @RequestAttribute(ApiAuthInterceptor.TOKEN) String token) {
        AppUser user = find(id);
        boolean self = user.getId().equals(me.getId());
        // Guarantees there is always an administrator: nobody can remove their own access.
        if (self && (Boolean.FALSE.equals(request.active()) || !AppUser.ADMIN_ROLE.equals(request.role())))
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Você não pode desativar nem rebaixar o seu próprio usuário.");
        apply(user, request);
        boolean newPassword = request.password() != null && !request.password().isBlank();
        if (newPassword) service.setPassword(user, request.password());
        users.save(user);
        if (!user.isActive() || newPassword) service.closeSessions(user.getId(), self ? token : null);
        return UserView.of(user);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable UUID id, @RequestAttribute(ApiAuthInterceptor.USER) AppUser me) {
        if (id.equals(me.getId())) throw new ResponseStatusException(HttpStatus.CONFLICT, "Você não pode excluir o seu próprio usuário.");
        service.delete(find(id));
    }

    private AppUser find(UUID id) {
        return users.findById(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Usuário não encontrado."));
    }

    private void apply(AppUser user, UserRequest request) {
        String login = request.login() == null ? "" : request.login().trim();
        String name = request.name() == null ? "" : request.name().trim();
        if (login.isEmpty() || name.isEmpty()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Informe o nome e o login.");
        if (!ROLES.contains(request.role())) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Perfil inválido.");
        users.findByLoginIgnoreCase(login).filter(other -> !other.getId().equals(user.getId())).ifPresent(other -> {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Já existe um usuário com o login " + login + ".");
        });
        user.setLogin(login);
        user.setName(name);
        user.setRole(request.role());
        user.setAccessMode("gestao".equals(request.accessMode()) ? "gestao" : "vendedor");
        user.setPermissionsJson(Permissions.write(request.permissions() == null ? List.of() : request.permissions()));
        user.setActive(!Boolean.FALSE.equals(request.active()));
    }
}
