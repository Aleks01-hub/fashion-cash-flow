package br.com.caixacentral.agenda;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface StoreEventRepository extends JpaRepository<StoreEvent, UUID> {
    List<StoreEvent> findAllByOrderByDateAsc();
}
