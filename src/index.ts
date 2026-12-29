import * as dotenv from 'dotenv'; dotenv.config({ path: 'env.txt' });
import * as discord from 'discord.js';
import * as handler from './handler';
import * as data from './data';
import * as utils from './utils';
import * as fs from 'fs';
import moment = require("moment-timezone");

if (process.argv[2] !== "fromSh") {
    console.log("Make sure to run this bot using 'bash runner.sh' instead.");
    process.exit(123);
}

const pkg = JSON.parse(fs.readFileSync("./package.json", { encoding: "utf-8" }) || "{}");

const bot = new discord.Client({
    partials: ["MESSAGE", "CHANNEL"],
    ws: { intents: ["GUILDS", "GUILD_MESSAGES"] }
});

main();

async function main() {
    await data.init();

    const botId = data.getSecrets().BOT_ID;
    const prefix = data.getSecrets().COMMAND_PREFIX;

    bot.login(data.getSecrets().BOT_TOKEN);

    bot.on("ready", async () => {
        data.initSession({
            bot,
            processId: utils.randomInt(0, 10000).toString(),
            loginTimestamp: moment().tz(data.getTimezone()),
            state: "active",
            onReminderCreatedOrDeletedCallback: () => handler.announceReminders()
        });
        bot.user.setPresence({ activity: { name: `Reminder Bot - ${prefix}help` }, status: "dnd" });
        utils.log(`Bot is online. v${pkg.version}`);

        handler.handleEvents();
    });

    bot.on("message", (message) => {
        if (!data.isReady() || message.author.id === botId) return;

        if (message.content.startsWith(prefix) && utils.isOwner(message)) {
            handler.handleCommand(message);
        }
    });
}
