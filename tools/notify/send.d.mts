export interface Vapid { publicKey: string; privateKey: string; subject: string }
export interface Device { id: string; endpoint: string; p256dh: string; auth: string; created_at: string; name?: string }
export interface Message { title: string; body: string; tag: string; path: string }
export interface PushConfig { vapid?: Vapid; devices?: Device[] }

export function encrypt(plaintext: string, p256dh: string, auth: string, opts?: { asPrivate?: string; salt?: string }): Buffer;
export function vapidAuth(endpoint: string, vapid: Vapid, now?: number): string;
export function sendPush(device: Device, message: Message, vapid: Vapid, fetchImpl?: typeof fetch): Promise<number>;
export function vnToday(now?: number): string;
export function parseCsv(text: string): Record<string, string>[];
export function buildDigest(calendarCsv: string, categoriesCsv: string | undefined, date: string): Message | null;
export const WELCOME: Message;
export function plan(mode: string, cfg: PushConfig | null, files: { calendar?: string; categories?: string }, now?: number): { targets: Device[]; message: Message } | null;
