/** How long a message stays unless it reports a failure, which stays until clicked (as in userscript-sheet). */
const messageLifetimeMs = 60_000;

/**
 * A message box fixed at the page's bottom right, clear of ITAD's header and the rule beside the
 * Waitlist button. Clicking it closes it.
 */
export class MessageBox {
    private readonly box: HTMLDivElement;
    private hideTimer: ReturnType<typeof setTimeout> | undefined;

    constructor(document: Document) {
        this.box = document.createElement('div');
        this.box.id = 'EkkoItadWaitlistRuleWriter';
        Object.assign(this.box.style, {
            position: 'fixed', right: '16px', bottom: '16px', zIndex: '10000', display: 'none',
            maxWidth: '420px', padding: '8px 12px', whiteSpace: 'pre-line',
            fontSize: '14px', lineHeight: '20px', color: '#fff', background: 'rgba(0, 0, 0, 0.8)', borderRadius: '4px',
            cursor: 'pointer',
        });
        this.box.title = '點一下關閉';
        this.box.addEventListener('click', () => {
            this.show('', false);
        });
        document.body.append(this.box);
    }

    /**
     * @param message `''` hides the box.
     * @param persist Keep the message until clicked instead of hiding it after a minute.
     */
    show(message: string, persist: boolean): void {
        clearTimeout(this.hideTimer);
        this.box.textContent = message;
        this.box.style.display = message ? 'block' : 'none';
        if (message && !persist) {
            this.hideTimer = setTimeout(() => {
                this.show('', false);
            }, messageLifetimeMs);
        }
    }
}
