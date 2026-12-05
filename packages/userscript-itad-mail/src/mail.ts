/** Set on a link once it is annotated or skipped, so a rescan passes it by. */
export const doneAttribute = 'data-ekko-itad';

/** The sender of the mails to annotate: ITAD sends from e.g. `specials@isthereanydeal.com`. */
const itadSender = /@isthereanydeal\.com$/i;

/** Gmail's sender name in a mail's heading; its `email` attribute holds the address. */
export const senderSelector = '.gD[email]';

/**
 * Who sent the mail `link` is in, read from the nearest enclosing element that holds a sender,
 * which is the link's own mail even in a conversation of several mails.
 * null when no enclosing element has one, e.g. after Gmail changed its page.
 */
export function mailSender(link: HTMLElement): 'itad' | 'other' | null {
    for (let element = link.parentElement; element; element = element.parentElement) {
        const sender = element.querySelector(senderSelector);
        if (sender) {
            return itadSender.test(sender.getAttribute('email') ?? '') ? 'itad' : 'other';
        }
    }
    return null;
}

/** Shows `content` in parentheses, e.g. ` (W3)`, with `title` on hover. */
export type Show = (content: string | Node[], title?: string) => void;

/** Put an empty annotation right after `after`, and return how to fill it. */
export function createAnnotation(after: HTMLElement): Show {
    const annotation = document.createElement('span');
    Object.assign(annotation.style, { fontSize: '12px', color: '#ffb000' });
    after.after(annotation);
    return (content, title = '') => {
        annotation.replaceChildren(' (', ...(typeof content === 'string' ? [content] : content), ')');
        annotation.title = title;
    };
}
