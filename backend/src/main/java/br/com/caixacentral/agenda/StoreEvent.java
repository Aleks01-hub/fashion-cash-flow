package br.com.caixacentral.agenda;

import jakarta.persistence.*;
import java.time.LocalDate;
import java.util.UUID;

@Entity
@Table(name = "store_events")
public class StoreEvent {
    @Id @GeneratedValue private UUID id;
    @Column(nullable = false) private LocalDate date;
    @Column(nullable = false) private String title;
    private String type;
    @Column(columnDefinition = "text") private String notes;

    public UUID getId() { return id; }
    public LocalDate getDate() { return date; } public void setDate(LocalDate v) { date = v; }
    public String getTitle() { return title; } public void setTitle(String v) { title = v; }
    public String getType() { return type; } public void setType(String v) { type = v; }
    public String getNotes() { return notes; } public void setNotes(String v) { notes = v; }
}
