package br.com.caixacentral.sale;

import br.com.caixacentral.auth.ApiAuthInterceptor;
import br.com.caixacentral.auth.AppUser;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api")
public class SaleController {
    private final SaleRepository repository;
    private final ExchangeRepository exchanges;
    private final SaleService service;

    public SaleController(SaleRepository repository, ExchangeRepository exchanges, SaleService service) {
        this.repository = repository;
        this.exchanges = exchanges;
        this.service = service;
    }

    @GetMapping("/sales")
    public List<Sale> all() {
        return repository.findAll().stream()
            .sorted(Comparator.comparing(Sale::getDate, Comparator.nullsLast(Comparator.reverseOrder())))
            .toList();
    }

    @GetMapping("/sales/{id}")
    public Sale one(@PathVariable UUID id) {
        return repository.findById(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Venda não encontrada."));
    }

    @PostMapping("/sales")
    @ResponseStatus(HttpStatus.CREATED)
    public Sale create(@RequestBody Sale sale, @RequestAttribute(ApiAuthInterceptor.USER) AppUser user) {
        sale.setSeller(user.getName());
        return service.create(sale);
    }

    @PutMapping("/sales/{id}")
    public Sale update(@PathVariable UUID id, @RequestBody Sale sale) { return service.update(id, sale); }

    @DeleteMapping("/sales/{id}")
    public SaleService.CancelResult cancel(@PathVariable UUID id) { return service.cancel(id); }

    @PostMapping("/sales/{id}/exchanges")
    @ResponseStatus(HttpStatus.CREATED)
    public ExchangeView exchange(@PathVariable UUID id, @RequestBody SaleService.ExchangeRequest request) {
        return ExchangeView.of(service.exchange(id, request));
    }

    @GetMapping("/exchanges")
    public List<ExchangeView> allExchanges() {
        return exchanges.findAll().stream().sorted(Comparator.comparing(Exchange::getDate).reversed()).map(ExchangeView::of).toList();
    }
}
