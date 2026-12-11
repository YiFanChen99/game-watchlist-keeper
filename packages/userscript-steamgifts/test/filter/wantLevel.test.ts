import { describe, expect, it } from 'vitest';

import { readWantLevel, wantLevelOf, writeWantLevel } from '../../src/filter/wantLevel';
import type { SheetGame } from '../../src/types';

const today = new Date().toDateString();

describe('wantLevelOf', () => {
    const game = (K: SheetGame['K']): SheetGame => ({ B: 'Game', K, G: today });

    it('takes the lowest numeric level of the matched games', () => {
        expect(wantLevelOf([game(3), game(2)])).toBe(2);
    });

    it('reads the level of an owned game, e.g. 2 for `2-已有`', () => {
        expect(wantLevelOf([game('2-已有')])).toBe(2);
    });

    it('is null when no matched game has a numeric level', () => {
        expect(wantLevelOf([game('No')])).toBeNull();
        expect(wantLevelOf([])).toBeNull();
    });
});

describe('the want level on a list row', () => {
    const row = () => document.createElement('div');

    it('reads back the level that was written', () => {
        const element = row();
        writeWantLevel(element, 3);
        expect(element.dataset.ekkoWant).toBe('3');
        expect(readWantLevel(element)).toBe(3);
    });

    it('removes the attribute when the level is null', () => {
        const element = row();
        writeWantLevel(element, 3);
        writeWantLevel(element, null);
        expect(element.hasAttribute('data-ekko-want')).toBe(false);
        expect(readWantLevel(element)).toBeNull();
    });

    it('reads a row without the attribute as null', () => {
        expect(readWantLevel(row())).toBeNull();
    });

    it('reads a value that is not an integer as null', () => {
        const element = row();
        element.dataset.ekkoWant = 'abc';
        expect(readWantLevel(element)).toBeNull();
    });
});
