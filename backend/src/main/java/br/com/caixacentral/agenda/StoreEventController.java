package br.com.caixacentral.agenda;

import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/events")
public class StoreEventController {
    private final StoreEventRepository repository;
    public StoreEventController(StoreEventRepository repository) { this.repository = repository; }

    @GetMapping public List<StoreEvent> all() { return repository.findAllByOrderByDateAsc(); }

    @PostMapping @ResponseStatus(HttpStatus.CREATED)
    public StoreEvent create(@RequestBody StoreEvent event) {
        if (event.getDate() == null || event.getTitle() == null || event.getTitle().isBlank())
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Informe a data e o título do evento.");
        return repository.save(event);
    }

    @DeleteMapping("/{id}") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable UUID id) { repository.deleteById(id); }
}
