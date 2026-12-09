package br.com.caixacentral.supply;

import java.util.Comparator;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api")
public class SupplyController {
    private final SupplierRepository suppliers;
    private final PurchaseRepository purchases;
    private final PurchaseService service;

    public SupplyController(SupplierRepository suppliers, PurchaseRepository purchases, PurchaseService service) {
        this.suppliers = suppliers;
        this.purchases = purchases;
        this.service = service;
    }

    @GetMapping("/suppliers")
    public List<Supplier> allSuppliers() {
        return suppliers.findAll().stream().sorted(Comparator.comparing(Supplier::getName, String.CASE_INSENSITIVE_ORDER)).toList();
    }

    @PostMapping("/suppliers") @ResponseStatus(HttpStatus.CREATED)
    public Supplier createSupplier(@RequestBody Supplier supplier) {
        if (supplier.getName() == null || supplier.getName().isBlank())
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Informe o nome do fornecedor.");
        return suppliers.save(supplier);
    }

    @DeleteMapping("/suppliers/{id}") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteSupplier(@PathVariable UUID id) { suppliers.deleteById(id); }

    @GetMapping("/purchases")
    public List<Purchase> allPurchases() { return purchases.findTop200ByOrderByDateDesc(); }

    @PostMapping("/purchases") @ResponseStatus(HttpStatus.CREATED)
    public Purchase register(@RequestBody PurchaseService.Request request) { return service.register(request); }

    @DeleteMapping("/purchases/{id}") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void cancel(@PathVariable UUID id) { service.cancel(id); }
}
