import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Gmail showing one ITAD Specials mail from specials@isthereanydeal.com: 18 games, of which only
 * Smile For Me is `in Waitlist`.
 */
export function loadSpecialsMail(): string {
    return readFileSync(join(import.meta.dirname, 'fixtures', 'specials-mail.html'), 'utf8');
}

/**
 * Gmail showing one ITAD Specials mail of the Fanatical pick-and-mix bundle Prestige Collection XL,
 * linked through Awin's affiliate redirect: 30 games, of which Mole, Windswept and KARMA: The Dark
 * World are `in Waitlist`.
 */
export function loadBundleMail(): string {
    return readFileSync(join(import.meta.dirname, 'fixtures', 'bundle-mail.html'), 'utf8');
}
