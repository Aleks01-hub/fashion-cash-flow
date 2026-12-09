package br.com.caixacentral.customer;

import br.com.caixacentral.settings.SettingsService;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Instant;
import java.time.LocalDate;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

/**
 * Owns the customer ficha (AV): totals, balance, payments, purchases and instalment plan.
 * The frontend never computes these any more; it asks this service through the API.
 */
@Service
public class CustomerAvService {
    public static final String AV_METHOD = "Ficha (AV)";

    /** What the ficha needs to know about a sale, captured before the sale entity is changed. */
    public record SaleFinance(UUID saleId, UUID customerId, String paymentMethod, double total, double amountPaid,
                              LocalDate dueDate, Instant date, String itemsText, String entryMethod) {}

    private final CustomerRepository customers;
    private final ObjectMapper mapper;
    private final SettingsService settings;

    public CustomerAvService(CustomerRepository customers, ObjectMapper mapper, SettingsService settings) {
        this.customers = customers;
        this.mapper = mapper;
        this.settings = settings;
    }

    /**
     * Removes a cancelled sale from the ficha. Returns the money the customer had already paid in instalments
     * that no other debt absorbs: the store owes it back, and the statement records that.
     */
    @Transactional
    public double cancelSale(SaleFinance sale, long saleNumber) {
        if (sale.customerId() == null) return 0;
        Customer customer = customers.findByIdForUpdate(sale.customerId()).orElse(null);
        if (customer == null) return 0;
        if (!AV_METHOD.equals(sale.paymentMethod()) || !hasAv(customer)) {
            applySale(sale, -1);
            return 0;
        }
        String saleId = sale.saleId().toString();
        List<Map<String, Object>> purchases = list(customer.getPurchasesJson());
        List<Map<String, Object>> payments = list(customer.getPaymentsJson());
        List<Map<String, Object>> bought = purchases.stream()
            .filter(p -> saleId.equals(String.valueOf(p.get("id"))) || saleId.equals(String.valueOf(p.get("saleId")))).toList();
        List<Map<String, Object>> paid = payments.stream().filter(p -> saleId.equals(String.valueOf(p.get("saleId")))).toList();
        // What this sale still contributes to the balance, exchanges included, exactly as the statement shows it.
        double owed = bought.isEmpty() ? Math.max(0, sale.total() - sale.amountPaid())
            : bought.stream().mapToDouble(p -> amount(p.get("price"))).sum() - paid.stream().mapToDouble(p -> amount(p.get("amount"))).sum();
        double balance = customer.getAvBalance();
        double excess = r2(Math.max(0, owed - balance));
        customer.setAvTotal(r2(Math.max(0, customer.getAvTotal() - sale.total())));
        customer.setAvBalance(r2(Math.max(0, balance - owed)));

        purchases.removeAll(bought);
        payments.removeAll(paid);
        if (excess > 0) {
            Map<String, Object> entry = new LinkedHashMap<>();
            entry.put("id", UUID.randomUUID().toString());
            entry.put("date", Instant.now().toString());
            entry.put("items", "Devolvido ao cliente — venda #" + saleNumber + " cancelada");
            entry.put("price", excess);
            entry.put("method", "Estorno");
            purchases.add(0, entry);
        }
        customer.setPurchasesJson(write(purchases));
        customer.setPaymentsJson(write(payments));
        customers.save(customer);
        return excess;
    }

    @Transactional
    public void applySale(SaleFinance sale, int sign) {
        if (sale.customerId() == null) return;
        Optional<Customer> found = customers.findByIdForUpdate(sale.customerId());
        if (found.isEmpty()) {
            if (sign > 0) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Cliente da venda não encontrado.");
            return;
        }
        Customer customer = found.get();
        boolean isAv = AV_METHOD.equals(sale.paymentMethod());
        String saleId = sale.saleId().toString();
        List<Map<String, Object>> purchases = list(customer.getPurchasesJson());
        List<Map<String, Object>> payments = list(customer.getPaymentsJson());
        purchases.removeIf(p -> saleId.equals(String.valueOf(p.get("id"))) || saleId.equals(String.valueOf(p.get("saleId"))));
        payments.removeIf(p -> saleId.equals(String.valueOf(p.get("saleId"))));

        if (sign < 0) {
            if (isAv && hasAv(customer)) {
                customer.setAvTotal(r2(Math.max(0, customer.getAvTotal() - sale.total())));
                customer.setAvBalance(r2(Math.max(0, customer.getAvBalance() - Math.max(0, sale.total() - sale.amountPaid()))));
            }
        } else {
            Map<String, Object> purchase = new LinkedHashMap<>();
            purchase.put("id", saleId);
            purchase.put("date", sale.date().toString());
            purchase.put("items", sale.itemsText());
            purchase.put("price", sale.total());
            purchase.put("method", sale.paymentMethod());
            purchases.add(0, purchase);
            if (isAv) {
                double outstanding = Math.max(0, sale.total() - sale.amountPaid());
                LocalDate due = sale.dueDate() != null ? sale.dueDate()
                    : customer.getAvDueDate() != null ? customer.getAvDueDate() : LocalDate.now().plusDays(settings.get().defaultDueDays());
                customer.setAvTotal(r2(customer.getAvTotal() + sale.total()));
                customer.setAvBalance(r2(customer.getAvBalance() + outstanding));
                customer.setAvDueDate(due);
                if (sale.amountPaid() > 0) {
                    Map<String, Object> payment = new LinkedHashMap<>();
                    payment.put("id", UUID.randomUUID().toString());
                    payment.put("saleId", saleId);
                    payment.put("date", sale.date().toString());
                    payment.put("amount", sale.amountPaid());
                    payment.put("method", sale.entryMethod() == null || sale.entryMethod().isBlank() ? sale.paymentMethod() : sale.entryMethod());
                    payment.put("balanceAfter", customer.getAvBalance());
                    payments.add(0, payment);
                }
            }
        }
        customer.setPurchasesJson(write(purchases));
        customer.setPaymentsJson(write(payments));
        customers.save(customer);
    }

    /**
     * Exchange price difference: positive increases what the customer owes, negative reduces it.
     * Also writes a ficha entry, so the statement the customer reads adds up to the balance.
     */
    @Transactional
    public void adjustBalance(UUID customerId, UUID saleId, long saleNumber, double difference) {
        if (customerId == null || difference == 0) return;
        customers.findByIdForUpdate(customerId).ifPresent(customer -> {
            if (!hasAv(customer)) return;
            double balance = r2(Math.max(0, customer.getAvBalance() + difference));
            double applied = r2(balance - customer.getAvBalance());
            customer.setAvBalance(balance);

            Map<String, Object> entry = new LinkedHashMap<>();
            entry.put("id", UUID.randomUUID().toString());
            entry.put("saleId", saleId.toString());
            entry.put("date", Instant.now().toString());
            if (applied > 0) {
                entry.put("items", "Diferença de troca — venda #" + saleNumber);
                entry.put("price", applied);
                entry.put("method", AV_METHOD);
                List<Map<String, Object>> purchases = list(customer.getPurchasesJson());
                purchases.add(0, entry);
                customer.setPurchasesJson(write(purchases));
            } else if (applied < 0) {
                entry.put("amount", -applied);
                entry.put("method", "Troca/devolução — venda #" + saleNumber);
                entry.put("balanceAfter", balance);
                List<Map<String, Object>> payments = list(customer.getPaymentsJson());
                payments.add(0, entry);
                customer.setPaymentsJson(write(payments));
            }
            customers.save(customer);
        });
    }

    @Transactional
    public Customer addPayment(UUID customerId, double amount, String method) {
        Customer customer = lock(customerId);
        if (!hasAv(customer)) throw new ResponseStatusException(HttpStatus.CONFLICT, "O cliente não possui ficha (AV).");
        if (!(amount > 0)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Informe um valor de abatimento maior que zero.");
        if (amount > customer.getAvBalance() + 0.005)
            throw new ResponseStatusException(HttpStatus.CONFLICT, "O valor ultrapassa o saldo da ficha (R$ " + String.format(Locale.ROOT, "%.2f", customer.getAvBalance()) + ").");
        double balance = r2(Math.max(0, customer.getAvBalance() - amount));
        customer.setAvBalance(balance);

        Map<String, Object> planWrapper = planWrapper(customer);
        @SuppressWarnings("unchecked") Map<String, Object> plan = (Map<String, Object>) planWrapper.get("plan");
        if (plan != null && number(plan.get("installments")) > 1) {
            int remaining = plan.get("remainingInstallments") == null ? number(plan.get("installments")) : number(plan.get("remainingInstallments"));
            plan.put("remainingInstallments", balance > 0 ? Math.max(1, remaining) : 0);
            customer.setAvPlanJson(write(planWrapper));
        }

        List<Map<String, Object>> payments = list(customer.getPaymentsJson());
        Map<String, Object> payment = new LinkedHashMap<>();
        payment.put("id", UUID.randomUUID().toString());
        payment.put("date", Instant.now().toString());
        payment.put("amount", amount);
        payment.put("method", method == null || method.isBlank() ? "Dinheiro" : method);
        payment.put("balanceAfter", balance);
        payments.add(0, payment);
        customer.setPaymentsJson(write(payments));
        return customers.save(customer);
    }

    @Transactional
    public Customer addPurchase(UUID customerId, String items, double price) {
        Customer customer = lock(customerId);
        if (!(price > 0)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Informe um valor de compra maior que zero.");
        customer.setAvTotal(r2(customer.getAvTotal() + price));
        customer.setAvBalance(r2(customer.getAvBalance() + price));
        if (customer.getAvDueDate() == null) customer.setAvDueDate(LocalDate.now().plusDays(settings.get().defaultDueDays()));
        List<Map<String, Object>> purchases = list(customer.getPurchasesJson());
        Map<String, Object> purchase = new LinkedHashMap<>();
        purchase.put("id", UUID.randomUUID().toString());
        purchase.put("date", Instant.now().toString());
        purchase.put("items", items == null ? "" : items);
        purchase.put("price", price);
        purchase.put("method", AV_METHOD);
        purchases.add(0, purchase);
        customer.setPurchasesJson(write(purchases));
        return customers.save(customer);
    }

    @Transactional
    public Customer setPlan(UUID customerId, int installments) {
        Customer customer = lock(customerId);
        if (!hasAv(customer)) throw new ResponseStatusException(HttpStatus.CONFLICT, "O cliente não possui ficha (AV).");
        if (installments < 1) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Informe pelo menos 1 parcela.");
        Map<String, Object> plan = new LinkedHashMap<>();
        plan.put("installments", installments);
        plan.put("mode", installments == 1 ? "aberto" : "parcelado");
        plan.put("startedAt", Instant.now().toString());
        customer.setAvPlanJson(write(Map.of("plan", plan)));
        return customers.save(customer);
    }

    private Customer lock(UUID id) {
        return customers.findByIdForUpdate(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Cliente não encontrado."));
    }
    /** Same rule the frontend mapper uses to decide whether a customer has a ficha. */
    static boolean hasAv(Customer c) { return c.getAvTotal() != 0 || c.getAvBalance() != 0 || c.getAvDueDate() != null; }
    private static double r2(double v) { return Math.round(v * 100.0) / 100.0; }
    private static double amount(Object v) { return v instanceof Number n ? n.doubleValue() : 0; }
    private static int number(Object v) { return v instanceof Number n ? n.intValue() : 0; }

    private Map<String, Object> planWrapper(Customer customer) {
        try {
            String json = customer.getAvPlanJson();
            Map<String, Object> map = json == null || json.isBlank() ? new LinkedHashMap<>() : mapper.readValue(json, new TypeReference<Map<String, Object>>() {});
            return new LinkedHashMap<>(map);
        } catch (Exception ex) { return new LinkedHashMap<>(); }
    }
    private List<Map<String, Object>> list(String json) {
        try { return new ArrayList<>(mapper.readValue(json == null || json.isBlank() ? "[]" : json, new TypeReference<List<Map<String, Object>>>() {})); }
        catch (Exception ex) { throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Não foi possível ler o histórico da ficha."); }
    }
    private String write(Object value) {
        try { return mapper.writeValueAsString(value); }
        catch (Exception ex) { throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Não foi possível salvar a ficha."); }
    }
}
