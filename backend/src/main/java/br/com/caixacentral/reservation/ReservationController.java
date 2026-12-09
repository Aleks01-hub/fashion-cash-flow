package br.com.caixacentral.reservation;

import br.com.caixacentral.auth.ApiAuthInterceptor;
import br.com.caixacentral.auth.AppUser;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/reservations")
public class ReservationController {
    private final ReservationRepository repository;
    private final ReservationService service;

    public ReservationController(ReservationRepository repository, ReservationService service) {
        this.repository = repository;
        this.service = service;
    }

    @GetMapping public List<Reservation> all() { return repository.findTop200ByOrderByCreatedAtDesc(); }

    @PostMapping @ResponseStatus(HttpStatus.CREATED)
    public Reservation create(@RequestBody ReservationService.Request request) { return service.create(request); }

    @PostMapping("/{id}/return")
    public Reservation giveBack(@PathVariable UUID id) { return service.giveBack(id); }

    @PostMapping("/{id}/sell")
    public Reservation sell(@PathVariable UUID id, @RequestBody ReservationService.SellRequest request,
                            @RequestAttribute(ApiAuthInterceptor.USER) AppUser user) {
        return service.sell(id, request, user.getName());
    }
}
