import { afterEach, describe, expect, it } from 'vitest';

import { improveQuickEntry } from '../../src/quickEntry/quickEntry';
import { listPage } from '../pages';

/** SteamGifts' own rules that the script overrides, from its bundle-v12.css. */
const steamGiftsStyle = `
.giveaway__quick-entry-btn--insert.is-locked { color: #c0c5d1; cursor: default; pointer-events: none; }`;

afterEach(() => {
    document.head.innerHTML = '';
    document.body.innerHTML = '';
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

    it('leaves the buttons at the right end of the row, out of the columns', () => {
        document.body.innerHTML = listPage([{ name: 'Tacoma', level: 'Level 2+' }]);
        improveQuickEntry();

        const wrap = document.querySelector('.giveaway__quick-entry-wrap');
        expect(wrap?.parentElement?.classList.contains('giveaway__row-inner-wrap')).toBe(true);
        expect(wrap?.previousElementSibling?.classList.contains('giveaway__summary')).toBe(true);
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
