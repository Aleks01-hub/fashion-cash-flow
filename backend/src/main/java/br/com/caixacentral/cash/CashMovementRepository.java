package br.com.caixacentral.cash;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CashMovementRepository extends JpaRepository<CashMovement, UUID> {
    List<CashMovement> findBySessionIdOrderByDateAsc(UUID sessionId);
}
