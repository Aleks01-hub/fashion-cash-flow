package br.com.caixacentral.cash;

import br.com.caixacentral.customer.Customer;
import br.com.caixacentral.customer.CustomerRepository;
import br.com.caixacentral.sale.Sale;
import br.com.caixacentral.sale.SaleRepository;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Instant;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

/**
 * Only physical money counts for the drawer: cash sales (without the change), cash received on fichas
 * (down payments and instalments), plus suprimentos and minus sangrias. Pix and cards are listed apart.
 */
@Service
public class CashService {
    private static final String CASH = "Dinheiro";

    public record CashView(UUID id, Instant openedAt, String openedBy, double opening, Instant closedAt, String closedBy,
                           Double counted, Double difference, double cashSales, double fichaReceipts, double additions,
                           double withdrawals, double expected, Map<String, Double> byMethod, List<CashMovement> movements) {}

    private final CashSessionRepository sessions;
    private final CashMovementRepository movements;
    private final SaleRepository sales;
    private final CustomerRepository customers;
    private final ObjectMapper mapper;

    public CashService(CashSessionRepository sessions, CashMovementRepository movements, SaleRepository sales,
                       CustomerRepository customers, ObjectMapper mapper) {
        this.sessions = sessions;
        this.movements = movements;
        this.sales = sales;
        this.customers = customers;
        this.mapper = mapper;
    }

    @Transactional(readOnly = true)
    public Optional<CashView> current() { return sessions.findFirstByClosedAtIsNull().map(this::view); }

    @Transactional(readOnly = true)
    public List<CashView> history() { return sessions.findTop30ByClosedAtIsNotNullOrderByClosedAtDesc().stream().map(this::view).toList(); }

    @Transactional
    public CashView open(double opening, String userName) {
        if (sessions.findFirstByClosedAtIsNull().isPresent()) throw new ResponseStatusException(HttpStatus.CONFLICT, "O caixa já está aberto.");
        if (!(opening >= 0)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Informe um troco inicial válido.");
        CashSession session = new CashSession();
        session.setOpenedAt(Instant.now());
        session.setOpenedBy(userName);
        session.setOpening(opening);
        return view(sessions.save(session));
    }

    @Transactional
    public CashView move(String type, double amount, String note, String userName) {
        CashSession session = openSession();
        if (!"sangria".equals(type) && !"suprimento".equals(type))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Tipo de movimentação inválido.");
        if (!(amount > 0)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Informe um valor maior que zero.");
        movements.save(new CashMovement(session.getId(), type, amount, note == null ? "" : note, userName));
        return view(session);
    }

    @Transactional
    public CashView close(double counted, String userName) {
        CashSession session = openSession();
        if (!(counted >= 0)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Informe o valor contado.");
        Instant now = Instant.now();
        session.setExpectedAtClose(view(session).expected());
        session.setClosedAt(now);
        session.setClosedBy(userName);
        session.setCounted(counted);
        return view(sessions.save(session));
    }

    private CashSession openSession() {
        return sessions.findFirstByClosedAtIsNull().orElseThrow(() -> new ResponseStatusException(HttpStatus.CONFLICT, "O caixa está fechado."));
    }

    private CashView view(CashSession session) {
        Instant from = session.getOpenedAt();
        Instant to = session.getClosedAt() == null ? Instant.now().plusSeconds(1) : session.getClosedAt();

        double cashSales = 0;
        Map<String, Double> byMethod = new TreeMap<>();
        for (Sale sale : sales.findByDateBetween(from, to)) {
            double received = Math.max(0, sale.getAmountPaid() - sale.getChange());
            byMethod.merge(String.valueOf(sale.getPaymentMethod()), received, Double::sum);
            if (CASH.equals(sale.getPaymentMethod())) cashSales += received;
        }

        double fichaReceipts = 0;
        for (Customer customer : customers.findAll()) {
            try {
                for (JsonNode payment : mapper.readTree(customer.getPaymentsJson())) {
                    if (!CASH.equals(payment.path("method").asText())) continue;
                    Instant date = Instant.parse(payment.path("date").asText());
                    if (!date.isBefore(from) && !date.isAfter(to)) fichaReceipts += payment.path("amount").asDouble();
                }
            } catch (Exception ignored) { /* a damaged history line must not stop the drawer */ }
        }

        List<CashMovement> made = movements.findBySessionIdOrderByDateAsc(session.getId());
        double additions = made.stream().filter(m -> "suprimento".equals(m.getType())).mapToDouble(CashMovement::getAmount).sum();
        double withdrawals = made.stream().filter(m -> "sangria".equals(m.getType())).mapToDouble(CashMovement::getAmount).sum();
        double expected = session.getExpectedAtClose() != null ? session.getExpectedAtClose()
            : r2(session.getOpening() + cashSales + fichaReceipts + additions - withdrawals);
        Double difference = session.getCounted() == null ? null : r2(session.getCounted() - expected);
        return new CashView(session.getId(), from, session.getOpenedBy(), session.getOpening(), session.getClosedAt(),
            session.getClosedBy(), session.getCounted(), difference, r2(cashSales), r2(fichaReceipts), r2(additions),
            r2(withdrawals), expected, byMethod, made);
    }

    private static double r2(double v) { return Math.round(v * 100.0) / 100.0; }
}
