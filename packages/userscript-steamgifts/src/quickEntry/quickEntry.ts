/**
 * SteamGifts' own quick-entry buttons on the list page: ≡ (description), ⊕ (enter) and ⊖ (leave),
 * in `.giveaway__quick-entry-wrap` at the right end of each row.
 *
 * Read from SteamGifts' bundle-v18.js: its click handlers listen on `document` and find their row
 * with `closest('.giveaway__row-outer-wrap')`, and the description panel goes after
 * `.giveaway__row-inner-wrap`. The wrap stays where SteamGifts puts it.
 */

const styleId = 'ekko-quick-entry-style';

/**
 * - ⊕ of a giveaway with a description is locked until the description is opened. The lock is only
 *   SteamGifts' `.is-locked { pointer-events: none }` and grey colour; its click handler does not
 *   check it, and the server takes the entry (the user tried). SteamGifts adds `is-locked` again when
 *   another description opens, so a rule undoes it rather than removing the class once.
 */
const style = `
.giveaway__quick-entry-form .giveaway__quick-entry-btn--insert.is-locked {
    color: var(--color-green-3);
    cursor: pointer;
    pointer-events: auto;
}
.giveaway__quick-entry-form .giveaway__quick-entry-btn--insert.is-locked:hover {
    background-image: linear-gradient(#f2faec, #e4f2d8);
    color: var(--color-green-2);
}`;

/**
 * Unlocks ⊕ and closes the tooltip of a clicked button.
 * Calling it again does nothing more.
 */
export function improveQuickEntry(doc: Document = document): void {
    if (!doc.getElementById(styleId)) {
        const element = doc.createElement('style');
        element.id = styleId;
        element.textContent = style;
        doc.head.append(element);
        doc.addEventListener('click', closeTooltipOfClickedButton);
    }
}

/**
 * SteamGifts hides a quick-entry button as soon as it is clicked, so the pointer never leaves it and
 * its jQuery UI tooltip, closed only on leaving, stays on the page. Telling the button the pointer
 * left closes the tooltip the way leaving it would. Not bubbling, so its row does not hear it too.
 */
function closeTooltipOfClickedButton(event: MouseEvent): void {
    const button = (event.target as Element | null)?.closest?.('.giveaway__quick-entry-btn');
    button?.dispatchEvent(new MouseEvent('mouseout', { bubbles: false, relatedTarget: null }));
}
