package kg.hackbishkek.shortstay.service;

import kg.hackbishkek.shortstay.model.Booking;
import kg.hackbishkek.shortstay.model.BookingRequest;
import kg.hackbishkek.shortstay.model.Listing;
import kg.hackbishkek.shortstay.model.Quote;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;

/**
 * Вся логика MVP. Данные хранятся в памяти (после перезапуска сбрасываются) —
 * для демо этого достаточно, базу можно подключить позже.
 */
@Service
public class StayService {

    private static final int MAX_NIGHTS = 30;

    private final Map<Long, Listing> listings = new ConcurrentHashMap<>();
    /** listingId -> занятые ночи (дата заезда на ночь) */
    private final Map<Long, Set<LocalDate>> busyNights = new ConcurrentHashMap<>();
    private final Map<Long, Booking> bookings = new ConcurrentHashMap<>();
    private final AtomicLong bookingSeq = new AtomicLong(1);

    public StayService() {
        add(new Listing(1, "1-комнатная у Филармонии, для командировок", "Филармония", 1, 2500, 20,
                "Айгуль", "https://picsum.photos/seed/flat1/800/500"));
        add(new Listing(2, "2-комнатная в Асанбае, рядом АУЦА", "Асанбай", 2, 3500, 20,
                "Бакыт", "https://picsum.photos/seed/flat2/800/500"));
        add(new Listing(3, "Студия возле Азия Молл", "Азия Молл", 1, 2000, 15,
                "Нурлан", "https://picsum.photos/seed/flat3/800/500"));

        // Демо: часть дат уже занята, чтобы календарь не был пустым
        LocalDate today = LocalDate.now();
        block(1, today.plusDays(2), today.plusDays(4));
        block(2, today.plusDays(1), today.plusDays(3));
        block(3, today.plusDays(5), today.plusDays(7));
    }

    private void add(Listing l) {
        listings.put(l.id(), l);
        busyNights.put(l.id(), java.util.Collections.synchronizedSet(new TreeSet<>()));
    }

    public Collection<Listing> allListings() {
        return listings.values().stream().sorted((a, b) -> Long.compare(a.id(), b.id())).toList();
    }

    public Listing listing(long id) {
        Listing l = listings.get(id);
        if (l == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Объявление не найдено: " + id);
        }
        return l;
    }

    /** Занятые ночи в диапазоне [from, to). */
    public List<LocalDate> busyBetween(long listingId, LocalDate from, LocalDate to) {
        listing(listingId);
        Set<LocalDate> busy = busyNights.get(listingId);
        synchronized (busy) {
            return busy.stream().filter(d -> !d.isBefore(from) && d.isBefore(to)).toList();
        }
    }

    /** Цена одной ночи: в пятницу и субботу действует наценка. */
    public int priceFor(Listing l, LocalDate night) {
        boolean weekend = isWeekend(night);
        return weekend ? l.basePrice() * (100 + l.weekendMarkupPercent()) / 100 : l.basePrice();
    }

    private static boolean isWeekend(LocalDate night) {
        DayOfWeek d = night.getDayOfWeek();
        return d == DayOfWeek.FRIDAY || d == DayOfWeek.SATURDAY;
    }

    public Quote quote(long listingId, LocalDate checkIn, LocalDate checkOut) {
        validateDates(checkIn, checkOut);
        Listing l = listing(listingId);
        List<Quote.NightPrice> breakdown = new ArrayList<>();
        int total = 0;
        boolean available = true;
        Set<LocalDate> busy = busyNights.get(listingId);
        for (LocalDate d = checkIn; d.isBefore(checkOut); d = d.plusDays(1)) {
            int p = priceFor(l, d);
            breakdown.add(new Quote.NightPrice(d, p, isWeekend(d)));
            total += p;
            if (busy.contains(d)) {
                available = false;
            }
        }
        return new Quote(listingId, checkIn, checkOut, breakdown.size(), breakdown, total, available);
    }

    /** Создаёт бронь, если все ночи свободны. synchronized — чтобы не было двойной брони. */
    public synchronized Booking book(BookingRequest r) {
        if (r.guestName() == null || r.guestName().isBlank()
                || r.guestPhone() == null || r.guestPhone().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Укажите имя и телефон");
        }
        Quote q = quote(r.listingId(), r.checkIn(), r.checkOut());
        if (!q.available()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Эти даты уже заняты");
        }
        block(r.listingId(), r.checkIn(), r.checkOut());
        Booking b = new Booking(bookingSeq.getAndIncrement(), r.listingId(), r.checkIn(), r.checkOut(),
                r.guestName().trim(), r.guestPhone().trim(), q.total(), "NEW");
        bookings.put(b.id(), b);
        return b;
    }

    public List<Booking> bookingsFor(long listingId) {
        listing(listingId);
        return bookings.values().stream()
                .filter(b -> b.listingId() == listingId)
                .sorted((a, b) -> a.checkIn().compareTo(b.checkIn()))
                .toList();
    }

    /** Хозяин отмечает ночи [from, to) как занятые. */
    public void block(long listingId, LocalDate from, LocalDate to) {
        validateDates(from, to);
        listing(listingId);
        Set<LocalDate> busy = busyNights.get(listingId);
        for (LocalDate d = from; d.isBefore(to); d = d.plusDays(1)) {
            busy.add(d);
        }
    }

    /** Хозяин освобождает ночи [from, to). */
    public void unblock(long listingId, LocalDate from, LocalDate to) {
        validateDates(from, to);
        listing(listingId);
        Set<LocalDate> busy = busyNights.get(listingId);
        for (LocalDate d = from; d.isBefore(to); d = d.plusDays(1)) {
            busy.remove(d);
        }
    }

    private static void validateDates(LocalDate from, LocalDate to) {
        if (from == null || to == null || !to.isAfter(from)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Дата выезда должна быть позже даты заезда");
        }
        if (from.plusDays(MAX_NIGHTS).isBefore(to)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Максимум " + MAX_NIGHTS + " ночей");
        }
    }
}
