package br.com.caixacentral.settings;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
public class SettingsService {
    public record SettingsData(String businessName, Integer defaultDueDays, List<String> stores, Map<String, Object> whatsapp) {}

    private static final SettingsData DEFAULTS = new SettingsData("Caixa Central", 30, List.of("Loja Principal"), Map.of());

    private final StoreSettingsRepository repository;
    private final ObjectMapper mapper;

    public SettingsService(StoreSettingsRepository repository, ObjectMapper mapper) {
        this.repository = repository;
        this.mapper = mapper;
    }

    public SettingsData get() {
        return repository.findById(1).map(row -> {
            try { return mapper.readValue(row.getDataJson(), SettingsData.class); }
            catch (Exception ex) { return DEFAULTS; }
        }).orElse(DEFAULTS);
    }

    public SettingsData save(SettingsData input) {
        String name = input.businessName() == null ? "" : input.businessName().trim();
        List<String> stores = input.stores() == null ? List.of()
            : input.stores().stream().map(s -> s == null ? "" : s.trim()).filter(s -> !s.isEmpty()).distinct().toList();
        if (name.isEmpty() || stores.isEmpty())
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Informe o nome da loja e pelo menos uma unidade.");
        if (input.defaultDueDays() == null || input.defaultDueDays() < 1 || input.defaultDueDays() > 365)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "O prazo da ficha precisa ficar entre 1 e 365 dias.");
        SettingsData data = new SettingsData(name, input.defaultDueDays(), stores, input.whatsapp() == null ? Map.of() : input.whatsapp());
        try { repository.save(new StoreSettings(mapper.writeValueAsString(data))); }
        catch (com.fasterxml.jackson.core.JsonProcessingException ex) { throw new IllegalStateException(ex); }
        return data;
    }
}
