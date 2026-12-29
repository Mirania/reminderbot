import * as db from './firebase-module';
import * as rot from './rotcrypt';
import * as discord from 'discord.js';

export type AnnouncedReminder = {
    id: number, // unique id of the reminder
    text: string, // reminder message
    meta?: {
        origin: string, // the user message that originated this reminder
        when: number, // unix time (ms) of reminder creation
        tz: string // timezone used for reminder creation
        announcement: string // the announcement message by the bot
        target: number,// unix time (ms) of reminder announcement
        targetTz: string  // timezone used for reminder announcement
    }
};

export type Reminder = {
    id: number, // unique id of the reminder
    text: string, // reminder message
    isPeriodic: boolean, // periodic? if yes, should renew once announced
    timestamp: number, // unix time (ms) of target date
    authorId: string, // user to be pinged
    channelId: string, // destination channel
    times?: number, // limits the renewal of periodic reminders
    rawTime?: string, // used for periodic reminders
    timeValues?: { [unit: string]: number }, // used to renew a periodic reminder
    debug: string, // debug string for easier reading when looking at the database
    meta?: {
        origin: string, // the user message that originated this reminder
        when: number, // unix time (ms) of reminder creation
        tz: string // timezone used for reminder creation
    }
};

export type Secrets = {
    readonly COMMAND_PREFIX: string;
    readonly BOT_ID: string;
    readonly BOT_TOKEN: string;
    readonly BOT_PERMS: string;
    readonly OWNER_IDS: string[];
    readonly OWNER_TIMEZONE: string;
    readonly REMINDER_ROLE: string;
    readonly HOUR_RATE: string;
};

export type Daytime = {
    sunrise: string,
    sunset: string,
    length: string
};

export type Session = {
    bot: discord.Client,
    processId: string,
    loginTimestamp: moment.Moment,
    state: "not_ready" | "active" | "sleeping",
    onReminderCreatedOrDeletedCallback: () => void | Promise<void>;
    nextReminderTimeout?: ReturnType<typeof setTimeout>,
    nextReminderTimestamp?: number
};

// session data, not persisted
let session: Partial<Session> = {
    state: "not_ready"
};

let reminders: { [key: string]: Reminder } = {};
let latestReminders: AnnouncedReminder[] = [];
let secrets: Secrets;

let latestId: number = -1;
const maxId: number = 999;
const maxLatestRemindersLength = 20;

let timezone: string;
let preferredChannel: string;

let silenceTimestamp: number;

const logHistory: string[] = [];
const logHistorySize = 15;

export async function init(): Promise<void> {
    db.connect(process.env.FIREBASE_CREDENTIALS || require("../firebase-credentials.json"), process.env.FIREBASE_URL);
    await loadImmediate();
}

export function initSession(sessionData: Session) {
    if (session.state === "not_ready") {
        session = sessionData;
    }
}

/**
 * Refreshes and loads everything.
 */
export async function loadImmediate(): Promise<void> {
    const rawSecrets: any = await db.get("env/reminderbot");
    secrets = {
        COMMAND_PREFIX: rawSecrets.COMMAND_PREFIX,
        BOT_ID: rot.decrypt(rawSecrets.BOT_ID, rawSecrets.ROT),
        BOT_TOKEN: rot.decrypt(rawSecrets.BOT_TOKEN, rawSecrets.ROT),
        BOT_PERMS: rawSecrets.BOT_PERMS,
        OWNER_IDS: rot.decrypt(rawSecrets.OWNER_IDS, rawSecrets.ROT).split(","),
        OWNER_TIMEZONE: rawSecrets.OWNER_TIMEZONE,
        REMINDER_ROLE: rawSecrets.REMINDER_ROLE,
        HOUR_RATE: rawSecrets.HOUR_RATE
    };

    reminders = await db.get("reminders/") ?? {};
    latestReminders = await db.get("reminderconfig/latest") ?? [];
    timezone = await db.get("reminderconfig/timezone") ?? secrets.OWNER_TIMEZONE;
    preferredChannel = await db.get("reminderconfig/channel");
    silenceTimestamp = await db.get("reminderconfig/silence");
}

/**
 * Saves everything.
 */
export async function saveImmediate(): Promise<void> {
    await db.post("reminders/", reminders);
}

export async function updateReminder(key: string, reminderFields: Partial<Reminder>): Promise<void> {
    return await db.update(`reminders/${key}`, reminderFields);
}

export async function saveReminder(reminder: Reminder): Promise<string> {
    return await db.push("reminders/", reminder);
}

export async function saveReminders(reminders: { [key: string]: Reminder }): Promise<void> {
    await db.post("reminders/", reminders);
}

/**
 * Deletes the reminder in the cache and database.
 */
export async function deleteReminder(key: string | null | undefined): Promise<void> {
    if (!key) return;
    await db.remove(`reminders/${key}`);
    delete reminders[key];
    session.onReminderCreatedOrDeletedCallback();
}

export function getReminders(): { [key: string]: Reminder } {
    return reminders;
}

/**
 * Adds the reminder to the cache and database.
 */
export async function setReminder(reminder: Reminder): Promise<void> {
    reminders[await saveReminder(reminder)] = reminder;
    session.onReminderCreatedOrDeletedCallback();
}

export async function setReminderMessageAsAnnounced(reminder: AnnouncedReminder): Promise<void> {
    latestReminders.push(reminder);
    while (latestReminders.length > maxLatestRemindersLength) {
        latestReminders.shift();
    }
    await db.post("reminderconfig/latest", latestReminders);
}

export function getReminderKeyById(id: number | null): string | undefined {
    if (id == null) return undefined;

    for (const key in reminders) {
        if (reminders[key].id === id) {
            return key;
        }
    }
    
    return undefined;
}

export function getLatestAnnouncedReminders(): AnnouncedReminder[] {
    return latestReminders;
}

export function getAnnouncedReminderMessage(id: number | null): AnnouncedReminder | undefined {
    let found = id != null ? latestReminders.find(r => r.id === id) : latestReminders[latestReminders.length - 1];

    // legacy migration of field 'message' to 'text'
    if (found) {
        found.text = found.text ?? (found as any).message;
    }

    return found;
}

export function getUnannouncedReminderMessage(id: number | null): Reminder | undefined {
    if (id == null) return undefined;
    return Object.values(reminders).find(r => r.id === id);
}

export function mockSecrets(mock: any) {
    secrets = mock;
}

export function getSecrets(): Secrets {
    return secrets;
}

export async function setTimezone(tz: string): Promise<void> {
    timezone = tz;
    await db.post("reminderconfig/timezone", tz);
}

export function getTimezone(): string {
    return timezone;
}

export async function setPreferredChannel(channel: string | null | undefined): Promise<void> {
    preferredChannel = channel;
    await db.post("reminderconfig/channel", channel ?? null);
}

export function getPreferredChannel(): string | null {
    return preferredChannel;
}

export async function setSilenceTimestamp(timestamp: number): Promise<void> {
    silenceTimestamp = timestamp;
    await db.post("reminderconfig/silence", timestamp);
}

export function getSilenceTimestamp(): number | null {
    return silenceTimestamp;
}

export function appendToLogHistory(line: string): void {
    if (logHistory.length > logHistorySize) logHistory.shift();
    logHistory.push(line);
}

export function getLogHistory(): string[] {
    return logHistory;
}

export async function saveDaytimeHistory(history: { [date: string]: Daytime }): Promise<void> {
    await db.post("daytime/", history);
}

export async function getDaytimeHistory(): Promise<{ [date: string]: Daytime }> {
    return await db.get("daytime/") ?? {};
}

export async function generateId(): Promise<number> {
    do {
        latestId = (++latestId) % (maxId + 1);
    } while (getAnnouncedReminderMessage(latestId) != null || getUnannouncedReminderMessage(latestId) != null);
    await db.post("reminderconfig/latestId", latestId);
    return latestId;
}

export function getLatestId(): number {
    return latestId;
}

export function maxReminderLength(): number {
    return 1750;
}

export function self(): discord.Client {
    return session.bot;
}

export function processId(): string {
    return session.processId;
}

export function toggleSleep() {
    switch (session.state) {
        case "active": session.state = "sleeping"; setNextReminderTimeout(); break;
        case "sleeping": session.state = "active"; session.onReminderCreatedOrDeletedCallback(); break;
    }
}

export function isReady() {
    return session.state !== "not_ready";
}

export function isAsleep() {
    return session.state === "sleeping";
}

export function loginTimestamp(): moment.Moment {
    return session.loginTimestamp;
}

export function setNextReminderTimeout(): void;
export function setNextReminderTimeout(timeout: ReturnType<typeof setTimeout>, timestamp: number): void;
export function setNextReminderTimeout(timeout?: ReturnType<typeof setTimeout>, timestamp?: number): void {
    if (session.nextReminderTimeout) {
        clearTimeout(session.nextReminderTimeout);
    }
    session.nextReminderTimeout = timeout;
    session.nextReminderTimestamp = timestamp;
}

export function getNextReminderTimestamp() {
    return session.nextReminderTimestamp;
}
