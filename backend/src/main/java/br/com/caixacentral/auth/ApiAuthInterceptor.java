package br.com.caixacentral.auth;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.Optional;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;

@Component
public class ApiAuthInterceptor implements HandlerInterceptor {
    /** Request attributes the controllers can read. */
    public static final String USER = "caixa.user";
    public static final String TOKEN = "caixa.token";

    private final AppUserRepository users;
    private final UserSessionRepository sessions;

    public ApiAuthInterceptor(AppUserRepository users, UserSessionRepository sessions) {
        this.users = users;
        this.sessions = sessions;
    }

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) throws IOException {
        if ("OPTIONS".equalsIgnoreCase(request.getMethod())) return true;
        String authorization = request.getHeader("Authorization");
        if (authorization != null && authorization.startsWith("Bearer ")) {
            String token = authorization.substring(7);
            Optional<AppUser> user = sessions.findById(token).filter(s -> !s.isExpired())
                .flatMap(s -> users.findById(s.getUserId())).filter(AppUser::isActive);
            if (user.isPresent()) {
                String path = request.getRequestURI().substring(request.getContextPath().length()).replaceAll("/+$", "");
                if (!Permissions.allows(user.get(), request.getMethod(), path))
                    return refuse(response, HttpServletResponse.SC_FORBIDDEN, "Seu usuário não tem permissão para esta ação.");
                request.setAttribute(USER, user.get());
                request.setAttribute(TOKEN, token);
                return true;
            }
        }
        return refuse(response, HttpServletResponse.SC_UNAUTHORIZED, "Sessão ausente ou expirada. Entre novamente.");
    }

    private boolean refuse(HttpServletResponse response, int status, String message) throws IOException {
        response.setStatus(status);
        response.setContentType("application/json;charset=UTF-8");
        response.getWriter().write("{\"message\":\"" + message + "\"}");
        return false;
    }
}
