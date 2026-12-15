package kg.hackbishkek.shortstay.model;

import java.time.LocalDate;

public record BookingRequest(
        long listingId,
        LocalDate checkIn,
        LocalDate checkOut,
        String guestName,
        String guestPhone
) {
}
