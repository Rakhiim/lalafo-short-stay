package kg.hackbishkek.shortstay.model;

import java.time.LocalDate;

/** Бронь. checkOut не входит в занятые ночи (выезд утром). */
public record Booking(
        long id,
        long listingId,
        LocalDate checkIn,
        LocalDate checkOut,
        String guestName,
        String guestPhone,
        int totalPrice,
        String status
) {
}
