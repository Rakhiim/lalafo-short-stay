package kg.hackbishkek.shortstay.model;

import java.util.List;

/**
 * Объявление посуточной квартиры.
 * address и hostPhone гость видит только после подтверждения брони (см. BookingView).
 */
public record Listing(
        long id,
        String title,
        String district,
        int rooms,
        int maxGuests,
        int weekdayPrice,          // цена за ночь вс–чт, сом
        int weekendPrice,          // цена за ночь пт и сб, сом
        boolean docsForAccounting, // хозяин даёт чек/акт для командировки
        boolean workspace,         // есть рабочий стол
        double distanceKm,         // до центра / офиса (моковые данные)
        int walkMinutes,
        String hostName,
        List<String> photos,
        List<String> amenities
) {
}
