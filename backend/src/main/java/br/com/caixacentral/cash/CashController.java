package br.com.caixacentral.cash;

import br.com.caixacentral.auth.ApiAuthInterceptor;
import br.com.caixacentral.auth.AppUser;
import br.com.caixacentral.cash.CashService.CashView;
import java.util.HashMap;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/cash")
public class CashController {
    public record OpenRequest(double opening) {}
    public record MoveRequest(String type, double amount, String note) {}
    public record CloseRequest(double counted) {}

    private final CashService service;
    public CashController(CashService service) { this.service = service; }

    @GetMapping
    public Map<String, Object> get() {
        Map<String, Object> body = new HashMap<>();
        body.put("current", service.current().orElse(null));
        body.put("history", service.history());
        return body;
    }

    @PostMapping("/open") @ResponseStatus(HttpStatus.CREATED)
    public CashView open(@RequestBody OpenRequest request, @RequestAttribute(ApiAuthInterceptor.USER) AppUser user) {
        return service.open(request.opening(), user.getName());
    }

    @PostMapping("/movements") @ResponseStatus(HttpStatus.CREATED)
    public CashView move(@RequestBody MoveRequest request, @RequestAttribute(ApiAuthInterceptor.USER) AppUser user) {
        return service.move(request.type(), request.amount(), request.note(), user.getName());
    }

    @PostMapping("/close")
    public CashView close(@RequestBody CloseRequest request, @RequestAttribute(ApiAuthInterceptor.USER) AppUser user) {
        return service.close(request.counted(), user.getName());
    }
}
