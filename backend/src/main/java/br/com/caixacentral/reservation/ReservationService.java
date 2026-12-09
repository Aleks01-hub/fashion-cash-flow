package br.com.caixacentral.reservation;

import br.com.caixacentral.product.Product;
import br.com.caixacentral.product.ProductRepository;
import br.com.caixacentral.sale.Sale;
import br.com.caixacentral.sale.SaleItem;
import br.com.caixacentral.sale.SaleService;
import br.com.caixacentral.stock.StockService;
import br.com.caixacentral.stock.StockService.Change;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Instant;
import java.time.LocalDate;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class ReservationService {
    public record Item(UUID productId, String productName, String color, String size, int quantity, double unitPrice) {
        String key() { return productId + "|" + color + "|" + size; }
    }
    /** A piece as the screen asks for it; the name and price always come from the catalogue. */
    public record Wanted(UUID productId, String color, String size, int quantity) {}
    public record Request(String kind, UUID customerId, String customerName, LocalDate until, String notes, List<Wanted> items) {}
    /** Without items, everything that was reserved is sold. */
    public record SellRequest(String paymentMethod, Double amountPaid, LocalDate dueDate, String entryMethod, String store, List<Wanted> items) {}

    private final ReservationRepository reservations;
    private final ProductRepository products;
    private final StockService stock;
    private final SaleService sales;
    private final ObjectMapper mapper;

    public ReservationService(ReservationRepository reservations, ProductRepository products, StockService stock,
                              SaleService sales, ObjectMapper mapper) {
        this.reservations = reservations;
        this.products = products;
        this.stock = stock;
        this.sales = sales;
        this.mapper = mapper;
    }

    @Transactional
    public Reservation create(Request request) {
        String name = request.customerName() == null ? "" : request.customerName().trim();
        if (name.isEmpty() || request.items() == null || request.items().isEmpty()
            || request.items().stream().anyMatch(i -> i.productId() == null || i.quantity() < 1))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Informe o cliente e pelo menos uma peça.");
        if (request.until() == null) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Informe até quando vale.");
        String kind = "bag".equals(request.kind()) ? "bag" : "reserva";

        String note = (kind.equals("bag") ? "Condicional de " : "Reserva de ") + name;
        stock.apply(request.items().stream().map(w -> new Change(w.productId(), w.color(), w.size(), -w.quantity(), "reserva", note)).toList());

        List<Item> items = new ArrayList<>();
        double total = 0;
        for (Wanted item : request.items()) {
            Product product = products.findById(item.productId()).orElseThrow();
            items.add(new Item(product.getId(), product.getName(), item.color(), item.size(), item.quantity(), product.getPrice()));
            total += product.getPrice() * item.quantity();
        }
        Reservation reservation = new Reservation();
        reservation.setCreatedAt(Instant.now());
        reservation.setKind(kind);
        reservation.setCustomerId(request.customerId());
        reservation.setCustomerName(name);
        reservation.setItemsJson(write(items));
        reservation.setValue(Math.round(total * 100.0) / 100.0);
        reservation.setUntil(request.until());
        reservation.setNotes(request.notes() == null ? "" : request.notes());
        return reservations.save(reservation);
    }

    /** The pieces came back, or the customer gave up. */
    @Transactional
    public Reservation giveBack(UUID id) {
        Reservation reservation = open(id);
        stock.apply(changes(read(reservation), 1, "Devolução da reserva de " + reservation.getCustomerName()));
        reservation.setStatus("devolvida");
        return reservations.save(reservation);
    }

    /** Sells what the customer kept; anything else goes back to the stock in the same transaction. */
    @Transactional
    public Reservation sell(UUID id, SellRequest request, String seller) {
        Reservation reservation = open(id);
        List<Item> reserved = read(reservation);
        Map<String, Item> available = new LinkedHashMap<>();
        for (Item item : reserved) available.merge(item.key(), item, (a, b) -> new Item(a.productId(), a.productName(), a.color(), a.size(), a.quantity() + b.quantity(), a.unitPrice()));

        List<Item> kept = new ArrayList<>();
        if (request.items() == null) kept.addAll(available.values());
        else for (Wanted wanted : request.items()) {
            Item item = available.get(wanted.productId() + "|" + wanted.color() + "|" + wanted.size());
            if (item == null || wanted.quantity() < 0 || wanted.quantity() > item.quantity())
                throw new ResponseStatusException(HttpStatus.CONFLICT, "A venda tem uma peça que não está nesta reserva.");
            if (wanted.quantity() > 0) kept.add(new Item(item.productId(), item.productName(), item.color(), item.size(), wanted.quantity(), item.unitPrice()));
        }
        if (kept.isEmpty()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Escolha as peças vendidas ou registre a devolução.");

        stock.apply(changes(reserved, 1, "Baixa da reserva de " + reservation.getCustomerName()));

        Sale sale = new Sale();
        double total = Math.round(kept.stream().mapToDouble(i -> i.unitPrice() * i.quantity()).sum() * 100.0) / 100.0;
        String method = request.paymentMethod() == null || request.paymentMethod().isBlank() ? "Pix" : request.paymentMethod();
        boolean onFicha = "Ficha (AV)".equals(method);
        double paid = onFicha ? Math.min(total, Math.max(0, request.amountPaid() == null ? 0 : request.amountPaid())) : total;
        sale.setCustomerId(reservation.getCustomerId());
        sale.setCustomerName(reservation.getCustomerName());
        sale.setSeller(seller);
        sale.setStore(request.store());
        sale.setPaymentMethod(method);
        sale.setEntryMethod(request.entryMethod());
        sale.setSubtotal(total);
        sale.setTotal(total);
        sale.setAmountPaid(paid);
        sale.setDueDate(onFicha ? request.dueDate() : null);
        sale.setNotes(reservation.getKind().equals("bag") ? "Venda de condicional" : "Venda de reserva");
        sale.setItems(kept.stream().map(i -> {
            SaleItem item = new SaleItem();
            item.setProductId(i.productId());
            item.setProductName(i.productName());
            item.setColor(i.color());
            item.setSize(i.size());
            item.setQuantity(i.quantity());
            item.setUnitPrice(i.unitPrice());
            item.setTotal(i.unitPrice() * i.quantity());
            return item;
        }).toList());

        reservation.setSaleId(sales.create(sale).getId());
        reservation.setStatus("vendida");
        return reservations.save(reservation);
    }

    private Reservation open(UUID id) {
        Reservation reservation = reservations.findByIdForUpdate(id)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Reserva não encontrada."));
        if (!"aberta".equals(reservation.getStatus()))
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Esta reserva já foi encerrada.");
        return reservation;
    }

    private List<Change> changes(List<Item> items, int sign, String note) {
        return items.stream().map(i -> new Change(i.productId(), i.color(), i.size(), sign * i.quantity(), "reserva", note)).toList();
    }

    private List<Item> read(Reservation reservation) {
        try { return mapper.readValue(reservation.getItemsJson(), new TypeReference<List<Item>>() {}); }
        catch (Exception ex) { throw new IllegalStateException(ex); }
    }

    private String write(List<Item> items) {
        try { return mapper.writeValueAsString(items); }
        catch (Exception ex) { throw new IllegalStateException(ex); }
    }
}
