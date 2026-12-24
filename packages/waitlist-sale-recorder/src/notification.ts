/** One shop's deal on a game, as a Waitlist notification lists it. */
export interface NotifiedDeal {
    /** The discount, e.g. `70` for `-70%`. */
    cut: number;
    /** The price in the notification's currency; `null` when the text has no number. */
    price: number | null;
    /** The shop's name as shown, e.g. `Steam`. */
    shop: string;
}

/** One game of a Waitlist notification. */
export interface NotifiedGame {
    name: string;
    /** The game's ITAD slug, from its `isthereanydeal.com/game/<slug>/info/` link. */
    slug: string;
    /** The game's ITAD id, read from its banner image; `null` when the game has no banner. */
    itadId: string | null;
    /** In the notification's order. */
    deals: NotifiedDeal[];
}

const notificationUrlPattern = /^https:\/\/isthereanydeal\.com\/waitlist\/notification\/([0-9a-f-]{36})\/?(?:[?#].*)?$/;

/** The id of a Waitlist notification page URL; `null` when `url` is not one. */
export function notificationId(url: string): string | null {
    return notificationUrlPattern.exec(url.trim())?.[1] ?? null;
}

const headingPattern = /<h2\b[^>]*>\s*<a\b[^>]*href="https:\/\/isthereanydeal\.com\/game\/([^/"]+)\/info\/"[^>]*>([^<]*)<\/a>\s*<\/h2>/g;
const dealPattern = />\s*-(\d{1,3})%\s*<\/a>[\s\S]*?>\s*([^<]*?)\s*<br>\s*<span\b[^>]*>([^<]+)<\/span>/g;

function escapeRegExp(text: string): string {
    return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const namedEntities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

function decodeEntities(text: string): string {
    return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (entity, code: string) => {
        if (code.startsWith('#x') || code.startsWith('#X')) {
            return String.fromCodePoint(parseInt(code.slice(2), 16));
        }
        if (code.startsWith('#')) {
            return String.fromCodePoint(Number(code.slice(1)));
        }
        return namedEntities[code.toLowerCase()] ?? entity;
    });
}

function parsePrice(text: string): number | null {
    const digits = decodeEntities(text).replace(/[^\d.]/g, '');
    const price = Number(digits);
    return digits && Number.isFinite(price) ? price : null;
}

/**
 * The games of a Waitlist notification page (`isthereanydeal.com/waitlist/notification/<id>/`),
 * which is the notification email as a web page.
 *
 * Each game is an `<h2>` linking its ITAD page, after a banner whose image URL holds the game's
 * ITAD id, and before its deals: one row per shop with the cut, price and shop name.
 */
export function parseNotification(html: string): NotifiedGame[] {
    const headings = [...html.matchAll(headingPattern)];
    return headings.map((heading, index) => {
        const slug = heading[1] ?? '';
        const start = heading.index;
        const end = start + heading[0].length;
        const before = html.slice(index === 0 ? 0 : (headings[index - 1]?.index ?? 0), start);
        const after = html.slice(end, headings[index + 1]?.index ?? html.length);
        const banner = new RegExp(
            `href="https://isthereanydeal\\.com/game/${escapeRegExp(slug)}/info/"[^>]*>\\s*<img\\b[^>]*src="https://assets\\.isthereanydeal\\.com/([0-9a-f-]{36})/`,
        ).exec(before);
        const deals = [...after.matchAll(dealPattern)].map(deal => ({
            cut: Number(deal[1]),
            price: parsePrice(deal[2] ?? ''),
            shop: decodeEntities(deal[3] ?? '').trim(),
        }));
        return {
            name: decodeEntities(heading[2] ?? '').trim(),
            slug,
            itadId: banner?.[1] ?? null,
            deals,
        };
    });
}
