package br.com.caixacentral.supply;

import jakarta.persistence.*;
import java.util.UUID;

@Entity
@Table(name = "suppliers")
public class Supplier {
    @Id @GeneratedValue private UUID id;
    @Column(nullable = false) private String name;
    private String phone;
    private String contact;

    public UUID getId() { return id; }
    public String getName() { return name; } public void setName(String v) { name = v; }
    public String getPhone() { return phone; } public void setPhone(String v) { phone = v; }
    public String getContact() { return contact; } public void setContact(String v) { contact = v; }
}
