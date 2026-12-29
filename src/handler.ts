import * as discord from 'discord.js';
import * as utils from './utils';
import * as reminders from './remindercommands';
import * as meta from './metacommands';
import * as events from './events';
import * as data from './data';
import { setInterval } from 'timers';
import moment = require("moment-timezone");
import { isAsleep } from "./data";

type CommandFunction = (message: discord.Message, args?: string[]) => void | Promise<void>;

const commandList: { [name: string]: CommandFunction } = { ...reminders, ...meta};
const checkBatteryIntervalMs = utils.hours(1);
const checkDaytimeIntervalMs = utils.hours(7);

export function handleCommand(message: discord.Message): void {
    const content = message.content.match(/(?:\n)?[^\s]*/g).filter(item => item !== ""); // splits by space and newline, preserves newlines
    const name = content?.[0].slice(1, content[0].length)?.toLowerCase();
    const args = content?.splice(1, content.length) ?? [];

    if (name != null && commandList[name]) {
        if (isAsleep() && name !== "logs" && name !== "sleep") {
            utils.log("ignoring command as we're asleep.");
            return;
        }

        utils.log(`command ['${name}'] args [${args.map(arg => `'${arg}'`).join(", ").replace(/\n/g, "\\n")}]`);
        commandList[name](message, args);
    }
}

export function handleEvents(): void {
    announceReminders();
    setInterval(() => checkBattery(), checkBatteryIntervalMs);
    setInterval(() => checkDaytime(), checkDaytimeIntervalMs);
}

export async function announceReminders(): Promise<void> {
    if (isAsleep()) {
        utils.log("ignoring reminder announcements as we're asleep.");
        return;
    }
    
    utils.log("announcing pending reminders...");
    await events.announceReminders();

    const nextReminder = getNextReminder();
    if (nextReminder != null) {
        utils.log(`...next reminder ${nextReminder.id} is on ${moment(nextReminder.timestamp).tz(data.getTimezone()).format("dddd, MMMM Do YYYY, HH:mm:ss")}!`);
        data.setNextReminderTimeout(
            setTimeout(() => announceReminders(), Math.max(0, nextReminder.timestamp - moment().tz(data.getTimezone()).valueOf())),
            nextReminder.timestamp
        );
    } else {
        utils.log("...there are no more reminders to announce.");
        data.setNextReminderTimeout();
    }
}

function getNextReminder(): data.Reminder | null {
    const reminders = data.getReminders();
    if (!reminders || Object.values(reminders).length === 0) {
        return null;
    }

    let timestamp = Number.MAX_VALUE, reminder = null;
    for (const key in reminders) {
        if (reminders[key].timestamp < timestamp) {
            timestamp = reminders[key].timestamp;
            reminder = reminders[key];
        }
    }
    return reminder;
}

function checkBattery(): void {
    if (isAsleep()) {
        utils.log("ignoring battery as we're asleep.");
        return;
    }

    utils.log("periodic battery check");
    events.checkBattery();
}

function checkDaytime(): void {
    if (isAsleep()) {
        utils.log("ignoring daytime as we're asleep.");
        return;
    }

    utils.log("periodic daytime check");
    events.checkDaytime();
}