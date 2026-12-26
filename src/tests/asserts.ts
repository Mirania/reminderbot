import moment = require("moment");
import * as parsers from "../parsers";
import { mockSecrets } from "../data";

let passed = 0;

const tz = "Europe/Lisbon";
mockSecrets({
    OWNER_TIMEZONE: tz
});

function momentFrom(string: string) {
    return moment.tz(string, "DD/MM/YYYY HH:mm", tz);
}

function parseRelativeTime(start: moment.Moment, relativeTime: string, tz: string): parsers.RelativeTime {
    console.log(`(#${passed + 1}) Parsing relative time string:`, relativeTime);
    return parsers.parseRelativeTime(start, relativeTime, tz);
}

function parseAbsoluteTime(args: string[], now: moment.Moment, tz: string): parsers.AbsoluteTime {
    console.log(`(#${passed + 1}) Parsing absolute time args:`, args);
    return parsers.parseAbsoluteTime(args, now, tz);
}

function assertRelativeTime(a: parsers.RelativeTime, b: parsers.RelativeTime) {
    const error = new Error(`relative time assert failed for:\n(expected) ${JSON.stringify(a)}\n(actual)   ${JSON.stringify(b)}`);

    if (a.valid !== b.valid) {
        throw error;
    }

    if (a.valid && b.valid) {
        const aKeys = Object.keys(a.timeValues);
        const bKeys = Object.keys(b.timeValues);
        if (a.date.valueOf() !== b.date.valueOf() || aKeys.length !== bKeys.length || aKeys.some(key => a.timeValues[key] !== b.timeValues[key])) {
            throw error;
        }
    }

    passed++;
    console.log(`---- Test ${passed} finished ----`);
}

function assertAbsoluteTime(a: parsers.AbsoluteTime, b: parsers.AbsoluteTime) {
    const error = new Error(`absolute time assert failed for:\n(expected) ${JSON.stringify(a)}\n(actual)   ${JSON.stringify(b)}`);

    if (a.valid !== b.valid || a.argsUsed !== b.argsUsed || a.isRelativeTimeExtensionTooShort !== b.isRelativeTimeExtensionTooShort) {
        throw error;
    }

    if (a.valid && b.valid) {
        if (a.date.valueOf() !== b.date.valueOf()) {
            throw error;
        }
    }

    passed++;
    console.log(`---- Test ${passed} finished ----`);
}

const now = momentFrom("02/02/2025 02:00");

assertRelativeTime({ valid: false }, parseRelativeTime(now, "1x", tz));
assertRelativeTime({ valid: false }, parseRelativeTime(now, "abcd", tz));
assertRelativeTime({ valid: false }, parseRelativeTime(now, "1.1d", tz));
assertRelativeTime({ valid: true, date: momentFrom("03/02/2025 02:00"), timeValues: {"d": 1, "m": 0} },
    parseRelativeTime(now, "1d0m", tz));
assertRelativeTime({ valid: false }, parseRelativeTime(now, "1d1x", tz));
assertRelativeTime({ valid: true, date: momentFrom("02/02/2025 02:01"), timeValues: {"m": 1} }, 
        parseRelativeTime(now, "1m", tz));
assertRelativeTime({ valid: true, date: momentFrom("05/02/2025 04:01"), timeValues: {"d": 3, "h": 2, "m": 1} }, 
        parseRelativeTime(now, "3d2h1m", tz));
assertRelativeTime({ valid: true, date: momentFrom("22/03/2028 14:36"), timeValues: {"y": 3, "w": 2, "mo": 1, "d": 6, "h": 12, "m": 36} }, 
        parseRelativeTime(now, "3y2w1mo6d12h36m", tz));
assertRelativeTime({ valid: true, date: momentFrom("22/03/2028 14:36"), timeValues: { "y": 3, "w": 2, "mo": 1, "d": 6, "h": 12, "m": 36 } },
    parseRelativeTime(now, "3year2week1month6days12hr36min", tz));
assertRelativeTime({ valid: true, date: momentFrom("01/02/2025 02:00"), timeValues: { "d": -1, "m": 0 } },
    parseRelativeTime(now, "-1d0m", tz));
assertRelativeTime({ valid: true, date: momentFrom("08/02/2025 03:00"), timeValues: { "w": 1, "d": -1, "h": 1 } },
    parseRelativeTime(now, "1w1h-1d", tz));
assertRelativeTime({ valid: true, date: momentFrom("08/02/2025 03:00"), timeValues: { "w": 1, "d": -1, "h": 1 } },
    parseRelativeTime(now, "1w-1d+1h", tz));
assertRelativeTime({ valid: true, date: momentFrom("03/02/2025 02:00"), timeValues: { "w": -1, "d": 8 } },
    parseRelativeTime(now, "-1w+8d", tz));

assertAbsoluteTime({ valid: false, argsUsed: 1, isRelativeTimeExtensionTooShort: false }, parseAbsoluteTime(["abcd"], now, tz));
assertAbsoluteTime({ valid: false, argsUsed: 1, isRelativeTimeExtensionTooShort: false }, parseAbsoluteTime(["abcd", "text"], now, tz));
assertAbsoluteTime({ valid: false, argsUsed: 1, isRelativeTimeExtensionTooShort: false }, parseAbsoluteTime(["abcd", "gg"], now, tz));
assertAbsoluteTime({ valid: false, argsUsed: 2, isRelativeTimeExtensionTooShort: false }, parseAbsoluteTime(["abcd", "23"], now, tz));
assertAbsoluteTime({ valid: false, argsUsed: 2, isRelativeTimeExtensionTooShort: false }, parseAbsoluteTime(["abcd", "23h"], now, tz));
assertAbsoluteTime({ valid: false, argsUsed: 2, isRelativeTimeExtensionTooShort: false }, parseAbsoluteTime(["abcd+1h", "23h"], now, tz));
assertAbsoluteTime({ valid: false, argsUsed: 2, isRelativeTimeExtensionTooShort: false }, parseAbsoluteTime(["abcd+1w", "23h"], now, tz));
assertAbsoluteTime({ valid: false, argsUsed: 2, isRelativeTimeExtensionTooShort: false }, parseAbsoluteTime(["abcd+1w", "23h", "text"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("02/02/2026 17:06"), argsUsed: 2, isRelativeTimeExtensionTooShort: false }, 
    parseAbsoluteTime(["02/02/2026", "17:06"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("02/06/2026 17:06"), argsUsed: 2, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["02/6/2026", "17:06"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("03/07/2026 17:06"), argsUsed: 2, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["3/7/2026", "17:06"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("03/07/2026 17:06"), argsUsed: 2, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["03/7/26", "17:06"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("03/07/2026 17:06"), argsUsed: 2, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["3/07/26", "17:06"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("03/07/2026 17:06"), argsUsed: 2, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["3/07/26", "17:06", "text"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("01/03/2025 17:06"), argsUsed: 2, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["1/3", "17:06"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("02/12/2025 17:06"), argsUsed: 2, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["02/12", "17:06"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("06/12/2025 17:06"), argsUsed: 2, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["6/12", "17:06"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("03/02/2025 06:00"), argsUsed: 1, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["03/02"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("02/02/2026 06:00"), argsUsed: 1, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["02/02"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("02/02/2026 06:00"), argsUsed: 1, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["02/02", "text"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("05/01/2026 06:00"), argsUsed: 1, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["5/1"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("10/01/2026 12:00"), argsUsed: 2, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["10/1", "12h"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("10/01/2026 12:00"), argsUsed: 2, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["10/1", "12"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("10/01/2026 04:00"), argsUsed: 2, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["10/1", "4"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("10/01/2026 04:00"), argsUsed: 2, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["10/1", "4", "text"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("02/02/2027 06:00"), argsUsed: 1, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["02/02/2027"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("02/02/2027 06:00"), argsUsed: 1, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["02/02/2027", "text"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("09/02/2025 11:05"), argsUsed: 2, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["sun", "11:05"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("03/02/2025 11:05"), argsUsed: 2, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["Mon", "11:05"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("04/02/2025 11:05"), argsUsed: 2, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["TUE", "11:05"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("05/02/2025 11:05"), argsUsed: 2, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["wed", "11:05"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("06/02/2025 11:05"), argsUsed: 2, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["thur", "11:05"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("07/02/2025 11:05"), argsUsed: 2, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["fri", "11:05"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("08/02/2025 11:05"), argsUsed: 2, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["sat", "11:05"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("02/02/2025 11:05"), argsUsed: 2, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["today", "11:05"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("02/02/2025 11:05"), argsUsed: 2, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["today", "11:05", "text"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("02/02/2025 06:00"), argsUsed: 1, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["today"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("03/02/2025 06:00"), argsUsed: 1, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["tmrw"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("03/02/2025 06:00"), argsUsed: 1, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["tmrw", "text"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("07/02/2025 06:00"), argsUsed: 1, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["fri"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("01/01/2026 06:00"), argsUsed: 1, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["jan"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("01/02/2026 06:00"), argsUsed: 1, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["feb"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("01/03/2025 06:00"), argsUsed: 1, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["mar"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("01/04/2025 06:00"), argsUsed: 1, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["apr"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("01/05/2025 06:00"), argsUsed: 1, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["may"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("01/06/2025 16:00"), argsUsed: 2, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["jun", "16h"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("01/06/2025 16:00"), argsUsed: 2, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["jun", "16h", "text"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("01/07/2025 06:00"), argsUsed: 1, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["jul"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("01/08/2025 06:00"), argsUsed: 1, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["aug"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("01/09/2025 06:00"), argsUsed: 1, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["sept"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("01/10/2025 06:00"), argsUsed: 1, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["oct"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("01/11/2025 06:00"), argsUsed: 1, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["nov"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("01/11/2025 06:00"), argsUsed: 1, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["nov", "text"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("01/12/2025 05:55"), argsUsed: 2, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["dec", "5:55"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("01/12/2025 05:55"), argsUsed: 2, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["dec", "5:55", "text"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("03/02/2025 07:15"), argsUsed: 2, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["03/02", "7:15"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("03/02/2025 04:00"), argsUsed: 2, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["03/02", "4h"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("03/02/2025 16:00"), argsUsed: 2, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["03/02", "16h"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("03/02/2025 17:00"), argsUsed: 2, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["03/02", "17H"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("03/02/2025 17:00"), argsUsed: 2, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["03/02", "17H", "text"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("02/02/2025 21:00"), argsUsed: 1, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["21"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("02/02/2025 03:00"), argsUsed: 1, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["3H"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("03/02/2025 02:00"), argsUsed: 1, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["2"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("03/02/2025 01:00"), argsUsed: 1, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["1"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("03/02/2025 00:00"), argsUsed: 1, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["0H"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("03/02/2025 00:00"), argsUsed: 1, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["0H", "text"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("02/02/2025 21:15"), argsUsed: 1, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["21:15"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("02/02/2025 03:10"), argsUsed: 1, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["3:10"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("02/02/2025 02:05"), argsUsed: 1, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["2:05"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("03/02/2025 02:00"), argsUsed: 1, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["2:00"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("03/02/2025 01:55"), argsUsed: 1, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["1:55"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("03/02/2025 00:30"), argsUsed: 1, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["0:30"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("03/02/2025 00:30"), argsUsed: 1, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["0:30", "text"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("02/12/2025 05:55"), argsUsed: 2, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["dec+1d", "5:55"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("08/12/2025 05:55"), argsUsed: 2, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["dec+1w", "5:55"], now, tz));
assertAbsoluteTime({ valid: false, argsUsed: 2, isRelativeTimeExtensionTooShort: true },
    parseAbsoluteTime(["dec+1d1h", "5:55"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("18/02/2025 05:55"), argsUsed: 2, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["tue+2w", "5:55"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("14/02/2025 18:00"), argsUsed: 2, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["sat+1w-1d", "18h"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("04/05/2025 06:00"), argsUsed: 1, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["tue+3mo"], now, tz));
assertAbsoluteTime({ valid: false, argsUsed: 1, isRelativeTimeExtensionTooShort: true },
    parseAbsoluteTime(["tue+3mo1m"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("30/11/2025 05:55"), argsUsed: 2, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["dec-1d", "5:55"], now, tz));
assertAbsoluteTime({ valid: false, argsUsed: 2, isRelativeTimeExtensionTooShort: true },
    parseAbsoluteTime(["dec-1d+1h", "5:55"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("03/05/2025 06:00"), argsUsed: 1, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["tue+3mo-1d"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("10/04/2025 05:55"), argsUsed: 2, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["tue-1d+2mo1w", "05:55"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("28/01/2025 05:55"), argsUsed: 2, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["tue-1w", "05:55"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("28/01/2025 05:55"), argsUsed: 2, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["tue-1w0d", "05:55"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("05/02/2025 05:55"), argsUsed: 2, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["tue+0w1d", "05:55"], now, tz));
assertAbsoluteTime({ valid: false, argsUsed: 2, isRelativeTimeExtensionTooShort: true },
    parseAbsoluteTime(["dec+1d-1h", "5:55"], now, tz));
assertAbsoluteTime({ valid: false, argsUsed: 2, isRelativeTimeExtensionTooShort: true },
    parseAbsoluteTime(["dec-1d-1h", "5:55"], now, tz));
assertAbsoluteTime({ valid: false, argsUsed: 2, isRelativeTimeExtensionTooShort: true },
    parseAbsoluteTime(["dec-1d-1h", "5:55", "text"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("20/12/2025 06:00"), argsUsed: 2, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["dec", "20th"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("20/12/2025 12:00"), argsUsed: 3, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["dec", "20th", "12"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("21/12/2025 07:55"), argsUsed: 3, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["dec", "21St", "7:55"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("21/12/2025 07:55"), argsUsed: 3, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["dec", "21St", "7:55", "text"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("02/12/2025 06:00"), argsUsed: 2, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["dec", "2ND"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("02/01/2026 06:00"), argsUsed: 2, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["jan", "2ND"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("12/01/2026 05:00"), argsUsed: 3, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["jan", "12th", "5"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("02/02/2026 05:00"), argsUsed: 3, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["feb", "2nd", "5"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("03/02/2025 05:00"), argsUsed: 3, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["feb", "3rd", "5"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("03/10/2025 06:00"), argsUsed: 2, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["oct", "3rd"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("03/10/2025 06:00"), argsUsed: 2, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["oct", "3rd", "text"], now, tz));
assertAbsoluteTime({ valid: false, argsUsed: 1, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["aksdjfh", "1st", "5:55"], now, tz));
assertAbsoluteTime({ valid: false, argsUsed: 1, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["aksdjfh", "1st", "5:55", "text"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("03/10/2027 06:00"), argsUsed: 3, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["oct", "3rd", "2027"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("03/10/2027 06:00"), argsUsed: 3, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["oct", "3rd", "2027", "text"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("03/10/2027 05:00"), argsUsed: 4, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["oct", "3rd", "2027", "5h"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("03/10/2027 05:00"), argsUsed: 4, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["oct", "3rd", "2027", "5h", "text"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("03/02/2025 06:00"), argsUsed: 1, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["3rd"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("03/02/2025 06:00"), argsUsed: 1, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["3rd", "text"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("01/03/2025 06:00"), argsUsed: 1, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["1st"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("01/03/2025 06:00"), argsUsed: 1, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["1st", "text"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("03/10/2025 06:00"), argsUsed: 2, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["3rd", "oct"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("03/10/2025 06:00"), argsUsed: 2, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["3rd", "oct", "text"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("03/10/2027 06:00"), argsUsed: 3, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["3rd", "oct", "2027"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("03/10/2027 06:00"), argsUsed: 3, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["3rd", "oct", "2027", "text"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("03/10/2027 05:00"), argsUsed: 4, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["3rd", "oct", "2027", "5h"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("03/10/2027 05:00"), argsUsed: 4, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["3rd", "oct", "2027", "5h", "text"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("03/02/2025 06:00"), argsUsed: 1, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["tm", "20th", "century", "fox"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("02/02/2025 06:00"), argsUsed: 1, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["morny", "text"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("04/02/2025 14:00"), argsUsed: 2, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["tm+1d", "noon", "text"], now, tz));
assertAbsoluteTime({ valid: true, date: momentFrom("02/02/2025 20:00"), argsUsed: 1, isRelativeTimeExtensionTooShort: false },
    parseAbsoluteTime(["night", "text"], now, tz));

console.log(`Ran ${passed} tests.`);
