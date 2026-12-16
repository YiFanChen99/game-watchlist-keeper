import type { GiveawayRowElement } from '../page/giveawayRows';

import { effectiveLevelOf } from './effectiveLevel';

const labelClass = 'ekko-effective-level';

/**
 * SteamGifts' green `Level N+` (`.giveaway__column--contributor-level--positive`), with a dashed
 * border to tell an estimate from a required level.
 */
const labelStyle: Partial<CSSStyleDeclaration> = {
    fontWeight: '700', color: '#719a47', boxShadow: 'none',
    backgroundImage: 'linear-gradient(#f0f5eb, #dfe5d8)', borderColor: '#a3c283', borderStyle: 'dashed',
};

/**
 * Shows the effective level, e.g. `≈ Level 4+`, at the end of each row's columns (where SteamGifts puts
 * `Level N+`), with how it came about as the tooltip. A row whose effective level is the one it
 * requires gets none. Calling it again updates the labels, e.g. once the region counts are read.
 */
export function showEffectiveLevels(rows: GiveawayRowElement[]): void {
    for (const { element, row } of rows) {
        const existing = element.querySelector<HTMLElement>(`.${labelClass}`);
        const { level, explanation } = effectiveLevelOf(row);
        if (level === row.accountLevel) {
            existing?.remove();
            continue;
        }
        const label = existing ?? document.createElement('div');
        label.className = labelClass;
        Object.assign(label.style, labelStyle);
        label.textContent = `≈ Level ${level}+`;
        label.title = explanation;
        if (!existing) {
            element.querySelector('.giveaway__columns')?.append(label);
        }
    }
}
