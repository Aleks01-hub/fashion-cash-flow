package br.com.caixacentral.stock;

import br.com.caixacentral.product.Product;
import br.com.caixacentral.product.ProductRepository;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Instant;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

/**
 * The only place that changes variation quantities. Every change locks the product row,
 * refuses to leave a variation negative and writes its stock movement in the caller's transaction.
 */
@Service
public class StockService {
    public record Change(UUID productId, String color, String size, int delta, String type, String note) {}

    private final ProductRepository products;
    private final StockMovementRepository movements;
    private final ObjectMapper mapper;

    public StockService(ProductRepository products, StockMovementRepository movements, ObjectMapper mapper) {
        this.products = products;
        this.movements = movements;
        this.mapper = mapper;
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void apply(List<Change> changes) {
        // Lock products in a stable order so two transactions cannot deadlock each other.
        Map<UUID, List<Change>> byProduct = new TreeMap<>();
        for (Change change : changes) {
            if (change.productId() == null || change.delta() == 0) continue;
            byProduct.computeIfAbsent(change.productId(), k -> new ArrayList<>()).add(change);
        }
        for (Map.Entry<UUID, List<Change>> entry : byProduct.entrySet()) {
            Product product = products.findByIdForUpdate(entry.getKey()).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "Produto não encontrado."));
            List<Map<String, Object>> variations = read(product.getVariationsJson());
            Map<String, Integer> net = new LinkedHashMap<>();
            Map<String, Integer> before = new HashMap<>();
            for (Change change : entry.getValue()) {
                Map<String, Object> variation = find(variations, change.color(), change.size());
                if (variation == null)
                    throw new ResponseStatusException(HttpStatus.CONFLICT, "Variação não encontrada: " + product.getName() + " / " + change.color() + " / " + change.size());
                String key = key(change.color(), change.size());
                before.putIfAbsent(key, number(variation.get("qty")));
                net.merge(key, change.delta(), Integer::sum);
            }
            for (Map.Entry<String, Integer> e : net.entrySet()) {
                int available = before.get(e.getKey());
                if (e.getValue() < 0 && product.isInactive())
                    throw new ResponseStatusException(HttpStatus.CONFLICT, "O produto " + product.getName() + " está inativo.");
                if (available + e.getValue() < 0) {
                    String[] parts = e.getKey().split("\\|", -1);
                    throw new ResponseStatusException(HttpStatus.CONFLICT, "Estoque insuficiente para " + product.getName() + " (" + parts[0] + " / " + parts[1] + "). Disponível: " + available);
                }
                find(variations, e.getKey().split("\\|", -1)[0], e.getKey().split("\\|", -1)[1]).put("qty", available + e.getValue());
            }
            product.setVariationsJson(write(variations));
            products.save(product);
            for (Change change : entry.getValue()) movements.save(movement(product, change.color(), change.size(), change.delta(), change.type(), change.note()));
        }
    }

    /**
     * Product edits must not overwrite stock with a stale copy from another device. Existing variations keep the
     * server quantity; quantities are changed only by sales, exchanges and stock adjustments. New variations bring
     * their initial quantity and removed variations are written off, both leaving a movement.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public String mergeVariations(Product product, String incomingJson) {
        List<Map<String, Object>> current = read(product.getVariationsJson());
        List<Map<String, Object>> incoming = read(incomingJson);
        List<Map<String, Object>> merged = new ArrayList<>();
        Set<String> kept = new HashSet<>();
        for (Map<String, Object> variation : incoming) {
            String color = safe(variation.get("color")), size = safe(variation.get("size"));
            Map<String, Object> existing = find(current, color, size);
            kept.add(key(color, size));
            Map<String, Object> next = new LinkedHashMap<>(variation);
            if (existing != null) next.put("qty", number(existing.get("qty")));
            else {
                int initial = Math.max(0, number(variation.get("qty")));
                next.put("qty", initial);
                if (initial > 0) movements.save(movement(product, color, size, initial, "entrada", "Estoque inicial da variação"));
            }
            merged.add(next);
        }
        for (Map<String, Object> variation : current) {
            int qty = number(variation.get("qty"));
            if (!kept.contains(key(safe(variation.get("color")), safe(variation.get("size")))) && qty != 0)
                movements.save(movement(product, safe(variation.get("color")), safe(variation.get("size")), -qty, "ajuste", "Variação removida do produto"));
        }
        return write(merged);
    }

    private StockMovement movement(Product product, String color, String size, int delta, String type, String note) {
        StockMovement movement = new StockMovement();
        movement.setDate(Instant.now());
        movement.setType(type);
        movement.setProductId(product.getId());
        movement.setProductName(product.getName());
        movement.setColor(color);
        movement.setSize(size);
        movement.setQuantity(delta);
        movement.setNote(note);
        return movement;
    }

    private static Map<String, Object> find(List<Map<String, Object>> variations, String color, String size) {
        return variations.stream().filter(v -> Objects.equals(safe(v.get("color")), safe(color)) && Objects.equals(safe(v.get("size")), safe(size))).findFirst().orElse(null);
    }
    private static String key(String color, String size) { return safe(color) + "|" + safe(size); }
    private List<Map<String, Object>> read(String json) {
        try { return mapper.readValue(json == null || json.isBlank() ? "[]" : json, new TypeReference<List<Map<String, Object>>>() {}); }
        catch (Exception ex) { throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Não foi possível ler as variações de estoque."); }
    }
    private String write(List<Map<String, Object>> variations) {
        try { return mapper.writeValueAsString(variations); }
        catch (Exception ex) { throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Não foi possível atualizar o estoque."); }
    }
    static String safe(Object value) { return value == null ? "" : String.valueOf(value); }
    static int number(Object value) {
        if (value instanceof Number n) return n.intValue();
        try { return Integer.parseInt(String.valueOf(value)); } catch (Exception ex) { return 0; }
    }
}
