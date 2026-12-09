package br.com.caixacentral.product;

import br.com.caixacentral.stock.StockService;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/products")
public class ProductController {
    private final ProductRepository repository;
    private final StockService stock;
    public ProductController(ProductRepository repository, StockService stock){this.repository=repository; this.stock=stock;}

    @GetMapping public List<Product> all(){return repository.findAll();}
    @GetMapping("/{id}") public Product one(@PathVariable UUID id){return find(id);}
    @PostMapping @ResponseStatus(HttpStatus.CREATED) public Product create(@Valid @RequestBody Product product){return repository.save(product);}

    /** Updates the catalogue data. Stock of existing variations is never taken from this request. */
    @PutMapping("/{id}") @Transactional public Product update(@PathVariable UUID id,@Valid @RequestBody Product input){
        Product current=repository.findByIdForUpdate(id).orElseThrow(()->new ResponseStatusException(HttpStatus.NOT_FOUND,"Produto não encontrado."));
        current.setName(input.getName()); current.setCategory(input.getCategory()); current.setPrice(input.getPrice());
        current.setMinStock(input.getMinStock()); current.setPhoto(input.getPhoto()); current.setBarcode(input.getBarcode());
        current.setUnit(input.getUnit()); current.setCost(input.getCost()); current.setMargin(input.getMargin()); current.setWholesale(input.getWholesale());
        current.setSupplier(input.getSupplier()); current.setBrand(input.getBrand()); current.setReference(input.getReference()); current.setLocation(input.getLocation());
        current.setInactive(input.isInactive());
        current.setTagsJson(input.getTagsJson()); current.setDetailsJson(input.getDetailsJson());
        current.setVariationsJson(stock.mergeVariations(current,input.getVariationsJson()));
        return repository.save(current);
    }
    @DeleteMapping("/{id}") @ResponseStatus(HttpStatus.NO_CONTENT) public void delete(@PathVariable UUID id){repository.deleteById(id);}
    private Product find(UUID id){return repository.findById(id).orElseThrow(()->new ResponseStatusException(HttpStatus.NOT_FOUND,"Produto não encontrado."));}
}
