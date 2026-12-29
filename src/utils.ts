import * as discord from 'discord.js';
import moment = require("moment-timezone");
import * as data from './data';
import { processId } from './data';
import axios from "axios";

/**
 * Sends a discord message to the channel determined by `context`.
 */
export function send(
    context: discord.Message | discord.TextChannel | discord.DMChannel, 
    content: string, 
    bot: discord.Client
): Promise<discord.Message> {
    if (bot.ws.status !== 0) {
        const errorMessage = `Failed to send message due to websocket status ${bot.ws.status}.`;
        log(`[!] ${errorMessage}`);
        return Promise.reject(errorMessage);
    }

    const channel = context instanceof discord.Message ? context.channel : context;

    return channel.send(content).catch((reason: string) => {
        let location = channel instanceof discord.DMChannel ?
            `${channel.recipient}'s DMs` : `#${channel.name}`;
        const errorMessage = `[!] Error sending message to ${location}. ${reason}`;
        log(errorMessage);
        return Promise.reject(errorMessage);
    });
}

/**
 * Sends a discord embed to the same channel as `context`.
 */
export function sendEmbed(
    context: discord.Message, 
    content: discord.MessageEmbed,
    bot: discord.Client
): Promise<discord.Message> {
    if (bot.ws.status !== 0) {
        const errorMessage = `Failed to send message due to websocket status ${bot.ws.status}.`;
        log(`[!] ${errorMessage}`);
        return Promise.reject(errorMessage);
    }

    return context.channel.send({ embed: content }).catch((reason: string) => {
        let location = context.channel instanceof discord.DMChannel ?
            `${context.author.username}'s DMs` : `#${context.channel.name}`;
        const errorMessage = `[!] Error sending message to ${location}. ${reason}`;
        log(errorMessage);
        return Promise.reject(errorMessage);
    });
}

/**
 * Sends a file to the same channel as `context`.
 */
export function sendFile(
    context: discord.Message,
    file: discord.MessageAttachment,
    bot: discord.Client
): Promise<discord.Message> {
    if (bot.ws.status !== 0) {
        const errorMessage = `Failed to send message due to websocket status ${bot.ws.status}.`;
        log(`[!] ${errorMessage}`);
        return Promise.reject(errorMessage);
    }

    return context.channel.send({ files: [file] }).catch((reason: string) => {
        let location = context.channel instanceof discord.DMChannel ?
            `${context.author.username}'s DMs` : `#${context.channel.name}`;
        const errorMessage = `[!] Error sending message to ${location}. ${reason}`;
        log(errorMessage);
        return Promise.reject(errorMessage);
    });
}

/**
 * Finds a guild by id, returning `undefined` if none could be found.
 */
export async function getIfExists(manager: discord.GuildManager, id: string): Promise<discord.Guild>;
/**
 * Finds a guild member by id, returning `undefined` if none could be found.
 */
export async function getIfExists(manager: discord.GuildMemberManager, id: string): Promise<discord.GuildMember>;
/**
 * Finds a channel by id, returning `undefined` if none could be found.
 */
export async function getIfExists(manager: discord.ChannelManager, id: string): Promise<discord.Channel>;
/**
 * New discord API is awful.
 */
export async function getIfExists(manager: any, id: string): Promise<any> {
    try {
        return await manager.fetch(id);
    } catch (e) { } // ignore and return undefined
}

/**
 * Returns formatted text about command usage.
 */
export function usage(commandName: string, argSyntax?: string): string {
    return `\`\`\`bash\n${data.getSecrets().COMMAND_PREFIX}${commandName} ${argSyntax ? argSyntax : ""}\`\`\``;
}

/**
 * Check if message was posted in a guild and by an admin.
 */
export function isAdmin(message: discord.Message): boolean {
    return message.guild && message.member.hasPermission("ADMINISTRATOR");
}

/**
 * Check if message was posted by the bot owner.
 */
export function isOwner(message: discord.Message): boolean {
    return data.getSecrets().OWNER_IDS.findIndex(id => id === message.author.id) > -1;
}

/**
 * Returns a chat mention of a user.
 */
export function mentionUser(userId: string): string {
    return `<@${userId}>`;
}

/**
 * Returns a chat mention of a role.
 */
export function mentionRole(roleId: string): string {
    return `<@&${roleId}>`;
}

/**
 * Returns a chat mention of a channel.
 */
export function mentionChannel(channelId: string): string {
    return `<#${channelId}>`;
}

/**
 * Returns an amount of hours in ms.
 */
export function hours(amount: number): number {
    return amount * 60 * 60 * 1000;
}

/**
 * Returns an amount of minutes in ms.
 */
export function minutes(amount: number): number {
    return amount * 60 * 1000;
}

/**
 * Returns an amount of seconds in ms.
 */
export function seconds(amount: number): number {
    return amount * 1000;
}

const timezones = moment.tz.names();

/**
 * Gets all valid timezones.
 */
export function allTimezones(): string[] {
    return timezones;
}

/**
 * Prints a message to the console.
 */
export function log(text: string, storeInHistory: boolean = true): void {
    const line = `[${moment().tz(data.getTimezone() ?? data.getSecrets().OWNER_TIMEZONE).format("DD-MM-YYYY HH:mm:ss")}] [${processId()}] ${text}`;
    console.log(line);

    if (storeInHistory) {
        data.appendToLogHistory(line);
    }
}

/**
 * Pads a number for a date.
 */
export function pad(value: number): string {
    return value < 10 ? `0${value}` : value.toString();
}

/**
 * Clamps a number.
 */
export function clamp(min: number, value: number, max: number): number {
    return value < min ? min : value > max ? max : value; 
}

/**
 * Returns `user#1234 (nickname)` with appropriate fallbacks in case such information is missing.
 */
export function serverMemberName(member: discord.GuildMember): string {
    if (!member) return "someone unknown";
    if (!member.nickname) return member.user.username;
    return `${member.nickname} (${member.user.username})`;
}

export function getRelativeTimeString(past: moment.Moment, future: moment.Moment, useSecondsAsFallback: boolean = false) {
    const a = moment(past).tz(data.getTimezone()), b = moment(future).tz(data.getTimezone());

    const yearDiff = b.diff(a, "years");
    if (yearDiff > 0) {
        a.add(yearDiff, "years");
    }
    const monthDiff = b.diff(a, "months");
    if (monthDiff > 0) {
        a.add(monthDiff, "months");
    }
    const dayDiff = b.diff(a, "days");
    if (dayDiff > 0) {
        a.add(dayDiff, "days");
    }
    const hourDiff = b.diff(a, "hours");
    if (hourDiff > 0) {
        a.add(hourDiff, "hours");
    }
    const minuteDiff = b.diff(a, "minutes");
    if (minuteDiff > 0) {
        a.add(minuteDiff, "minutes");
    }

    // could make this a lot prettier/smarter but it's easier to debug this way
    if (yearDiff > 0) {
        if (monthDiff > 0) return `${prepareTimeUnit('year', yearDiff)} and ${prepareTimeUnit('month', monthDiff)}`;
        return prepareTimeUnit('year', yearDiff);
    }
    if (monthDiff > 0) {
        if (dayDiff > 0) return `${prepareTimeUnit('month', monthDiff)} and ${prepareTimeUnit('day', dayDiff)}`;
        return prepareTimeUnit('month', monthDiff);
    }
    if (dayDiff > 0) {
        if (dayDiff >= 7) {
            return prepareTimeUnit('day', dayDiff);
        }
        if (dayDiff >= 2) {
            if (hourDiff > 0) return `${prepareTimeUnit('day', dayDiff)} and ${prepareTimeUnit('hour', hourDiff)}`;
            return prepareTimeUnit('day', dayDiff);
        }
        if (hourDiff === 0 && minuteDiff === 0) return prepareTimeUnit('day', dayDiff);
        if (hourDiff > 0 && minuteDiff === 0) return `${prepareTimeUnit('day', dayDiff)} and ${prepareTimeUnit('hour', hourDiff)}`;
        if (hourDiff === 0 && minuteDiff > 0) return `${prepareTimeUnit('day', dayDiff)} and ${prepareTimeUnit('minute', minuteDiff)}`;
        return `${prepareTimeUnit('day', dayDiff)}, ${prepareTimeUnit('hour', hourDiff)} and ${prepareTimeUnit('minute', minuteDiff)}`;
    }
    if (hourDiff > 0) {
        if (minuteDiff > 0) return `${prepareTimeUnit('hour', hourDiff)} and ${prepareTimeUnit('minute', minuteDiff)}`;
        return prepareTimeUnit('hour', hourDiff);
    }
    if (minuteDiff > 0) {
        return prepareTimeUnit('minute', minuteDiff);
    }
    if (useSecondsAsFallback) {
        const secondDiff = b.diff(a, "seconds");
        if (secondDiff > 0) {
            return prepareTimeUnit('second', secondDiff);
        }
        return "less than a second";
    }
    return "less than a minute";
}

function prepareTimeUnit(word: string, amount: number) {
    return `${amount} ${amount > 1 ? `${word}s` : word}`;
}

export function chunk(input: string, length: number) {
    let chunks: string[] = [], i = 0, n = input.length;

    while (i < n) {
        chunks.push(input.slice(i, i += length));
    }

    return chunks;
}

export function getDayLengthCacheKey(dayOffset: 1 | 0 | -1 | -2 | -3): string {
    return moment().tz(data.getSecrets().OWNER_TIMEZONE).add(dayOffset, "days").format("YYYY_MM_DD");
}

const dayLengthTodaySite = 'https://api.sunrise-sunset.org/json?lat=38.7678465&lng=-9.1019198&date=today&tzid=Europe/Lisbon';
const dayLengthTomorrowSite = 'https://api.sunrise-sunset.org/json?lat=38.7678465&lng=-9.1019198&date=tomorrow&tzid=Europe/Lisbon';

export async function getDayLengthFromApi(when: "today" | "tomorrow"): Promise<data.Daytime | null> {
    log(`querying day length api for '${when}'`);
    const response = (await axios.get(when === "today" ? dayLengthTodaySite : dayLengthTomorrowSite))?.data;

    if (!response || response.status !== "OK" || !response.results) {
        throw new Error(`Got a bad api response:\n${JSON.stringify(response ?? {}, null, 2)}`);
    }

    // day_length: '10:04:29'
    const sunriseSplit = response.results.sunrise?.split(":");
    const sunsetSplit = response.results.sunset?.split(":");
    const lengthSplit = response.results.day_length?.split(":");

    return {
        sunrise: sunriseSplit ? `${response.results.sunrise.includes("PM") ? Number(sunriseSplit[0]) + 12 : sunriseSplit[0]}:${sunriseSplit[1]}` : "--",
        sunset: sunsetSplit ? `${response.results.sunset.includes("PM") ? Number(sunsetSplit[0]) + 12 : sunsetSplit[0]}:${sunsetSplit[1]}` : "--",
        length: lengthSplit ? `${lengthSplit[0]}:${lengthSplit[1]}` : "--",
    };
}

/**
 * @param min inclusive
 * @param max exclusive
 */
export function randomInt(min: number, max: number) {
    return Math.floor(Math.random() * (max - min)) + min;
}
