package br.com.caixacentral.sale;

import br.com.caixacentral.customer.CustomerAvService;
import br.com.caixacentral.customer.CustomerAvService.SaleFinance;
import br.com.caixacentral.product.Product;
import br.com.caixacentral.product.ProductRepository;
import br.com.caixacentral.stock.StockService;
import br.com.caixacentral.stock.StockService.Change;
import java.time.Instant;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

/** Every sale operation runs in one transaction: stock, movements, ficha and the sale itself succeed or fail together. */
@Service
public class SaleService {
    public record ReplacementRequest(UUID productId, String color, String size, int quantity) {}
    public record ExchangeRequest(UUID returnedItemId, int returnedQty, ReplacementRequest replacement, String notes) {}

    private final SaleRepository sales;
    private final ExchangeRepository exchanges;
    private final ProductRepository products;
    private final StockService stock;
    private final CustomerAvService av;

    public SaleService(SaleRepository sales, ExchangeRepository exchanges, ProductRepository products, StockService stock, CustomerAvService av) {
        this.sales = sales;
        this.exchanges = exchanges;
        this.products = products;
        this.stock = stock;
        this.av = av;
    }

    @Transactional
    public Sale create(Sale sale) {
        validateItems(sale);
        roundMoney(sale);
        if (sale.getNumber() <= 0) sale.setNumber(sales.findTopByOrderByNumberDesc().map(s -> s.getNumber() + 1).orElse(1001L));
        sale.setDate(sale.getDate() == null ? Instant.now() : sale.getDate());
        sale.setPaymentStatus(status(sale));
        sale.getItems().forEach(item -> { item.setId(null); item.setSale(sale); });
        stock.apply(lines(sale.getItems(), -1, "venda", "Venda #" + sale.getNumber()));
        Sale saved = sales.save(sale);
        av.applySale(finance(saved), 1);
        return saved;
    }

    @Transactional
    public Sale update(UUID id, Sale input) {
        Sale sale = sales.findByIdForUpdate(id).orElseThrow(this::notFound);
        if (!exchanges.findBySaleIdOrderByDateAsc(id).isEmpty())
            throw new ResponseStatusException(HttpStatus.CONFLICT, "A venda #" + sale.getNumber() + " tem trocas registradas e não pode ser editada. Cancele a venda e lance de novo.");
        validateItems(input);
        roundMoney(input);

        SaleFinance before = finance(sale);
        List<Change> changes = new ArrayList<>(lines(sale.getItems(), 1, "ajuste", "Estorno para edição da venda #" + sale.getNumber()));
        changes.addAll(lines(input.getItems(), -1, "venda", "Nova composição da venda #" + sale.getNumber()));
        stock.apply(changes);

        sale.setCustomerId(input.getCustomerId());
        sale.setCustomerName(input.getCustomerName());
        sale.setSeller(input.getSeller());
        sale.setStore(input.getStore());
        sale.setPaymentMethod(input.getPaymentMethod());
        sale.setSubtotal(input.getSubtotal());
        sale.setDiscount(input.getDiscount());
        sale.setTotal(input.getTotal());
        sale.setAmountPaid(input.getAmountPaid());
        sale.setChange(input.getChange());
        sale.setDueDate(input.getDueDate());
        sale.setEntryMethod(input.getEntryMethod());
        sale.setNotes(input.getNotes());
        sale.setPaymentStatus(status(sale));
        List<SaleItem> items = new ArrayList<>(input.getItems());
        items.forEach(item -> item.setId(null));
        sale.setItems(items);
        Sale saved = sales.save(sale);

        av.applySale(before, -1);
        av.applySale(finance(saved), 1);
        return saved;
    }

    /** The screen adds prices as binary fractions (134,05 + 159,90 = 293,95000000000005): keep whole cents. */
    private static void roundMoney(Sale sale) {
        sale.setSubtotal(cents(sale.getSubtotal()));
        sale.setDiscount(cents(sale.getDiscount()));
        sale.setTotal(cents(sale.getTotal()));
        sale.setAmountPaid(cents(sale.getAmountPaid()));
        sale.setChange(cents(sale.getChange()));
        sale.getItems().forEach(item -> { item.setDiscount(cents(item.getDiscount())); item.setTotal(cents(item.getTotal())); });
    }

    private static double cents(double value) { return Math.round(value * 100.0) / 100.0; }

    /** Money to hand back to the customer, and how much of it the cash drawer still counts as received. */
    public record CancelResult(double refund, double withdraw) {}

    /** Undoes the sale and every exchange made on it, once: stock, movements and ficha. */
    @Transactional
    public CancelResult cancel(UUID id) {
        Sale sale = sales.findByIdForUpdate(id).orElseThrow(this::notFound);
        List<Exchange> made = exchanges.findBySaleIdOrderByDateAsc(id);
        String note = "Cancelamento da venda #" + sale.getNumber();
        List<Change> changes = new ArrayList<>(lines(sale.getItems(), 1, "devolução", note));
        for (Exchange e : made) {
            changes.add(new Change(e.getReturnedProductId(), e.getReturnedColor(), e.getReturnedSize(), -e.getReturnedQuantity(), "ajuste", "Estorno da troca — " + note));
            if (e.getReplacementProductId() != null && e.getReplacementQuantity() != null)
                changes.add(new Change(e.getReplacementProductId(), e.getReplacementColor(), e.getReplacementSize(), e.getReplacementQuantity(), "ajuste", "Estorno da troca — " + note));
        }
        stock.apply(changes);

        boolean onFicha = CustomerAvService.AV_METHOD.equals(sale.getPaymentMethod());
        double excess = av.cancelSale(finance(sale), sale.getNumber());
        double paid = onFicha ? sale.getAmountPaid() : sale.getTotal() + made.stream().mapToDouble(Exchange::getDifference).sum();
        double refund = Math.round(Math.max(0, paid + excess) * 100.0) / 100.0;
        exchanges.deleteAll(made);
        sales.delete(sale);
        return new CancelResult(refund, excess);
    }

    @Transactional
    public Exchange exchange(UUID saleId, ExchangeRequest request) {
        Sale sale = sales.findByIdForUpdate(saleId).orElseThrow(this::notFound);
        SaleItem returned = sale.getItems().stream().filter(i -> i.getId().equals(request.returnedItemId())).findFirst()
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST, "O item devolvido não pertence a esta venda."));
        if (request.returnedQty() < 1) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Informe uma quantidade devolvida válida.");
        int already = exchanges.findBySaleIdOrderByDateAsc(saleId).stream()
            .filter(e -> returned.getId().equals(e.getReturnedItemId())).mapToInt(Exchange::getReturnedQuantity).sum();
        if (request.returnedQty() > returned.getQuantity() - already)
            throw new ResponseStatusException(HttpStatus.CONFLICT, "A quantidade devolvida ultrapassa o saldo disponível da venda (" + (returned.getQuantity() - already) + ").");

        List<Change> changes = new ArrayList<>();
        String note = "Troca da venda #" + sale.getNumber();
        changes.add(new Change(returned.getProductId(), returned.getColor(), returned.getSize(), request.returnedQty(), "troca", note));

        Exchange exchange = new Exchange();
        ReplacementRequest rep = request.replacement();
        double replacementValue = 0;
        if (rep != null) {
            if (rep.quantity() < 1) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Informe uma quantidade válida para o produto da troca.");
            Product product = products.findById(rep.productId()).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Produto da troca não encontrado."));
            changes.add(new Change(product.getId(), rep.color(), rep.size(), -rep.quantity(), "troca", note));
            exchange.setReplacementProductId(product.getId());
            exchange.setReplacementProductName(product.getName());
            exchange.setReplacementColor(rep.color());
            exchange.setReplacementSize(rep.size());
            exchange.setReplacementQuantity(rep.quantity());
            exchange.setReplacementUnitPrice(product.getPrice());
            replacementValue = product.getPrice() * rep.quantity();
        }
        stock.apply(changes);

        double difference = Math.round((replacementValue - returned.getUnitPrice() * request.returnedQty()) * 100.0) / 100.0;
        exchange.setDate(Instant.now());
        exchange.setSaleId(sale.getId());
        exchange.setSaleNumber(sale.getNumber());
        exchange.setCustomerId(sale.getCustomerId());
        exchange.setCustomerName(sale.getCustomerName());
        exchange.setReturnedItemId(returned.getId());
        exchange.setReturnedProductId(returned.getProductId());
        exchange.setReturnedProductName(returned.getProductName());
        exchange.setReturnedColor(returned.getColor());
        exchange.setReturnedSize(returned.getSize());
        exchange.setReturnedQuantity(request.returnedQty());
        exchange.setReturnedUnitPrice(returned.getUnitPrice());
        exchange.setDifference(difference);
        exchange.setNotes(request.notes() == null ? "" : request.notes());
        Exchange saved = exchanges.save(exchange);
        if (CustomerAvService.AV_METHOD.equals(sale.getPaymentMethod())) av.adjustBalance(sale.getCustomerId(), sale.getId(), sale.getNumber(), difference);
        return saved;
    }

    private void validateItems(Sale sale) {
        if (CustomerAvService.AV_METHOD.equals(sale.getPaymentMethod()) && sale.getCustomerId() == null)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Venda na ficha precisa de um cliente.");
        if (sale.getItems() == null || sale.getItems().isEmpty())
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A venda precisa ter pelo menos um item.");
        for (SaleItem item : sale.getItems())
            if (item.getProductId() == null || item.getQuantity() <= 0 || item.getUnitPrice() < 0)
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Item de venda inválido.");
    }

    /** One change per product/colour/size, so repeated lines are validated together. */
    private List<Change> lines(List<SaleItem> items, int sign, String type, String note) {
        Map<String, Change> grouped = new LinkedHashMap<>();
        for (SaleItem item : items) {
            String key = item.getProductId() + "|" + item.getColor() + "|" + item.getSize();
            grouped.merge(key, new Change(item.getProductId(), item.getColor(), item.getSize(), sign * item.getQuantity(), type, note),
                (a, b) -> new Change(a.productId(), a.color(), a.size(), a.delta() + b.delta(), type, note));
        }
        return new ArrayList<>(grouped.values());
    }

    private static String status(Sale sale) {
        return CustomerAvService.AV_METHOD.equals(sale.getPaymentMethod()) && sale.getAmountPaid() < sale.getTotal() ? "pendente" : "pago";
    }

    private SaleFinance finance(Sale s) {
        String text = s.getItems().stream().map(i -> i.getProductName() + " " + i.getColor() + " " + i.getSize() + " x" + i.getQuantity()).reduce((a, b) -> a + ", " + b).orElse("");
        return new SaleFinance(s.getId(), s.getCustomerId(), s.getPaymentMethod(), s.getTotal(), s.getAmountPaid(), s.getDueDate(), s.getDate(), text, s.getEntryMethod());
    }

    private ResponseStatusException notFound() { return new ResponseStatusException(HttpStatus.NOT_FOUND, "Venda não encontrada."); }
}
