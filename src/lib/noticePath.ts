/** The screens a notification opens. Anything else is ignored. */
export const safePath = (url: unknown): string | null => (typeof url === 'string' && /^\/(activity|check-in|(item|chats|friend)\/[0-9a-zA-Z-]+)$/.test(url) ? url : null);
