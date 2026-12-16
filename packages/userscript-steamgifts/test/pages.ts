/**
 * Hand-written SteamGifts pages, trimmed to what the annotator reads: SteamGifts blocks curl, so
 * real pages cannot be saved as fixtures.
 */

export interface Giveaway {
    name: string;
    /** The heading's Steam link, e.g. `https://store.steampowered.com/app/343860/` or a bundle's `.../sub/1234/`. */
    steamUrl?: string;
    /** The region restriction link, for a region-restricted giveaway. */
    regionUrl?: string;
    /** The account level requirement shown in the row, e.g. `Level 2+`. */
    level?: string;
    /** Already entered: SteamGifts fades the row with `is-faded`. */
    entered?: boolean;
    /** Has a description: SteamGifts marks the row `has-description` and locks ⊕ until it is opened. */
    description?: boolean;
    /** The points it costs, shown as `(5P)`; 5 by default. */
    cost?: number;
    /** The copies given away, shown as `(3 Copies)` before the points when there are several; 1 by default. */
    copies?: number;
    /** The minutes from its creation to its end; a week by default. */
    minutes?: number;
}

const steamLink = (url: string | undefined) =>
    url ? `<a class="giveaway__icon" rel="nofollow noopener" target="_blank" href="${url}"><i class="fa fa-steam"></i></a>` : '';

/** The header's points, e.g. `300`. */
export function navPoints(points: number): string {
    return `<a class="nav__button" href="/account"><span class="nav__points">${points}</span>P</a>`;
}

/** The heading above the list: its `Giveaways` title, then the settings cog. */
export function listHeading(): string {
    return `
        <div class="page__heading">
            <div class="page__heading__breadcrumbs"><a href="/">Giveaways</a></div><a href="/account/settings/giveaways"><i class="fa fa-cog"></i></a>
        </div>`;
}

/** The quick-entry buttons at the right end of a list row: ≡ (only with a description), ⊕ and ⊖. */
const quickEntry = (description: boolean) => `
            <div class="giveaway__quick-entry-wrap">${description
                ? '<div data-code="aBcDe" class="giveaway__quick-entry-btn giveaway__quick-entry-btn--description"><i class="fa fa-align-left"></i></div>'
                : ''}<form class="giveaway__quick-entry-form"><input type="hidden" name="xsrf_token" value="token"><input type="hidden" name="do" value=""><input type="hidden" name="code" value="aBcDe"><div data-do="entry_insert" class="giveaway__quick-entry-btn giveaway__quick-entry-btn--insert${description ? ' is-locked' : ''}"><i class="fa fa-plus-circle"></i></div><div data-do="entry_delete" class="giveaway__quick-entry-btn giveaway__quick-entry-btn--delete"><i class="fa fa-minus-circle"></i></div></form></div>`;

/** `/giveaways/search`: one row per giveaway. */
export function listPage(giveaways: Giveaway[]): string {
    return giveaways.map(({ name, steamUrl, regionUrl, level, entered = false, description = false, cost = 5, copies = 1, minutes = 7 * 24 * 60 }) => `
        <div class="giveaway__row-outer-wrap"><div class="giveaway__row-inner-wrap${entered ? ' is-faded' : ''}${description ? ' has-description' : ''}"><div class="giveaway__summary">
            <h2 class="giveaway__heading">
                <a class="giveaway__heading__name" href="/giveaway/aBcDe/slug">${name}</a>${copies > 1 ? `<span class="giveaway__heading__thin">(${copies.toLocaleString('en-US')} Copies)</span>` : ''}<span class="giveaway__heading__thin">(${cost}P)</span>
                ${steamLink(steamUrl)}
            </h2>
            <div class="giveaway__columns"><div><i class="fa fa-clock-o"></i> <span data-timestamp="1797289200">5 hours</span> remaining</div><div class="giveaway__column--width-fill text-right"><span data-timestamp="${1797289200 - minutes * 60}">1 day</span> ago by <a class="giveaway__username" href="/user/someone">someone</a></div>${level
                ? `<div class="giveaway__column--contributor-level giveaway__column--contributor-level--positive" title="Contributor Level">${level}</div>`
                : ''}${regionUrl
                ? `<a class="giveaway__column--region-restricted" href="${regionUrl}"><i class="fa fa-globe"></i></a>`
                : ''}</div>
        </div>${quickEntry(description)}</div></div>`).join('');
}

/** The Featured box above the list: the same rows, with those after the first few folded until `Show N More`. */
export function featuredBox(giveaways: Giveaway[]): string {
    return `
        <div class="pinned-giveaways-header"><div class="pinned-giveaways-tab">Featured</div><div class="pinned-giveaways-expand" data-more="3">Show 3 More</div></div>
        <div class="pinned-giveaways">${listPage(giveaways)}</div>`;
}

/** `/giveaway/<code>/<slug>`: one giveaway. */
export function giveawayPage({ name, steamUrl, regionUrl }: Giveaway): string {
    return `
        <div class="featured__summary">
            <div class="featured__heading">
                <div class="featured__heading__medium">${name}</div><div class="featured__heading__small">(5P)</div>
                ${steamLink(steamUrl)}
            </div>
            <div class="featured__columns">${regionUrl
                ? `<a class="featured__column featured__column--region-restricted" href="${regionUrl}"><i class="fa fa-globe"></i></a>`
                : ''}</div>
        </div>`;
}

/** The text after a list page heading's points, e.g. `(5P) (W3) ⟲`. */
export function annotationText(name: string): string {
    const heading = [...document.querySelectorAll<HTMLElement>('.giveaway__heading__name, .featured__heading__medium')]
        .find(element => element.textContent === name);
    return heading?.nextElementSibling?.querySelector('.ekko-annotation')?.textContent ?? '';
}

/** A button of the giveaway named `name`, by its glyph, e.g. `⟲`. */
export function buttonOf(name: string, glyph: string): HTMLButtonElement | undefined {
    const heading = [...document.querySelectorAll<HTMLElement>('.giveaway__heading__name, .featured__heading__medium')]
        .find(element => element.textContent === name);
    return [...heading?.nextElementSibling?.querySelectorAll('button') ?? []]
        .find(button => button.textContent === glyph);
}

/** The visible status bubbles' messages, in page order. */
export function shownMessages(): string[] {
    return [...document.querySelectorAll<HTMLElement>('span[title="點一下關閉"]')]
        .filter(bubble => bubble.style.display !== 'none')
        .map(bubble => bubble.textContent ?? '');
}
