package br.com.caixacentral.auth;

import java.security.SecureRandom;
import java.util.HexFormat;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

/** Passwords and sessions. Passwords are only ever stored as BCrypt hashes. */
@Service
public class UserService {
    public static final int MIN_PASSWORD = 6;
    private static final SecureRandom RANDOM = new SecureRandom();

    private final BCryptPasswordEncoder encoder = new BCryptPasswordEncoder();
    private final AppUserRepository users;
    private final UserSessionRepository sessions;

    public UserService(AppUserRepository users, UserSessionRepository sessions) {
        this.users = users;
        this.sessions = sessions;
    }

    public boolean matches(AppUser user, String password) {
        return password != null && encoder.matches(password, user.getPasswordHash());
    }

    public void setPassword(AppUser user, String password) {
        if (password == null || password.length() < MIN_PASSWORD)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A senha precisa ter pelo menos " + MIN_PASSWORD + " caracteres.");
        user.setPasswordHash(encoder.encode(password));
    }

    /** The first password and the emergency reset come from the server's .env, which may be shorter than the minimum. */
    public void setPasswordFromServerConfig(AppUser user, String password) {
        user.setPasswordHash(encoder.encode(password));
    }

    @Transactional
    public String openSession(AppUser user) {
        sessions.deleteAll(sessions.findByUserId(user.getId()).stream().filter(UserSession::isExpired).toList());
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        return sessions.save(new UserSession(HexFormat.of().formatHex(bytes), user.getId())).getToken();
    }

    @Transactional
    public void closeSession(String token) {
        sessions.findById(token).ifPresent(sessions::delete);
    }

    /** Signs the user out everywhere, except on the device whose token is given (may be null). */
    @Transactional
    public void closeSessions(UUID userId, String except) {
        List<UserSession> others = sessions.findByUserId(userId).stream().filter(s -> !s.getToken().equals(except)).toList();
        sessions.deleteAll(others);
    }

    @Transactional
    public void delete(AppUser user) {
        closeSessions(user.getId(), null);
        users.delete(user);
    }
}
