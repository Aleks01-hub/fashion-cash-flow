package br.com.caixacentral.settings;

import jakarta.persistence.*;

/** One row with the settings every device shares. */
@Entity
@Table(name = "store_settings")
public class StoreSettings {
    @Id private int id = 1;
    @Column(columnDefinition = "text", nullable = false) private String dataJson;

    protected StoreSettings() {}
    StoreSettings(String dataJson) { this.dataJson = dataJson; }

    String getDataJson() { return dataJson; }
}
