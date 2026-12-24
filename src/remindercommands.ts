import * as discord from 'discord.js';
import * as utils from './utils';
import * as data from './data';
import moment = require("moment-timezone");
import { loginTimestamp, processId, self } from '.';
import { getBatteryHistory, getBatteryStatus } from './battery';
import { AbsoluteTime, isRelativeTime, parseAbsoluteTime, parseRelativeTime, RelativeTime, isRelativeTimeInputString } from './parsers';
import { nextReminderCheck } from './handler';

type ReminderBuilderSettings = Partial<{
    times: string | null; // announce it how many times? default is 1.
    periodicity: string | null; // interval between renewals of this periodic reminder? default is no interval (= not periodic)
    echoReminder: boolean | null; // echo the reminder's text back to the user? default is false.
}>;

export function help(message: discord.Message, args: string[]): void {
    const bot = self();

    const embed = new discord.MessageEmbed()
        .setAuthor(`~~ You used the ${cmds("help")} command! ~~`, self().user.avatarURL())
        .setColor("#FF0000")
        .setFooter("For more info, ask the bot owner!");

    if (args.length > 0 && (args[0] === "hidden" || args[0] === "h")) {
        embed.setTitle("Here's what I can do!")
            .addField(cmds("check"), "Immediately run a check for reminders to announce.")
            .addField(cmds("load"), "Immediately reload all data from the database.")
            .addField(cmds("save"), "Immediately save all data to the database.")
            .addField(cmds("sleep"), "Make a bot instance pause work without shutting down.")
            .addField(cmds("channel"), "Set which channel pings should be sent in (empty = mirror the reminder's channel).")
            .addField(cmds("backup"), "Generate a backup of current memory.")
            .addField(cmds("invite"), "Generate an invite link.")
            .addField(cmds("logs"), "Show the latest application logs.")
            .addField(cmds("split"), "Split a number proportionally between months.")
            .addField(cmds("conv", "convert"), "Time <-> money conversion.")
            .addField(cmds("drop", "droprate"), "Chance of getting x drops in y kills.");
    } else {
        embed.setTitle(`Here's what I can do! Type \`${cmds("help")} hidden\` for some secret commands.`)
            .addField(cmds("r", "reminder"), "Set a reminder.")
            .addField(cmds("pr", "periodicreminder"), "Set a periodic reminder.")
            .addField(cmds("a", "add", "append"), "Append some text to an already existing reminder.")
            .addField(cmds("d", "delay"), "Snooze a reminder; repeat it at some point in the future.")
            .addField(cmds("m", "merge", "concat"), "Merge multiple reminders into one.")
            .addField(cmds("l", "list"), "List all active reminders.")
            .addField(cmds("c", "clear"), "Remove a periodic reminder.")
            .addField(cmds("t", "tz", "timezone"), "Set the current timezone.")
            .addField(cmds("b", "battery"), "Check phone battery status.")
            .addField(cmds("s", "silent", "silence"), "Silence low battery warnings for a while.")
            .addField(cmds("e", "exists", "i", "info", "meta"), "Information about a reminder.")
            .addField(cmds("k", "kill"), "Kill the current bot instance and restart it.")
            .addField(cmds("p", "ping", "u", "uptime"), "Data about the current bot instance.");
    }

    utils.sendEmbed(message, embed, bot);
}

export const h = help;

function cmds(...cmds: string[]): string {
    return cmds.map(cmd => `${data.getSecrets().COMMAND_PREFIX}${cmd}`).join(" / ");
}

export function uptime(message: discord.Message): void {
    const now = moment().tz(data.getTimezone());
    const pingMs = now.utc().valueOf() - message.createdTimestamp;
    const uptime = utils.getRelativeTimeString(loginTimestamp(), now, true);
    const nextCheck = utils.getRelativeTimeString(now, nextReminderCheck(), true);
    const id = processId();

    const response = `:clock2: This message took \`${pingMs}ms\` to receive.\n` +
        `:mag_right: The bot has been up for \`${uptime}\`.\n` +
        `:books: The next check for reminders is in \`${nextCheck}\`.\n` +
        `:crystal_ball: The bot's personal id is \`${id}\`.`;

    utils.send(message, response, self());
}

export const u = uptime;
export const p = uptime;
export const ping = uptime;

export async function reminder(message: discord.Message, args: string[]): Promise<void> {
    const bot = self();
    const usage = `${utils.usage("reminder", "in/at date message")}\n` +
        "For relative time (in), 'date' should be something like 1d10h20m.\n\n" +
        "For absolute time (at), 'date' should be something like 30/01/2030 00:45. This uses the bot owner timezone.\n" +
        "- Time can be omitted - default will be 06:00.\n" +
        "- Year can also be omitted - default will be the current year.\n" +
        "- Day/month/year can be also be written as sun, sunday, mon, monday, today... this means the next sunday/monday/etc.\n" +
        "- You can make something relative to a certain day, like tue+2w or dec-1d. Units used must not be smaller than a day.\n" +
        "- Finally, `in` and `at` can be omitted - I'll try to guess which one you mean.";

    if (args.length < 2) {
        utils.send(message, `To set a reminder, you can type:\n${usage}`, bot);
        return;
    }

    const settings: ReminderBuilderSettings = {};

    if (!(await inferAndBuildReminder(message, args, settings))) {
        utils.send(message, `To set a reminder, you can type:\n${usage}`, bot);
    } 
}

export const r = reminder;

export async function periodicreminder(message: discord.Message, args: string[]): Promise<void> {
    const bot = self();
    const usage = `${utils.usage("periodicreminder", "times in/at date repeat periodicity message")}\n` +
        "The 'times' is **optional** (not provided = renew the reminder forever) and should be something like 8 or 15x.\n" +
        "The 'date' should be something like 1d10h20m or 01/01/2025 01:00. See the 'reminder' command for more examples.\n" +
        "'repeat' is a keyword you should directly include after the date.\n" +
        "The 'periodicity' should be a relative time like 1d10h20m.\n" +
        "Finally, `in` and `at` can be omitted - I'll try to guess which one you mean.";

    const repeatArgIndex = args.findIndex(arg => arg === "repeat");

    if (args.length < 4 || repeatArgIndex === -1) {
        utils.send(message, `Missing arguments... To set a reminder, you can type:\n${usage}`, bot);
        return;
    }

    const times = /^\d+(x)?$/.test(args[0]) ? args[0] : null;
    const dateArgStartIndex = times ? 1 : 0;
    const dateArgs = args.slice(dateArgStartIndex, repeatArgIndex);
    const periodicity = args[repeatArgIndex + 1];
    const text = args.slice(repeatArgIndex + 2);

    if (dateArgs.length < 1 || !periodicity || text.length < 1) {
        utils.send(message, `Missing arguments... To set a reminder, you can type:\n${usage}`, bot);
        return;
    }

    const settings: ReminderBuilderSettings = {
        times,
        periodicity,
        echoReminder: false
    };

    if (!(await inferAndBuildReminder(message, [...dateArgs, ...text], settings))) {
        utils.send(message, `To set a reminder, you can type:\n${usage}`, bot);
    }
}

export const pr = periodicreminder;

export async function delay(message: discord.Message, args: string[]): Promise<void> {
    const bot = self();
    const usage = `${utils.usage("delay", "reminder in/at date")}\n` +
        "The 'reminder' is the id of the reminder to delay, like 1234 1d10h20m. If not supplied, I'll delay the latest announced reminder.\n" +
        "The 'date' should be something like 1d10h20m or 01/01/2025 01:00.\n" +
        "Finally, `in` and `at` can be omitted - I'll try to guess which one you mean.";

    const targetIdIndex = args[0] === "in" || args[0] === "at" ? 1 : 0;
    const targetId: number | null = (args.length > targetIdIndex && /^[0-9]+$/.test(args[targetIdIndex])) ? parseInt(args[targetIdIndex]) : null;

    if (args.length < (targetId != null ? targetIdIndex + 2 : targetIdIndex + 1)) {
        utils.send(message, `To delay a reminder, you can type:\n${usage}`, bot);
        return;
    }

    const toDelay = data.getAnnouncedReminderMessage(targetId) ?? data.getUnannouncedReminderMessage(targetId);

    if (!toDelay) {
        utils.send(message, "There is no such reminder to delay.", bot);
        return;
    }

    const settings: ReminderBuilderSettings = {
        echoReminder: true
    };

    const dateArgs = targetId != null ? args.slice(1) : args;

    if (!(await inferAndBuildReminder(message, [...dateArgs, toDelay.text], settings))) {
        utils.send(message, `To set a reminder, you can type:\n${usage}`, bot);
    }
}

export const d = delay;

export async function merge(message: discord.Message, args: string[]): Promise<void> {
    const bot = self();
    const usage = `${utils.usage("merge", "reminder1 reminder2 reminder3 reminderX... in/at date")}\n` +
        "The 'date' should be something like 1d10h20m or 01/01/2025 01:00.\n" +
        "Specify the ids of all the reminders you would like to merge into a single one.\n" +
        "Finally, `in` and `at` can be omitted - I'll try to guess which one you mean.";

    const targetIds: number[] = [];
    for (const arg of args) {
        if (!/^[0-9]+$/.test(arg)) {
            break;
        }
        targetIds.push(parseInt(arg));
    }

    if (args.length < 2 || targetIds.length < 2) {
        utils.send(message, `To merge reminders, you can type:\n${usage}`, bot);
        return;
    }
    
    const targets = targetIds.map(id => data.getAnnouncedReminderMessage(id) ?? data.getUnannouncedReminderMessage(id) ?? { id, text: null });
    const notFound = targets.filter(t => !t.text);

    if (notFound.length > 0) {
        utils.send(message, `There are no such reminders to delay: ${notFound.map(t => `\`${t.id}\``).join(", ")}`, bot);
        return;
    }

    const mergedMessage = targets.map(t => t.text).join("\n┕ ");
    const settings: ReminderBuilderSettings = {
        echoReminder: true
    };

    const dateArgs = args.slice(targets.length);
    if (!(await inferAndBuildReminder(message, [...dateArgs, mergedMessage], settings))) {
        await utils.send(message, `To set a reminder, you can type:\n${usage}`, bot);
    }

    // now delete the original reminders that we just merged into one
    await Promise.all(targetIds.map(id => data.deleteReminder(data.getReminderKeyById(id))));
}

export const m = merge;
export const concat = merge;

export function append(message: discord.Message, args: string[]): void {
    const bot = self();
    if (args.length < 2) {
        const usage = `${utils.usage("append", "id text to append")}\n` +
            "The 'id' should be a number; it should be the id of some reminder.\n" +
            `Use ${data.getSecrets().COMMAND_PREFIX}list to check all ids.`;
        utils.send(message, `To append to a reminder, you can type:\n${usage}`, bot);
        return;
    }

    const reminders = data.getReminders();
    const targetKey = data.getReminderKeyById(Number(args[0]));

    if (!targetKey) {
        utils.send(message, `Did not find a reminder with that id. Use ${data.getSecrets().COMMAND_PREFIX}list to check all ids.`, bot);
        return;
    }

    const updatedReminder = reminders[targetKey];
    const now = moment().tz(data.getTimezone());
    const next = moment.tz(updatedReminder.timestamp, data.getTimezone());
    const relativeTime = utils.getRelativeTimeString(now, next);

    updatedReminder.text += `\n┕ ${args.slice(1).join(" ")}`;
    data.updateReminder(targetKey, { text: updatedReminder.text });
    utils.send(message, `Updated the reminder '${updatedReminder.text.replace(/\n/g, " ")}' which will happen on ${next.format("dddd, MMMM Do YYYY, HH:mm")} \`(in ${relativeTime})\`!`, bot);
}

export const a = append;
export const add = append;

export async function list(message: discord.Message, args: string[]): Promise<void> {
    const bot = self();

    if (args.length > 0 && isNaN(parseInt(args[0]))) {
        const usage = `${utils.usage("list", "page")}\n` +
            "The 'page', if provided, should be a number.";
        utils.send(message, `To list your reminders, you can type:\n${usage}`, bot);
        return;
    }

    const reminders = data.getReminders();
    const periodic: data.Reminder[] = [];
    const nonperiodic: data.Reminder[] = [];
    const requestedPage: number = args[0] != null ? parseInt(args[0]) : 1;

    for (const key in reminders) {
        reminders[key].isPeriodic ? periodic.push(reminders[key]) : nonperiodic.push(reminders[key]);
    }

    if (periodic.length === 0 && nonperiodic.length === 0) {
        utils.send(message, "There are no reminders.", bot);
        return;
    }

    const now = moment().tz(data.getTimezone());

    const categories: { name: string, ends?: moment.Moment, npAnnounced?: boolean, pAnnounced?: boolean }[] = [
        { name: "Today", ends: moment(now).add(1, "day").set("hour", 0).set("minute", 0) },
        { name: "Tomorrow", ends: moment(now).add(2, "days").set("hour", 0).set("minute", 0) },
        { name: "This week", ends: moment(now).add(1, "week").set("hour", 0).set("minute", 0) },
        { name: "This month", ends: moment(now).add(1, "month").set("hour", 0).set("minute", 0) },
        { name: "This year", ends: moment(now).add(1, "year").set("hour", 0).set("minute", 0) },
        { name: "Later" }
    ];

    let npMsgText: string[] = [];
    if (nonperiodic.length > 0) {
        nonperiodic.sort((r1, r2) => r1.timestamp - r2.timestamp);
        nonperiodic.forEach(np => {
            const next = moment.tz(np.timestamp, data.getTimezone());
            const relativeTime = utils.getRelativeTimeString(now, next);
            const category = categories.find(cat => !cat.ends || cat.ends.isAfter(next));
            if (category && !category.npAnnounced) {
                category.npAnnounced = true;
                npMsgText.push(`============== ${category.name} ==============\n`);
            }
            npMsgText.push(`➜ \`${np.id}\`: '${np.text.replace(/\n/g, " ")}' at ${next.format("dddd, MMMM Do YYYY, HH:mm")} \`(in ${relativeTime})\`\n`);
        });
    }

    let pMsgText: string[] = [];
    if (periodic.length > 0) {
        periodic.sort((r1, r2) => r1.timestamp - r2.timestamp);
        periodic.forEach(p => {
            const next = moment.tz(p.timestamp, data.getTimezone());
            const relativeTime = utils.getRelativeTimeString(now, next);
            const category = categories.find(cat => !cat.ends || cat.ends.isAfter(next));
            if (category && !category.pAnnounced) {
                category.pAnnounced = true;
                pMsgText.push(`============== ${category.name} ==============\n`);
            }
            const times = (p.times != null && p.times > 0) ? `, with **${p.times}x** ${p.times === 1 ? 'ping' : 'pings'} to go` : '';
            pMsgText.push(`➜ \`${p.id}\`: '${p.text.replace(/\n/g, " ")}' every **${p.rawTime}**${times} \`(next up in ${relativeTime})\`\n`);
        });
    }

    if (npMsgText.length > 0) {
        const pages = paginate(npMsgText);
        const targetPage = utils.clamp(1, requestedPage, pages.length);

        let paginatedText = `**Non-periodic reminders${pages.length > 1 ? ` (${targetPage}/${pages.length})` : ""}:**\n`;
        paginatedText += pages[targetPage - 1];

        await utils.send(message, paginatedText, bot);
    }
    if (pMsgText.length > 0) {
        const pages = paginate(pMsgText);
        const targetPage = utils.clamp(1, requestedPage, pages.length);

        let paginatedText = `­\n**Periodic reminders${pages.length > 1 ? ` (${targetPage}/${pages.length})` : ""}:**\n`;
        paginatedText += pages[targetPage - 1];

        await utils.send(message, paginatedText, bot);
    }
}

export const l = list;

function paginate(lines: string[]) {
    let startLine = 0, charsSeen = 0;
    const pages: string[] = [];

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i].length > 1950 ? `${lines[i].slice(0, 1940)} (...)` : lines[i];

        if (charsSeen + line.length > 1950) {
            pages.push(lines.slice(startLine, i).join(""));
            startLine = i;
            charsSeen = 0;
        }
        charsSeen += line.length;

        if (i === lines.length - 1) {
            pages.push(lines.slice(startLine, lines.length).join(""));
        }
    }

    return pages;
}

export function clear(message: discord.Message, args: string[]): void {
    const bot = self();
    if (args.length < 1) {
        const usage = `${utils.usage("clear", "id")}\n` +
            "The 'id' should be a number; it should be the id of some reminder.\n" +
            `Use ${data.getSecrets().COMMAND_PREFIX}list to check all ids.`;

        utils.send(message, `To clear a reminder, you can type:\n${usage}`, bot);
        return;
    }

    const reminders = data.getReminders();
    const targetKey = data.getReminderKeyById(Number(args[0]));

    if (!targetKey) {
        utils.send(message, `Did not find a reminder with that id. Use ${data.getSecrets().COMMAND_PREFIX}list to check all ids.`, bot);
        return;
    }

    const deletedReminder = reminders[targetKey];
    const now = moment().tz(data.getTimezone());
    const next = moment.tz(deletedReminder.timestamp, data.getTimezone());
    const relativeTime = utils.getRelativeTimeString(now, next);

    data.deleteReminder(targetKey);
    utils.send(message, `Deleted the reminder '${deletedReminder.text.replace(/\n/g, " ")}' which would've happened on ${next.format("dddd, MMMM Do YYYY, HH:mm")} \`(in ${relativeTime})\`!`, bot);
}

export const c = clear;

export async function battery(message: discord.Message): Promise<void> {
    const bot = self();
    try {
        const status = await getBatteryStatus(false);
        const history = getBatteryHistory();

        let listedHistory = `:hourglass: Battery history:\n`;
        if (history.length === 0) {
            listedHistory += "• None!";
        } else {
            const now = moment().tz(data.getTimezone());
            listedHistory += history.map(h => `• **${h.percentage}%** \`${utils.getRelativeTimeString(h.timestamp, now)} ago\``).join("\n");
        }

        utils.send(message, `The battery is currently at **${status.percentage}%** and is${status.isCharging ? " " : " **not** "}charging.\n\n${listedHistory}`, bot);
    } catch (e) {
        utils.send(message, `\`\`\`${e}\`\`\``, bot);
    }
}

export const b = battery;

export async function kill(message: discord.Message): Promise<void> {
    const bot = self();
    try {
        await utils.send(message, "Restarting...", bot);
        process.exit(1000);
    } catch (e) {
        utils.send(message, `\`\`\`${e}\`\`\``, bot);
    }
}

export const k = kill;

export async function timezone(message: discord.Message, args: string[]): Promise<void> {
    const bot = self();
    const usage = `${utils.usage("timezone", "the timezone name")}\n` +
        "The name can contain multiple words and doesn't need to perfectly match a Moment timezone.\n" +
        "If there is no direct match, I'll try to infer a timezone with a similar name.";

    if (args.length < 1) {
        const current = `The current timezone is \`${data.getTimezone()}\`.\n` +
            `The time there is ${moment.tz(data.getTimezone()).format("dddd, MMMM Do YYYY, HH:mm")}.`

        utils.send(message, `${current}\n\nTo set a timezone, you can type:\n${usage}`, bot);
        return;
    }

    const query = args.join("_").toLowerCase();
    const matches = utils.allTimezones().filter(tz => tz.toLowerCase().includes(query));

    if (matches.length === 0) {
        utils.send(message, "Could not find or partial match a timezone with that name.", bot);
        return;
    }

    await data.setTimezone(matches[0]);

    let response = `Set your timezone to \`${data.getTimezone()}\`.\nThe time there is ${moment.tz(data.getTimezone()).format("dddd, MMMM Do YYYY, HH:mm")}.`;
    if (matches.length > 1) response += `\n\nOther partial matches: ${matches.slice(1, 10).map(tz => `\`${tz}\``).join(", ")}`;
    utils.send(message, response, bot);
}

export const t = timezone;
export const tz = timezone;

export async function info(message: discord.Message, args: string[]): Promise<void> {
    const bot = self();
    const usage = `${utils.usage("info", "123")}\n` +
        "Just use the id of a reminder.";

    if (args.length < 1) {
        utils.send(message, `To see a reminder's info, you can type:\n${usage}`, bot);
        return;
    }

    const id = Number(args[0]);

    if (isNaN(id) || !isFinite(id)) {
        utils.send(message, `The id '${args[0]}' is invalid. To see a reminder's info, you can type:\n${usage}`, bot);
        return;
    }

    const now = moment().tz(data.getTimezone());
    let response: string;

    if (data.getUnannouncedReminderMessage(id) != null) {
        const reminder: data.Reminder = data.getUnannouncedReminderMessage(id);
        response = `\\~\\~ Reminder \`${id}\` \\~\\~\n\n`;
        response += `**:mag_right: Type** — ${reminder.isPeriodic ? `Periodic reminder (${reminder.times ? `${reminder.times}x, every ${reminder.rawTime}` : reminder.rawTime})` : "Reminder"}\n`;
        if (reminder.meta) {
            response += `**:calendar_spiral: Created** — ${printReminderMetaTime(reminder.meta.when, reminder.meta.tz, now, reminder.meta.origin)}\n`;
        } else {
            response += `**:calendar_spiral: Created** — \`--\`\n`;
        }
        response += `**:pencil: Message** — ${printReminderMetaText(reminder.text)}\n`;
        response += `**:dart: Target** — ${printReminderMetaTime(reminder.timestamp, data.getTimezone(), now)}`;
    } else if (data.getAnnouncedReminderMessage(id) != null) {
        const reminder: data.AnnouncedReminder = data.getAnnouncedReminderMessage(id);
        response = `\\~\\~ Reminder \`${id}\` \\~\\~\n\n`;
        response += `**:mag_right: Type** — Already announced :clock2:\n`;
        if (reminder.meta) {
            response += `**:calendar_spiral: Created** — ${printReminderMetaTime(reminder.meta.when, reminder.meta.tz, now, reminder.meta.origin)}\n`;
        } else {
            response += `**:calendar_spiral: Created** — \`--\`\n`;
        }
        response += `**:pencil: Message** — ${printReminderMetaText(reminder.text)}\n`;
        if (reminder.meta) {
            response += `**:dart: Target** — ${printReminderMetaTime(reminder.meta.target, reminder.meta.targetTz, now, reminder.meta.announcement)}`;
        } else {
            response += `**:dart: Target** — \`--\`\n`;
        }
    } else {
        response = "There is no such reminder!";
    }
    utils.send(message, response, bot);
}

export const e = info;
export const exists = info;
export const i = info;
export const meta = info;

function printReminderMetaTime(timestamp: number, timestampTz: string, now: moment.Moment, messageUrl?: string) {
    const date = moment(timestamp).tz(timestampTz);
    const absoluteTimeString = date.format("dddd, MMMM Do YYYY, HH:mm");
    if (messageUrl) {
        const relativeTime = utils.getRelativeTimeString(date, now);
        return `${messageUrl} on ${absoluteTimeString} of **${timestampTz}** \`(${relativeTime} ago)\``;
    } else {
        const relativeTime = utils.getRelativeTimeString(now, date);
        return `${absoluteTimeString} of **${timestampTz}** \`(in ${relativeTime})\``;
    }
}

function printReminderMetaText(text: string) {
    return (text.length >= 250 ? `${text.slice(0, 250)}(...)` : text).replace(/\n/g, " ");
}

export async function silence(message: discord.Message, args: string[]): Promise<void> {
    const bot = self();
    const usage = `${utils.usage("silence", "date")}\n` +
        "The 'date' should be something like 1d10h20m.\n\n" +
        "This will make low battery warnings stop for that amount of time.";

    if (args.length < 1) {
        utils.send(message, `To silence low battery warnings, you can type:\n${usage}`, bot);
        return;
    }

    const parsedDate = inferAndParseTime(args);
    if (!parsedDate.valid) {
        if (isRelativeTime(parsedDate)) {
            await utils.send(message, `The time \`${args[0]}\` seems to be invalid. Try something like:\n${usage}`, bot);
        } else {
            const argsUsed = args.slice(0, parsedDate.argsUsed).join(" ");
            if (parsedDate.isRelativeTimeExtensionTooShort) {
                await utils.send(message, `The relative time extension in \`${argsUsed}\` must not use units smaller than a day!`, bot);
            } else {
                await utils.send(message, `The time \`${argsUsed}\` seems to be invalid. Try something like:\n${usage}`, bot);
            }
        }
        return;
    }

    const dateUtc = moment(parsedDate.date).utc().valueOf();
    await data.setSilenceTimestamp(dateUtc);
    utils.send(message, `Will silence all low battery warnings that would've happened until ${parsedDate.date.format("dddd, MMMM Do YYYY, HH:mm")}.`, bot);
}

export const s = silence;
export const silent = silence;

function inferAndParseTime(args: string[]): RelativeTime | AbsoluteTime {
    try {
        const now = moment().tz(data.getTimezone());
        if (args[0] === "in") {
            return parseRelativeTime(now, args[1], data.getTimezone());
        } else if (args[0] === "at") {
            return parseAbsoluteTime(args.slice(1), now, data.getTimezone());
        } else if (args[0] != null && args[0] !== "") {
            if (isRelativeTimeInputString(args[0])) {
                utils.log(`Based on '${args[0]}', assuming this is a relative time.`);
                return parseRelativeTime(now, args[0], data.getTimezone());
            } else {
                utils.log(`Based on '${args[0]}', assuming this is an absolute time.`);
                return parseAbsoluteTime(args.slice(1), now, data.getTimezone());
            }
        } else {
            utils.log(`Based on '${args[0]}', I could not infer the type of reminder at all.`);
            return { valid: false };
        }
    } catch (e) {
        utils.log("Failed to infer and parse a time: " + e);
        return { valid: false };
    }
}

async function inferAndBuildReminder(message: discord.Message, args: string[], settings: ReminderBuilderSettings): Promise<boolean> {
    try {
        if (args[0] === "in") {
            await buildRelativeTimeReminder(message, args.slice(1), settings);
            return true;
        } else if (args[0] === "at") {
            await buildAbsoluteTimeReminder(message, args.slice(1), settings);
            return true;
        } else if (args[0] != null && args[0] !== "") {
            if (isRelativeTimeInputString(args[0])) {
                utils.log(`Based on '${args[0]}', assuming this is a relative time.`);
                await buildRelativeTimeReminder(message, args, settings);
                return true;
            } else {
                utils.log(`Based on '${args[0]}', assuming this is an absolute time.`);
                await buildAbsoluteTimeReminder(message, args, settings);
                return true;
            }
        } else {
            utils.log(`Based on '${args[0]}', I could not infer the type of reminder at all.`);
            return false;
        }
    } catch (e) {
        utils.log("Failed to infer and build a reminder: " + e);
        return false;
    }
}

async function buildRelativeTimeReminder(message: discord.Message, args: string[], settings: ReminderBuilderSettings): Promise<void> {
    const bot = self();

    if (!message.guild) {
        await utils.send(message, "Please use this command in a server instead.", bot);
        return;
    }

    const usage = `${utils.usage("reminder", "in 1d10h20m It is time!")}\n` +
        "This would make me ping you saying \"It is time!\" in 1 day, 10 hours and 20 minutes from now.\n" +
        "You can use the units `year/y`, `month/mo`, `week/w`, `day/d`, `hour/h`, and `minute/m`.\n" +
        "You can also omit the `in`. If your input is correct I'll still know what to do.";

    if (args.length < 2) {
        await utils.send(message, `Missing arguments... To set a reminder, you can type:\n${usage}`, bot);
        return;
    }

    const isPeriodic = settings.periodicity != null;
    const now = moment().tz(data.getTimezone()), nowUtc = moment(now).utc().valueOf();
    const parsedDate = parseRelativeTime(now, args[0], data.getTimezone());
    const parsedTimes = (isPeriodic && settings.times) ? parseInt(settings.times) : null;
    const parsedPeriodicity = isPeriodic ? parseRelativeTime(now, settings.periodicity, data.getTimezone()) : null;

    utils.log(`Times = ${parsedTimes}, periodicity = ${parsedPeriodicity}`);

    if (!parsedDate.valid) {
        await utils.send(message, `The time \`${args[0]}\` seems to be invalid. Try something like:\n${usage}`, bot);
        return;
    }

    if (isPeriodic && !parsedPeriodicity.valid) {
        await utils.send(message, `The time \`${settings.periodicity}\` seems to be invalid. Try something like:\n${usage}`, bot);
        return;
    }

    if (isPeriodic && settings.times && (isNaN(parsedTimes) || parsedTimes < 2)) {
        await utils.send(message, `The amount of times \`${parsedTimes}\` that this will be announced is invalid or less than 2.`, bot);
        return;
    }

    const dateUtc = moment(parsedDate.date).utc().valueOf();
    const text = args.slice(1).join(" ");

    if (text.length > data.maxReminderLength()) {
        await utils.send(message, `That message is way too long, \`${text.length}\` characters is more than the maximum of ${data.maxReminderLength()}!`, bot);
        return;
    }

    if (dateUtc - nowUtc < 60 * 1000) {
        await utils.send(message, `1 minute into the future is the earliest you can set a reminder to!`, bot);
        return;
    }

    const id = await data.generateId();

    const absoluteTimeString = parsedDate.date.format("dddd, MMMM Do YYYY, HH:mm");
    const reminder: data.Reminder = {
        isPeriodic,
        text,
        timestamp: dateUtc,
        authorId: message.author.id,
        channelId: message.channel.id,
        id,
        debug: `${absoluteTimeString} ~~~~ ${data.getTimezone()}`,
        meta: {
            origin: message.url,
            when: message.createdTimestamp,
            tz: data.getTimezone()
        }
    };

    if (isPeriodic && parsedPeriodicity.valid) {
        reminder.times = parsedTimes;
        reminder.rawTime = settings.periodicity;
        reminder.timeValues = parsedPeriodicity.timeValues;
    }

    await data.setReminder(reminder);

    const relativeTime = utils.getRelativeTimeString(now, parsedDate.date);
    let response = `Your reminder with id \`${id}\``;
    if (settings.echoReminder) response += ` '${reminder.text.replace(/\n/g, " ")}'`;
    response += ` has been set for ${absoluteTimeString} \`(in ${relativeTime})\``;
    if (isPeriodic) response += ` and will repeat every **${reminder.rawTime}**`;
    if (isPeriodic && settings.times) response += `, with **${parsedTimes}x** ${parsedTimes === 1 ? 'ping' : 'pings'} to go`;
    response += "!";

    await utils.send(message, response, bot);
}

async function buildAbsoluteTimeReminder(message: discord.Message, args: string[], settings: ReminderBuilderSettings): Promise<void> {
    const bot = self();

    if (!message.guild) {
        await utils.send(message, "Please use this command in a server instead.", bot);
        return;
    }

    const usage = `${utils.usage("reminder", "at 31/01/2030 00:45 It is time!")}\n` +
        "This would make me ping you saying \"It is time!\" at exactly that date.\n" +
        "This uses the bot owner's timezone.\n\n" +
        "Alternatively you could omit the 00:45 - the default time will be 06:00.\n" +
        "You could also omit the 2030 - the default year will be the current one.\n" +
        "Instead of 31/01/2030 you could also use sun, sunday, mon, monday... this means the next sunday/monday/etc.\n" +
        "You can make something relative to a certain day, like tue+2w or dec-1d. Units used must not be smaller than a day.\n" +
        "You can also omit the `at`. If your input is correct I'll still know what to do.";

    if (args.length < 2) {
        await utils.send(message, `Missing arguments... To set a reminder, you can type:\n${usage}`, bot);
        return;
    }

    const isPeriodic = settings.periodicity != null;
    const now = moment().tz(data.getTimezone()), nowUtc = moment(now).utc().valueOf();
    const parsedDate = parseAbsoluteTime(args, now, data.getTimezone());
    const parsedTimes = (isPeriodic && settings.times) ? parseInt(settings.times) : null;
    const parsedPeriodicity = isPeriodic ? parseRelativeTime(now, settings.periodicity, data.getTimezone()) : null;

    utils.log(`Times = ${parsedTimes}, periodicity = ${parsedPeriodicity}`);

    if (!parsedDate.valid) {
        const argsUsed = args.slice(0, parsedDate.argsUsed).join(" ");
        if (parsedDate.isRelativeTimeExtensionTooShort) {
            await utils.send(message, `The relative time extension in \`${argsUsed}\` must not use units smaller than a day!`, bot);
        } else {
            await utils.send(message, `The time \`${argsUsed}\` seems to be invalid. Try something like:\n${usage}`, bot);
        }
        return;
    }

    if (isPeriodic && !parsedPeriodicity.valid) {
        await utils.send(message, `The time \`${settings.periodicity}\` seems to be invalid. Try something like:\n${usage}`, bot);
        return;
    }

    if (isPeriodic && settings.times && (isNaN(parsedTimes) || parsedTimes < 2)) {
        await utils.send(message, `The amount of times \`${parsedTimes}\` that this will be announced is invalid or less than 2.`, bot);
        return;
    }

    const dateUtc = moment(parsedDate.date).utc().valueOf();
    const text = args.slice(parsedDate.argsUsed).join(" ");

    if (text.length > data.maxReminderLength()) {
        await utils.send(message, `That message is way too long, \`${text.length}\` characters is more than the maximum of ${data.maxReminderLength()}!`, bot);
        return;
    }

    if (dateUtc - nowUtc < 60 * 1000) {
        await utils.send(message, `1 minute into the future is the earliest you can set a reminder to!`, bot);
        return;
    }

    const id = await data.generateId();

    const absoluteTimeString = parsedDate.date.format("dddd, MMMM Do YYYY, HH:mm");
    const reminder: data.Reminder = {
        isPeriodic,
        text,
        timestamp: dateUtc,
        authorId: message.author.id,
        channelId: message.channel.id,
        id,
        debug: `${absoluteTimeString} ~~~~ ${data.getTimezone()}`,
        meta: {
            origin: message.url,
            when: message.createdTimestamp,
            tz: data.getTimezone()
        }
    };

    if (isPeriodic && parsedPeriodicity.valid) {
        reminder.times = parsedTimes;
        reminder.rawTime = settings.periodicity;
        reminder.timeValues = parsedPeriodicity.timeValues;
    }

    await data.setReminder(reminder);

    const relativeTime = utils.getRelativeTimeString(now, parsedDate.date);
    let response = `Your reminder with id \`${id}\``;
    if (settings.echoReminder) response += ` '${reminder.text.replace(/\n/g, " ")}'`;
    response += ` has been set for ${absoluteTimeString} \`(in ${relativeTime})\``;
    if (isPeriodic) response += ` and will repeat every **${reminder.rawTime}**`;
    if (isPeriodic && settings.times) response += `, with **${parsedTimes}x** ${parsedTimes === 1 ? 'ping' : 'pings'} to go`;
    response += "!";

    await utils.send(message, response, bot);
}
