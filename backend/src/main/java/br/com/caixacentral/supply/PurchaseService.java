package br.com.caixacentral.supply;

import br.com.caixacentral.product.Product;
import br.com.caixacentral.product.ProductRepository;
import br.com.caixacentral.stock.StockService;
import br.com.caixacentral.stock.StockService.Change;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Instant;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

/** The purchase, the stock entry and the new cost of each product succeed or fail together. */
@Service
public class PurchaseService {
    public record Line(UUID productId, String productName, String color, String size, int quantity, double cost) {}
    public record Request(String supplier, String notes, List<Line> items) {}

    private final PurchaseRepository purchases;
    private final ProductRepository products;
    private final StockService stock;
    private final ObjectMapper mapper;

    public PurchaseService(PurchaseRepository purchases, ProductRepository products, StockService stock, ObjectMapper mapper) {
        this.purchases = purchases;
        this.products = products;
        this.stock = stock;
        this.mapper = mapper;
    }

    @Transactional
    public Purchase register(Request request) {
        String supplier = request.supplier() == null ? "" : request.supplier().trim();
        if (supplier.isEmpty() || request.items() == null || request.items().isEmpty())
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Informe o fornecedor e pelo menos um item.");
        if (request.items().stream().anyMatch(l -> l.productId() == null || l.quantity() < 1 || !(l.cost() >= 0)))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Item de compra inválido.");

        stock.apply(request.items().stream()
            .map(l -> new Change(l.productId(), l.color(), l.size(), l.quantity(), "compra", "Compra de " + supplier)).toList());

        List<Line> lines = new ArrayList<>();
        double total = 0;
        for (Line line : request.items()) {
            Product product = products.findById(line.productId()).orElseThrow();
            product.setCost(line.cost());
            product.setSupplier(supplier);
            Map<String, Object> details = readDetails(product);
            details.put("cost", line.cost());
            details.put("supplier", supplier);
            product.setDetailsJson(write(details));
            products.save(product);
            lines.add(new Line(line.productId(), product.getName(), line.color(), line.size(), line.quantity(), line.cost()));
            total += line.cost() * line.quantity();
        }

        Purchase purchase = new Purchase();
        purchase.setDate(Instant.now());
        purchase.setSupplier(supplier);
        purchase.setNotes(request.notes() == null ? "" : request.notes());
        purchase.setItemsJson(write(lines));
        purchase.setTotal(Math.round(total * 100.0) / 100.0);
        return purchases.save(purchase);
    }

    /** Undoes a purchase registered by mistake; refused if the pieces were already sold. */
    @Transactional
    public void cancel(UUID id) {
        Purchase purchase = purchases.findById(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Compra não encontrada."));
        try {
            List<Line> lines = mapper.readValue(purchase.getItemsJson(), new TypeReference<List<Line>>() {});
            stock.apply(lines.stream()
                .map(l -> new Change(l.productId(), l.color(), l.size(), -l.quantity(), "ajuste", "Compra cancelada — " + purchase.getSupplier())).toList());
        } catch (com.fasterxml.jackson.core.JsonProcessingException ex) {
            throw new IllegalStateException(ex);
        }
        purchases.delete(purchase);
    }

    private Map<String, Object> readDetails(Product product) {
        try {
            String json = product.getDetailsJson();
            return json == null || json.isBlank() ? new LinkedHashMap<>() : mapper.readValue(json, new TypeReference<LinkedHashMap<String, Object>>() {});
        } catch (Exception ex) { return new LinkedHashMap<>(); }
    }

    private String write(Object value) {
        try { return mapper.writeValueAsString(value); }
        catch (Exception ex) { throw new IllegalStateException(ex); }
    }
}
