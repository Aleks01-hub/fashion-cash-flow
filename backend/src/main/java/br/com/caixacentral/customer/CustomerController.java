package br.com.caixacentral.customer;

import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/customers")
public class CustomerController {
    private final CustomerRepository repository;
    private final CustomerAvService av;
    public CustomerController(CustomerRepository repository, CustomerAvService av){this.repository=repository; this.av=av;}

    public record PaymentRequest(double amount, String method) {}
    public record PurchaseRequest(String items, double price) {}
    public record PlanRequest(int installments) {}

    @GetMapping public List<Customer> all(){return repository.findAll();}
    @GetMapping("/{id}") public Customer one(@PathVariable UUID id){return repository.findById(id).orElseThrow(()->new ResponseStatusException(HttpStatus.NOT_FOUND,"Cliente não encontrado."));}
    // Creation also accepts the ficha fields: it is how existing local customers are imported once.
    @PostMapping @ResponseStatus(HttpStatus.CREATED) public Customer create(@Valid @RequestBody Customer customer){return repository.save(customer);}

    /** Updates profile data only. Total, balance, due date, payments, purchases and plan change through the /av endpoints. */
    @PutMapping("/{id}") public Customer update(@PathVariable UUID id,@Valid @RequestBody Customer input){
        Customer current=one(id);
        current.setName(input.getName()); current.setWhatsapp(input.getWhatsapp()); current.setCpf(input.getCpf());
        current.setAddress(input.getAddress()); current.setPreferredSize(input.getPreferredSize()); current.setBirthDate(input.getBirthDate());
        current.setNotes(input.getNotes());
        return repository.save(current);
    }
    @DeleteMapping("/{id}") @ResponseStatus(HttpStatus.NO_CONTENT) public void delete(@PathVariable UUID id){repository.deleteById(id);}

    @PostMapping("/{id}/av/payments") @ResponseStatus(HttpStatus.CREATED)
    public Customer addPayment(@PathVariable UUID id,@RequestBody PaymentRequest request){return av.addPayment(id,request.amount(),request.method());}
    @PostMapping("/{id}/av/purchases") @ResponseStatus(HttpStatus.CREATED)
    public Customer addPurchase(@PathVariable UUID id,@RequestBody PurchaseRequest request){return av.addPurchase(id,request.items(),request.price());}
    @PutMapping("/{id}/av/plan")
    public Customer setPlan(@PathVariable UUID id,@RequestBody PlanRequest request){return av.setPlan(id,request.installments());}
}
