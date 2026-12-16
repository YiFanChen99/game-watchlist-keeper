import type { GiveawayRowElement } from '../page/giveawayRows';

import { effectiveLevelOf } from './effectiveLevel';

const labelClass = 'ekko-effective-level';

/**
 * SteamGifts' green `Level N+` (`.giveaway__column--contributor-level--positive`), with a dashed
 * border to tell an estimate from a required level. 1.5px because browsers round a border down to
 * whole device pixels: at 150–160% zoom 1px draws 1 (too faint), 2px draws 3 (too heavy), and this 2.
 */
const labelStyle: Partial<CSSStyleDeclaration> = {
    fontWeight: '700', color: '#719a47', boxShadow: 'none',
    backgroundImage: 'linear-gradient(#f0f5eb, #dfe5d8)', border: '1.5px dashed #86ac5f',
};

/**
 * Shows the effective level, e.g. `≈ Level 4+`, at the end of each row's columns (where SteamGifts puts
 * `Level N+`), with what it is made of as the tooltip. A row whose effective level is the one it
 * requires gets none. Calling it again updates the labels, e.g. once the region counts are read.
 */
export function showEffectiveLevels(rows: GiveawayRowElement[]): void {
    for (const { element, row } of rows) {
        const existing = element.querySelector<HTMLElement>(`.${labelClass}`);
        const { level, criteria } = effectiveLevelOf(row);
        if (level === row.accountLevel) {
            existing?.remove();
            continue;
        }
        const label = existing ?? document.createElement('div');
        label.className = labelClass;
        Object.assign(label.style, labelStyle);
        label.textContent = `≈ Level ${level}+`;
        label.title = criteria;
        if (!existing) {
            element.querySelector('.giveaway__columns')?.append(label);
        }
    }
}
