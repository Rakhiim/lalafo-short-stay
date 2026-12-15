package kg.hackbishkek.shortstay.model;

/**
 * Объявление посуточной квартиры.
 *
 * @param basePrice            цена за ночь в будни, сом
 * @param weekendMarkupPercent наценка за ночи пятница и суббота, %
 */
public record Listing(
        long id,
        String title,
        String district,
        int rooms,
        int basePrice,
        int weekendMarkupPercent,
        String hostName,
        String photoUrl
) {
}
