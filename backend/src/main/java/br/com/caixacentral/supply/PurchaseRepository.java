package br.com.caixacentral.supply;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PurchaseRepository extends JpaRepository<Purchase, UUID> {
    List<Purchase> findTop200ByOrderByDateDesc();
}
