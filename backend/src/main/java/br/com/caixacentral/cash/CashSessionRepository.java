package br.com.caixacentral.cash;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CashSessionRepository extends JpaRepository<CashSession, UUID> {
    Optional<CashSession> findFirstByClosedAtIsNull();
    List<CashSession> findTop30ByClosedAtIsNotNullOrderByClosedAtDesc();
}
