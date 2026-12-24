/**
 * Append the sale cuts of an ITAD Waitlist notification to 特賣 of the `STEAM` worksheet.
 *
 * Usage: pnpm --filter @watchlist/waitlist-sale-recorder record <notification URL> [--apply]
 * Without --apply it only reads and prints what it would write. Needs ITAD_API_KEY and
 * SHEET_API_TOKEN, read from the repo's .env.local when set there.
 */

import { appendFile, readFile } from 'node:fs/promises';
import type { PostText } from '@watchlist/core';
import { createSheetApi, deployedWebAppUrl } from '@watchlist/sheet-api';
import { itadApiKeyHeaders } from '@watchlist/steam-info-scraper';
import { appliedLogLine, parseAppliedLog } from './appliedLog';
import { notificationId as readNotificationId, parseNotification } from './notification';
import { applySales, planSales, saleCutsColumn, type PlannedGame } from './plan';
import { itadSteamIdsUrl, parseSteamIds, resolveSteamAppIds } from './steamAppIds';

const appliedLogUrl = new URL('../applied-sales.log', import.meta.url);

async function fetchText(url: string, init?: RequestInit): Promise<string> {
    const response = await fetch(url, init);
    if (!response.ok) {
        throw new Error(`HTTP ${response.status} from ${new URL(url).host}`);
    }
    return response.text();
}

const postText: PostText = (url, body) => fetchText(url, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body });

function requireEnvironment(name: string): string {
    const value = process.env[name]?.trim();
    if (!value) {
        throw new Error(`${name} is not set: fill it in the repo's .env.local`);
    }
    return value;
}

async function readAppliedLog(): Promise<Set<string>> {
    try {
        return parseAppliedLog(await readFile(appliedLogUrl, 'utf8'));
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
            return new Set();
        }
        throw error;
    }
}

function describe(game: PlannedGame): string {
    if (game.action === 'skip') {
        return `  ${game.game.name}：${game.reason}`;
    }
    const sheetName = game.sheetName === game.game.name ? '' : `（Sheet：${game.sheetName}）`;
    return `  第 ${game.row} 列 ${game.game.name}${sheetName}：「${game.before}」→「${game.after}」`;
}

async function main(): Promise<void> {
    const args = process.argv.slice(2);
    const apply = args.includes('--apply');
    const url = args.find(arg => !arg.startsWith('--'));
    const notificationId = url ? readNotificationId(url) : null;
    if (!url || !notificationId) {
        throw new Error('Usage: record <https://isthereanydeal.com/waitlist/notification/<id>/> [--apply]');
    }
    const itadApiKey = requireEnvironment('ITAD_API_KEY');
    const sheetApi = createSheetApi({ webAppUrl: deployedWebAppUrl, token: requireEnvironment('SHEET_API_TOKEN'), postText });

    const games = parseNotification(await fetchText(url));
    if (games.length === 0) {
        throw new Error('The page lists no games; has ITAD changed its layout?');
    }
    const itadIds = games.flatMap(game => (game.itadId ? [game.itadId] : []));
    const steamIds = parseSteamIds(await fetchText(itadSteamIdsUrl, {
        method: 'POST',
        headers: { ...itadApiKeyHeaders(itadApiKey), 'Content-Type': 'application/json' },
        body: JSON.stringify(itadIds),
    }));
    const steamAppIds = await resolveSteamAppIds(steamIds, url => fetchText(url));
    const planned = await planSales({ notificationId, games, steamAppIds, applied: await readAppliedLog(), sheetApi });

    const writes = planned.filter(game => game.action === 'write');
    const skips = planned.filter(game => game.action === 'skip');
    console.log(`通知 ${notificationId}：${games.length} 款，要寫 ${writes.length} 款，略過 ${skips.length} 款。`);
    console.log(`\n寫入 ${saleCutsColumn}：`);
    writes.forEach(game => console.log(describe(game)));
    if (skips.length > 0) {
        console.log('\n略過：');
        skips.forEach(game => console.log(describe(game)));
    }
    if (!apply) {
        console.log('\n只是預覽，沒有寫入。確認後加 --apply 再跑一次。');
        return;
    }
    console.log('\n寫入中…');
    let written = 0;
    try {
        await applySales(planned, sheetApi, async game => {
            await appendFile(appliedLogUrl, appliedLogLine(notificationId, game.appId!, new Date(), game.cuts));
            written++;
        });
    } finally {
        console.log(`寫了 ${written} / ${writes.length} 款。`);
    }
}

main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
});
