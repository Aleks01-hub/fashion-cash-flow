package br.com.caixacentral.settings;

import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/settings")
public class SettingsController {
    private final SettingsService service;
    public SettingsController(SettingsService service) { this.service = service; }

    @GetMapping public SettingsService.SettingsData get() { return service.get(); }
    @PutMapping public SettingsService.SettingsData save(@RequestBody SettingsService.SettingsData data) { return service.save(data); }
}
