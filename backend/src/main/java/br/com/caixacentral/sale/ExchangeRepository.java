package br.com.caixacentral.sale;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ExchangeRepository extends JpaRepository<Exchange, UUID> {
    List<Exchange> findBySaleIdOrderByDateAsc(UUID saleId);
}
