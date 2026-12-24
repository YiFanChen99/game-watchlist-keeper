import { describe, expect, it } from 'vitest';
import { appendSaleCuts, formatSaleCuts } from '../src/saleCuts';

describe('formatSaleCuts', () => {
    it('is Steam\'s cut alone when only Steam is listed', () => {
        expect(formatSaleCuts([{ cut: 70, price: 2.88, shop: 'Steam' }])).toBe('70');
    });

    it('puts Steam first, then the cheapest other shop with !', () => {
        expect(formatSaleCuts([
            { cut: 92, price: 0.77, shop: 'Gamesporium' },
            { cut: 90, price: 0.88, shop: 'Steam' },
            { cut: 90, price: 1.8, shop: 'PlanetPlay' },
        ])).toBe('90, !92');
    });

    it('picks the other shop by price, not by cut', () => {
        expect(formatSaleCuts([
            { cut: 85, price: 3.03, shop: 'Steam' },
            { cut: 87, price: 2.6, shop: 'Gamesporium' },
            { cut: 85, price: 2.5, shop: 'Humble Store' },
        ])).toBe('85, !85');
    });

    it('keeps the first listed among equal prices, and ranks unreadable prices last', () => {
        expect(formatSaleCuts([
            { cut: 60, price: null, shop: 'A' },
            { cut: 50, price: 1, shop: 'B' },
            { cut: 55, price: 1, shop: 'C' },
        ])).toBe('!50');
    });

    it('is the other shop alone without a Steam deal', () => {
        expect(formatSaleCuts([{ cut: 66, price: 4.08, shop: 'Gamesporium' }])).toBe('!66');
    });

    it('is null without deals', () => {
        expect(formatSaleCuts([])).toBeNull();
    });
});

describe('appendSaleCuts', () => {
    it('writes the cuts alone into an empty cell', () => {
        expect(appendSaleCuts('', '70')).toBe('70');
        expect(appendSaleCuts(undefined, '70')).toBe('70');
        expect(appendSaleCuts('  ', '70')).toBe('70');
    });

    it('appends after a comma', () => {
        expect(appendSaleCuts(60, '90, !92')).toBe('60, 90, !92');
        expect(appendSaleCuts('50, 60 ', '70')).toBe('50, 60, 70');
    });
});
