import { afterEach, describe, expect, it } from 'vitest';

import { improveQuickEntry, moveQuickEntryButtons } from '../../src/quickEntry/quickEntry';
import { listPage } from '../pages';

/** SteamGifts' own rules that the script overrides, from its bundle-v12.css. */
const steamGiftsStyle = `
.giveaway__columns > * { padding: 0 8px; }
.giveaway__quick-entry-wrap { height: 26px; }
.giveaway__quick-entry-btn--insert.is-locked { color: #c0c5d1; cursor: default; pointer-events: none; }`;

afterEach(() => {
    document.head.innerHTML = '';
    document.body.innerHTML = '';
});

/** The class names of the columns of the giveaway named `name`, with `quick-entry` for the buttons and `created` for who made it when. */
function columnsOf(name: string): string[] {
    const row = [...document.querySelectorAll('.giveaway__row-inner-wrap')]
        .find((element) => element.querySelector('.giveaway__heading__name')?.textContent === name);
    return [...row?.querySelector('.giveaway__columns')?.children ?? []]
        .map((column) => column.classList.contains('giveaway__quick-entry-wrap') ? 'quick-entry'
            : column.querySelector('.fa-clock-o') ? 'time-left'
                : column.classList.contains('giveaway__column--width-fill') ? 'created' : column.className);
}

describe('moveQuickEntryButtons', () => {
    it('moves each row\'s buttons right after its time left, with the form they post', () => {
        document.body.innerHTML = listPage([
            { name: 'Tacoma', level: 'Level 2+', description: true },
            { name: 'Gone Home', entered: true },
        ]);
        moveQuickEntryButtons(document);

        expect(columnsOf('Tacoma')).toEqual([
            'time-left', 'quick-entry', 'created', 'giveaway__column--contributor-level giveaway__column--contributor-level--positive',
        ]);
        expect(columnsOf('Gone Home')).toEqual(['time-left', 'quick-entry', 'created']);
        // SteamGifts posts the form the clicked button is in, and finds the row with closest().
        for (const button of document.querySelectorAll('.giveaway__quick-entry-btn--insert')) {
            expect(button.closest('form')?.querySelector('input[name=code]')).not.toBeNull();
            expect(button.closest('.giveaway__row-outer-wrap')).not.toBeNull();
        }
    });

    it('leaves the buttons where they are in a row without a time left, and does nothing when run again', () => {
        document.body.innerHTML = listPage([{ name: 'Tacoma' }, { name: 'Gone Home' }]);
        document.querySelector('.fa-clock-o')?.parentElement?.remove();

        moveQuickEntryButtons(document);
        moveQuickEntryButtons(document);

        expect(columnsOf('Tacoma')).toEqual(['created']);
        expect(columnsOf('Gone Home')).toEqual(['time-left', 'quick-entry', 'created']);
    });
});

describe('improveQuickEntry', () => {
    it('makes a locked ⊕ clickable, also once SteamGifts locks it again', () => {
        document.head.innerHTML = `<style>${steamGiftsStyle}</style>`;
        document.body.innerHTML = listPage([{ name: 'Tacoma', description: true }]);
        improveQuickEntry();

        const insert = document.querySelector<HTMLElement>('.giveaway__quick-entry-btn--insert');
        expect(insert?.classList.contains('is-locked')).toBe(true);
        expect(insert && getComputedStyle(insert).pointerEvents).toBe('auto');
    });

    it('keeps the buttons\' own box in the columns', () => {
        document.head.innerHTML = `<style>${steamGiftsStyle}</style>`;
        document.body.innerHTML = listPage([{ name: 'Tacoma' }]);
        improveQuickEntry();

        const wrap = document.querySelector<HTMLElement>('.giveaway__quick-entry-wrap');
        expect(wrap && getComputedStyle(wrap).paddingLeft).toBe('0px');
        expect(wrap && getComputedStyle(wrap).height).toBe('auto');
    });

    it('tells a clicked button the pointer left it, once, so its tooltip closes', () => {
        document.body.innerHTML = listPage([{ name: 'Tacoma' }]);
        improveQuickEntry();
        improveQuickEntry();

        const insert = document.querySelector<HTMLElement>('.giveaway__quick-entry-btn--insert');
        const left: MouseEvent[] = [];
        insert?.addEventListener('mouseout', (event) => left.push(event));
        let rowHeard = false;
        insert?.closest('.giveaway__row-outer-wrap')?.addEventListener('mouseout', () => { rowHeard = true; });
        insert?.querySelector('i')?.click();

        expect(left).toHaveLength(1);
        expect(left[0]?.relatedTarget).toBeNull();
        expect(rowHeard).toBe(false);
    });

    it('does not add a second stylesheet when called again', () => {
        improveQuickEntry();
        improveQuickEntry();
        expect(document.querySelectorAll('#ekko-quick-entry-style')).toHaveLength(1);
    });
});
