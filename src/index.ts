import * as dotenv from 'dotenv'; dotenv.config({ path: 'env.txt' });
import * as discord from 'discord.js';
import * as handler from './handler';
import * as data from './data';
import * as utils from './utils';
import moment = require("moment-timezone");

if (process.argv[2] !== "fromSh") {
    console.log("Make sure to run this bot using 'bash runner.sh' instead.");
    process.exit(123);
}

const bot = new discord.Client({
    partials: ["MESSAGE", "CHANNEL"],
    ws: { intents: ["GUILDS", "GUILD_MESSAGES"] }
});
let _loginTimestamp: moment.Moment;
let _sleeping: boolean = false;
const _processId = utils.randomInt(0, 10000).toString();

main();

async function main() {
    await data.init();

    const botId = data.getSecrets().BOT_ID;
    const prefix = data.getSecrets().COMMAND_PREFIX;

    let isReady = false;
    bot.login(data.getSecrets().BOT_TOKEN);

    bot.on("ready", async () => {
        _loginTimestamp = moment().tz(data.getTimezone());
        bot.user.setPresence({ activity: { name: `Reminder Bot - ${prefix}help` }, status: "dnd" });
        utils.log("Bot is online.");

        handler.handleEvents();
        isReady = true;
    });

    bot.on("message", (message) => {
        if (!isReady || message.author.id === botId) return;

        if (message.content.startsWith(prefix) && utils.isOwner(message)) {
            handler.handleCommand(message);
        }
    });
}

export function self(): discord.Client {
    return bot;
}

export function processId(): string {
    return _processId;
}

export function toggleSleep() {
    _sleeping = !_sleeping;
}

export function isAsleep() {
    return _sleeping;
}

export function loginTimestamp(): moment.Moment {
    return _loginTimestamp;
}
