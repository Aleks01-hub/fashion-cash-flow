package br.com.caixacentral.sale;

import jakarta.persistence.LockModeType;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import java.util.List;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface SaleRepository extends JpaRepository<Sale, UUID> {
    Optional<Sale> findTopByOrderByNumberDesc();
    List<Sale> findByDateBetween(Instant from, Instant to);

    // open-in-view is off, so items must be loaded before the controller returns the sale as JSON.
    @Override @EntityGraph(attributePaths = "items") List<Sale> findAll();
    @Override @EntityGraph(attributePaths = "items") Optional<Sale> findById(UUID id);

    /** Serialises edits, cancellations and exchanges of the same sale. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select s from Sale s where s.id = :id")
    Optional<Sale> findByIdForUpdate(@Param("id") UUID id);
}
