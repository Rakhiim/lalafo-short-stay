package kg.hackbishkek.shortstay.web;

import kg.hackbishkek.shortstay.model.BlockRequest;
import kg.hackbishkek.shortstay.model.Booking;
import kg.hackbishkek.shortstay.model.BookingRequest;
import kg.hackbishkek.shortstay.model.Listing;
import kg.hackbishkek.shortstay.model.Quote;
import kg.hackbishkek.shortstay.service.StayService;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Map;

/**
 * REST API. Все даты в формате YYYY-MM-DD.
 * CrossOrigin("*") — чтобы фронт мог ходить на API с другого домена (для демо).
 */
@RestController
@RequestMapping("/api")
@CrossOrigin(origins = "*")
public class StayController {

    private final StayService service;

    public StayController(StayService service) {
        this.service = service;
    }

    @GetMapping("/health")
    public Map<String, String> health() {
        return Map.of("status", "ok");
    }

    // ---------- Гость ----------

    @GetMapping("/listings")
    public Collection<Listing> listings() {
        return service.allListings();
    }

    @GetMapping("/listings/{id}")
    public Listing listing(@PathVariable long id) {
        return service.listing(id);
    }

    /** Занятые ночи, например /api/listings/1/calendar?from=2026-12-01&to=2027-01-01 */
    @GetMapping("/listings/{id}/calendar")
    public Map<String, Object> calendar(@PathVariable long id,
                                        @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
                                        @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        return Map.of("listingId", id, "busy", service.busyBetween(id, from, to));
    }

    /** Итоговая цена за даты, например /api/listings/1/quote?checkIn=2026-12-20&checkOut=2026-12-22 */
    @GetMapping("/listings/{id}/quote")
    public Quote quote(@PathVariable long id,
                       @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate checkIn,
                       @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate checkOut) {
        return service.quote(id, checkIn, checkOut);
    }

    @PostMapping("/bookings")
    @ResponseStatus(HttpStatus.CREATED)
    public Booking book(@RequestBody BookingRequest request) {
        return service.book(request);
    }

    // ---------- Хозяин ----------

    @GetMapping("/listings/{id}/bookings")
    public List<Booking> bookings(@PathVariable long id) {
        return service.bookingsFor(id);
    }

    /** Отметить даты занятыми (бронь пришла не через Lalafo). */
    @PostMapping("/listings/{id}/block")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void block(@PathVariable long id, @RequestBody BlockRequest request) {
        service.block(id, request.from(), request.to());
    }

    @DeleteMapping("/listings/{id}/block")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void unblock(@PathVariable long id,
                        @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
                        @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        service.unblock(id, from, to);
    }
}
