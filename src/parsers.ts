import moment = require("moment-timezone");
import * as utils from "./utils";

export type RelativeTimeValues = {
    y?: number,
    mo?: number,
    w?: number,
    d?: number,
    h?: number,
    m?: number,
    s?: number
};

export type RelativeTime = { 
    valid: false 
} | { 
    valid: true, 
    date: moment.Moment, 
    timeValues: RelativeTimeValues
};

export type AbsoluteTime = {
    valid: false,
    argsUsed: number,
    isRelativeTimeExtensionTooShort: boolean
} | {
    valid: true, 
    date: moment.Moment, 
    argsUsed: number,
    isRelativeTimeExtensionTooShort: boolean
};

// 1a2b3c123def ...
export function isRelativeTimeInputString(input: string): boolean {
    return input != null && !dayRegex.test(input) && relativeTimeRegex.test(input);
}
const dayRegex = /^\d+(st|nd|rd|th)$/i;
const relativeTimeRegex = /^([-+]?\d+[A-Za-z]+)+$/;

const morningTime = "06:00";
const afternoonTime = "14:00";
const nightTime = "20:00";

export function isRelativeTime(time: RelativeTime | AbsoluteTime | null | undefined): time is RelativeTime {
    return time != null && typeof time['isSecondArgInputted'] !== "boolean";
}

export function isAbsoluteTime(time: RelativeTime | AbsoluteTime | null | undefined): time is AbsoluteTime {
    return time != null && typeof time['isSecondArgInputted'] === "boolean";
}

export function parseRelativeTime(start: moment.Moment, relativeTime: string, tz: string): RelativeTime {
    const tokens = relativeTime.match(/([-+]?\d+)|[A-Za-z]+/g) ?? [,];
    const rawTimeValues: { [unit: string]: number } = {};
    const normalizedTimeValues: RelativeTimeValues = {};

    for (let i = 0; i < tokens.length; i += 2) {
        let value: number;

        if (i + 1 >= tokens.length || rawTimeValues[tokens[i + 1]] != undefined || isNaN(value = Number(tokens[i]))) {
            utils.log(`Converted datetime = invalid`);
            return { valid: false };
        }

        rawTimeValues[tokens[i + 1]] = value;
    }

    const date = moment(start).tz(tz);

    for (const unit in rawTimeValues) {
        const value = rawTimeValues[unit];
        switch (unit) {
            case "years": case "year": case "yr": case "y": date.add(value, "year"); normalizedTimeValues.y = value; break;
            case "months": case "month": case "mo": date.add(value, "month"); normalizedTimeValues.mo = value; break;
            case "weeks": case "week": case "wk": case "w": date.add(value, "week"); normalizedTimeValues.w = value; break;
            case "days": case "day": case "d": date.add(value, "day"); normalizedTimeValues.d = value; break;
            case "hours": case "hour": case "hr": case "h": date.add(value, "hour"); normalizedTimeValues.h = value; break;
            case "minutes": case "minute": case "min": case "m": date.add(value, "minute"); normalizedTimeValues.m = value; break;
            case "seconds": case "second": case "sec": case "s": date.add(value, "second"); normalizedTimeValues.s = value; break;
            default: return { valid: false };
        }
    }

    utils.log(`Converted datetime = ${date.format("DD/MM/YYYY HH:mm")}, time values = ${JSON.stringify(normalizedTimeValues)}`);
    return { valid: true, date, timeValues: normalizedTimeValues };
}

export function parseAbsoluteTime(args: string[], now: moment.Moment, tz: string): AbsoluteTime {
    const { converted, argsUsed, isRelativeTimeExtensionTooShort } = convertAbsoluteTimeRawInput(args, now, tz);

    if (!/[\d]{2}\/[\d]{2}\/[\d]{4} [\d]{2}:[\d]{2}/g.test(converted)) {
        return { valid: false, argsUsed, isRelativeTimeExtensionTooShort };
    }

    const date = moment.tz(converted, "DD/MM/YYYY HH:mm", tz);

    return { valid: true, date, argsUsed, isRelativeTimeExtensionTooShort };
}

function convertAbsoluteTimeRawInput(args: string[], now: moment.Moment, tz: string): 
        { converted: string, argsUsed: number, isRelativeTimeExtensionTooShort: boolean } {

    let convertedDate = "invalid", convertedTime = "invalid", argIndex = 0, isRelativeTimeExtensionTooShort = false;

    const monthAndDaySeparatelyRegex = { test: (args: string[]) => (/^[A-Za-z']+$/.test(args[argIndex]) && dayRegex.test(args[argIndex + 1])) };
    const phaseOfDayRegex = /^[A-Za-z]+$/;
    const monthOrWeekdayRegex = /^[A-Za-z']+([-+][-+\dA-Za-z]+)?$/;
    const shortDateRegex = /^([\d]{1,2})\/([\d]{1,2})$/;
    const longDateRegex = /^([\d]{1,2})\/([\d]{1,2})\/([\d]{2}|[\d]{4})$/;
    const shortTimeRegex = /^[\d]{1,2}[hH]?$/;
    const longTimeRegex = /^([\d]{1,2}):([\d]{2})$/;

    if (dayRegex.test(args[argIndex])) {
        // this is a date. referring to a day separately, optionally with a month and year too
        // example: 1st, 1st jan, 1st jan 2027
        let day = Number(args[argIndex].replace(/st|nd|rd|th/i, "")), month = -1, year = -1;
        // maybe a valid month was supplied?
        if (args[argIndex + 1]) {
            month = getMonthIndexByName(args[argIndex + 1]);
        }
        // maybe a valid year was supplied?
        if (month !== -1 && /^\d+$/.test(args[argIndex + 2]) && args[argIndex + 2].startsWith("20")) {
            year = Number(args[argIndex + 2]);
        }
        // in case months/year were not supplied, we have to make assumptions
        let date = moment(now).set("date", day).set("month", month !== -1 ? month : now.month()).set("year", year !== -1 ? year : now.year());
        if (month === -1 && date.year() <= now.year() && date.month() <= now.month() && date.date() <= now.date()) {
            date = date.add(1, "month");
        }
        if (year === -1 && date.year() <= now.year() && (date.month() < now.month() || (date.month() === now.month() && date.date() <= now.date()))) {
            date = date.add(1, "year");
        }
        convertedDate = date.format("DD/MM/YYYY");
        argIndex += 1 + (month !== -1 ? 1 : 0) + (year !== -1 ? 1 : 0);
    } else if (phaseOfDayRegex.test(args[argIndex]) && getTimeByPhaseOfDay(args[argIndex]) != null) {
        // this is a time
        // example: morning, afternoon, night
        convertedTime = getTimeByPhaseOfDay(args[argIndex]);
        const match = convertedTime.match(longTimeRegex);
        const hour = Number(match[1]), minute = Number(match[2]);
        let date = (hour < now.hour() || (hour === now.hour() && minute <= now.minute())) ? moment(now).add(1, "day") : moment(now);
        date = date.set("hour", hour).set("minute", minute);
        convertedDate = date.format("DD/MM/YYYY");
        argIndex++;
    } else if (monthAndDaySeparatelyRegex.test(args) && getMonthIndexByName(args[argIndex]) !== -1) {
        // this is a date. referring to a month and day separately, optionally with a year too
        // example: dec 20th, dec 20th 2027
        // we only enter this branch if the month would be valid, otherwise we block something like '.r tm 20th century fox'
        const month = getMonthIndexByName(args[argIndex]);
        const day = Number(args[argIndex + 1].replace(/st|nd|rd|th/i, ""));
        let date = moment(now).set("month", month).set("date", day);
        // optionally we have a year too
        if (/^\d+$/.test(args[argIndex + 2]) && args[argIndex + 2].startsWith("20")) {
            const year = Number(args[argIndex + 2]);
            date = date.set("year", year);
            argIndex += 3;
        } else {
            date = (now.month() > month || (now.month() === month && now.date() >= day)) ? date.add(1, "year") : date;
            argIndex += 2;
        }
        convertedDate = date.format("DD/MM/YYYY");
    } else if (monthOrWeekdayRegex.test(args[argIndex])) {
        // this is a date. referring to a month or weekday by name. optionally also adding a relative time at the end >= 1d. units < 1d will be dropped.
        // example: sun, dec, tue+2d, thu+2w1d
        const [absolutePart, ...relativePart] = args[argIndex].split(/(?=[-+])/);
        let result: moment.Moment;
        // start by parsing the absolute part
        switch (absolutePart.toLowerCase()) {
            // some weekday
            case "sunday": case "sun": result = getNextWeekday(0, now); break;
            case "monday": case "mon": result = getNextWeekday(1, now); break;
            case "tuesday": case "tue": case "tues": result = getNextWeekday(2, now); break;
            case "wednesday": case "wed": case "we'd": result = getNextWeekday(3, now); break;
            case "thursday": case "thu": case "thur": result = getNextWeekday(4, now); break;
            case "friday": case "fri": result = getNextWeekday(5, now); break;
            case "saturday": case "sat": result = getNextWeekday(6, now); break;
            case "today": case "td": case "tdy": result = moment(now); break;
            case "tomorrow": case "tm": case "tmr": case "tmrw": result = moment(now).add(1, "day"); break;
            // day 1 of some month
            case "january": case "jan": result = getNextMonth(0, now); break;
            case "february": case "feb": result = getNextMonth(1, now); break;
            case "march": case "mar": result = getNextMonth(2, now); break;
            case "april": case "apr": result = getNextMonth(3, now); break;
            case "may": result = getNextMonth(4, now); break;
            case "june": case "jun": result = getNextMonth(5, now); break;
            case "july": case "jul": result = getNextMonth(6, now); break;
            case "august": case "aug": result = getNextMonth(7, now); break;
            case "september": case "sep": case "sept": result = getNextMonth(8, now); break;
            case "october": case "oct": result = getNextMonth(9, now); break;
            case "november": case "nov": result = getNextMonth(10, now); break;
            case "december": case "dec": result = getNextMonth(11, now); break;
            // default -> date stays invalid
        }
        // now add the optional relative part
        if (result && relativePart && relativePart.length > 0) {
            const relativeTime = parseRelativeTime(result, relativePart.join(""), tz);
            if (relativeTime.valid) {
                isRelativeTimeExtensionTooShort = relativeTime.timeValues.h != null || relativeTime.timeValues.m != null || relativeTime.timeValues.s != null;
                result = isRelativeTimeExtensionTooShort ? null : relativeTime.date; // null = date stays invalid
            } else {
                // date stays invalid
                result = null;
            }
        }
        if (result) {
            convertedDate = result.format("DD/MM/YYYY");
        }
        argIndex++;
    } else if (shortDateRegex.test(args[argIndex])) {
        // this is a date. year is missing so we assume this is in the near future (this year or the next)
        // example: 06/06 or 2/7
        const match = args[argIndex].match(shortDateRegex);
        const day = Number(match[1]), month = Number(match[2]);
        const year = (month > now.month() + 1 || (month === now.month() + 1 && day > now.date())) ? now.year() : now.year() + 1;
        convertedDate = `${zeroPad(day)}/${zeroPad(month)}/${yearPad(year)}`;
        argIndex++;
    } else if (longDateRegex.test(args[argIndex])) {
        // this is a date
        // example: 04/06/2025 or 7/6/2025 or 02/1/25
        const match = args[argIndex].match(longDateRegex);
        convertedDate = `${zeroPad(match[1])}/${zeroPad(match[2])}/${yearPad(match[3])}`;
        argIndex++;
    } else if (shortTimeRegex.test(args[argIndex])) {
        // this is a time. date is missing so we assume this is in the near future (today or tomorrow)
        // example: 21 or 21h
        const hour = Number(args[argIndex].toLowerCase().endsWith("h") ? args[argIndex].substring(0, args[argIndex].length - 1) : args[argIndex]);
        const date = now.hour() >= hour ? moment(now).add(1, "day") : now;
        convertedDate = date.format("DD/MM/YYYY");
        convertedTime = `${zeroPad(args[argIndex])}:00`;
        argIndex++;
    } else if (longTimeRegex.test(args[argIndex])) {
        // this is a time. date is missing so we assume this is in the near future (today or tomorrow)
        // 04:00 or 7:15
        const match = args[argIndex].match(longTimeRegex);
        const hour = Number(match[1]), minute = Number(match[2]);
        const date = (now.hour() > hour || (now.hour() === hour && now.minute() >= minute)) ? moment(now).add(1, "day") : now;
        convertedDate = date.format("DD/MM/YYYY");
        convertedTime = `${zeroPad(hour)}:${zeroPad(minute)}`;
        argIndex++;
    }

    if (convertedTime !== "invalid") {
        // args already successfully parsed as a time, no need to check more args
        // nothing to do
    } else if (phaseOfDayRegex.test(args[argIndex]) && getTimeByPhaseOfDay(args[argIndex]) != null) {
        // this is a time
        // example: morning, afternoon, night
        convertedTime = getTimeByPhaseOfDay(args[argIndex]);
        argIndex++;
    } else if (shortTimeRegex.test(args[argIndex])) {
        // this is a time
        // 8 or 8h or 14h
        const time = args[argIndex].toLowerCase().endsWith("h") ? args[argIndex].substring(0, args[argIndex].length - 1) : args[argIndex];
        convertedTime = `${zeroPad(time)}:00`;
        argIndex++;
    } else if (longTimeRegex.test(args[argIndex])) {
        // this is a time
        // 04:00 or 7:15
        const match = args[argIndex].match(longTimeRegex);
        convertedTime = `${zeroPad(match[1])}:${zeroPad(match[2])}`;
        argIndex++;
    } else {
        // no second arg supplied
        convertedTime = morningTime;
    }

    utils.log(`Converted date = ${convertedDate}, converted time = ${convertedTime}, args used? = ${Math.max(1, argIndex) }`);
    return { converted: `${convertedDate} ${convertedTime}`, argsUsed: Math.max(1, argIndex), isRelativeTimeExtensionTooShort };
}

function getMonthIndexByName(name: string) {
    switch (name?.toLowerCase()) {
        case "january": case "jan": return 0;
        case "february": case "feb": return 1;
        case "march": case "mar": return 2;
        case "april": case "apr": return 3;
        case "may": return 4;
        case "june": case "jun": return 5;
        case "july": case "jul": return 6;
        case "august": case "aug": return 7;
        case "september": case "sep": case "sept": return 8;
        case "october": case "oct": return 9;
        case "november": case "nov": return 10;
        case "december": case "dec": return 11;
        default: return -1;
    }
}

function getTimeByPhaseOfDay(phase: string) {
    switch (phase?.toLowerCase()) {
        case "morning": case "morny": case "morn": return morningTime;
        case "afternoon": case "noon": case "day": return afternoonTime;
        case "night": return nightTime;
        default: return null;
    }
}

// weekdays 0-6
function getNextWeekday(weekday: number, now: moment.Moment) {
    const currentWeekday = now.weekday();
    return moment(now).add(weekday > currentWeekday ? weekday - currentWeekday : weekday + 7 - currentWeekday, "day");
}

// months 0-11
function getNextMonth(month: number, now: moment.Moment) {
    const currentMonth = now.month();
    return moment(now).set("date", 1).add(month > currentMonth ? month - currentMonth : month + 12 - currentMonth, "month");
}

function zeroPad(n: number | string) {
    const parsed = typeof n === "number" ? n : parseInt(n);
    return parsed < 10 ? `0${parsed}` : `${parsed}`;
}

function yearPad(n: number | string) {
    const parsed = typeof n === "number" ? n : parseInt(n);
    return parsed < 10 ? `200${parsed}` : parsed < 100 ? `20${parsed}` : `${parsed}`;
}
