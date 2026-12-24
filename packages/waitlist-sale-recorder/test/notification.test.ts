import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { notificationId, parseNotification } from '../src/notification';

const html = readFileSync(new URL('./fixtures/notification-games.html', import.meta.url), 'utf8');

describe('notificationId', () => {
    it('reads the id of a notification page URL', () => {
        expect(notificationId('https://isthereanydeal.com/waitlist/notification/01900000-0000-7000-8000-000000000000/'))
            .toBe('01900000-0000-7000-8000-000000000000');
        expect(notificationId(' https://isthereanydeal.com/waitlist/notification/01900000-0000-7000-8000-000000000000?x=1 '))
            .toBe('01900000-0000-7000-8000-000000000000');
    });

    it('refuses other URLs', () => {
        expect(notificationId('https://isthereanydeal.com/game/forager/info/')).toBeNull();
        expect(notificationId('not a url')).toBeNull();
    });
});

describe('parseNotification', () => {
    const games = parseNotification(html);

    it('reads every game with its ITAD id from the banner', () => {
        expect(games.map(game => [game.name, game.slug, game.itadId])).toEqual([
            ['Forager', 'forager', '018d937e-f03f-7340-bd14-4dc1d8890684'],
            ['Dome Keeper', 'dome-keeper', expect.stringMatching(/^[0-9a-f-]{36}$/)],
            ['Astral Ascent', 'astral-ascent', expect.stringMatching(/^[0-9a-f-]{36}$/)],
            ["A Juggler's Tale", 'a-jugglers-tale', expect.stringMatching(/^[0-9a-f-]{36}$/)],
        ]);
        expect(new Set(games.map(game => game.itadId)).size).toBe(4);
    });

    it('reads each shop\'s deal in the listed order', () => {
        expect(games[0]?.deals).toEqual([{ cut: 70, price: 2.88, shop: 'Steam' }]);
        expect(games[1]?.deals).toEqual([
            { cut: 92, price: 0.77, shop: 'Gamesporium' },
            { cut: 90, price: 0.88, shop: 'Steam' },
            { cut: 90, price: 1.8, shop: 'PlanetPlay' },
            { cut: 90, price: 1.8, shop: 'Gamer Thor' },
        ]);
        expect(games[2]?.deals.map(deal => deal.shop)).toEqual(['Gamesporium']);
    });

    it('leaves the ITAD id out when the banner links another game', () => {
        const withoutBanner = html.replace('/game/forager/info/"><img', '/game/someone-else/info/"><img');
        expect(parseNotification(withoutBanner)[0]?.itadId).toBeNull();
    });
});
