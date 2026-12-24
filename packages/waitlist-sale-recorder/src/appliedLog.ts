/**
 * The local log of what was written, one line per game: notification id, app id, time, and the
 * cuts appended, separated by tabs. A run skips the games a line already has for its
 * notification, so running a notification again, e.g. after a failure part way, never appends
 * twice.
 */

function key(notificationId: string, appId: number): string {
    return `${notificationId}\t${appId}`;
}

/** The app ids each notification has written, as `isApplied` asks. */
export function parseAppliedLog(text: string): Set<string> {
    const applied = new Set<string>();
    for (const line of text.split(/\r?\n/)) {
        const [notificationId, appId] = line.split('\t');
        if (notificationId && appId) {
            applied.add(key(notificationId, Number(appId)));
        }
    }
    return applied;
}

export function isApplied(applied: ReadonlySet<string>, notificationId: string, appId: number): boolean {
    return applied.has(key(notificationId, appId));
}

/** The line to append to the log after writing `cuts` for `appId`, with its line break. */
export function appliedLogLine(notificationId: string, appId: number, time: Date, cuts: string): string {
    return `${key(notificationId, appId)}\t${time.toISOString()}\t${cuts}\n`;
}
