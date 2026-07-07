require("dotenv").config();
const { Telegraf, Markup } = require("telegraf");
const axios = require("axios");
const fs = require("fs");
const path = require("path");

// Secure token allocation using Environment Variables
const BOT_TOKEN = process.env.BOT_TOKEN;
if (!BOT_TOKEN) {
  console.error("❌ Error: BOT_TOKEN is missing in your .env file!");
  process.exit(1);
}

const bot = new Telegraf(BOT_TOKEN);
const DB_PATH = path.join(__dirname, "alerts.json");

// ======================
// DATA PERSISTENCE LAYER
// ======================
// Loads database tracking structure dynamically from local JSON, maintaining states safely between restarts
let alerts = {};
function loadDatabase() {
  try {
    if (fs.existsSync(DB_PATH)) {
      const rawData = fs.readFileSync(DB_PATH, "utf8");
      alerts = JSON.parse(rawData);
    } else {
      alerts = {};
      saveDatabase();
    }
  } catch (error) {
    console.error("❌ Database initialization error:", error.message);
    alerts = {};
  }
}

function saveDatabase() {
  try {
    fs.writeFileSync(DB_PATH, JSON.stringify(alerts, null, 2), "utf8");
  } catch (error) {
    console.error("❌ Database save tracking failed:", error.message);
  }
}

// Initial Database Execution
loadDatabase();

// Reusable Navigation Layout Template
const mainMenu = Markup.keyboard([
  ["📊 Check Prices", "🔔 Set Alert"],
  ["📋 My Alerts", "🗑 Delete Alert"],
  ["❓ Help"]
]).resize();

// ======================
// BOT COMMAND ACTIONS
// ======================
bot.command("start", (ctx) => {
  return ctx.reply(
    "📈 Welcome to OcLabz Crypto Price Bot!\n\nTrack live cryptocurrency prices directly on Telegram with automated background scanning.\n\nChoose an option below to start.",
    mainMenu
  );
});

// Check Prices Interactive Logic
bot.hears("📊 Check Prices", async (ctx) => {
  try {
    const response = await axios.get(
      "https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum,solana,binancecoin&vs_currencies=usd"
    );
    const prices = response.data;

    ctx.reply(
`📈 Live Crypto Prices

₿ Bitcoin: $${prices.bitcoin.usd.toLocaleString()}
⟠ Ethereum: $${prices.ethereum.usd.toLocaleString()}
◎ Solana: $${prices.solana.usd.toLocaleString()}
💎 BNB: $${prices.binancecoin.usd.toLocaleString()}

🔄 Powered by CoinGecko`,
      mainMenu
    );
  } catch (error) {
    ctx.reply("❌ Unable to fetch current market metrics. Please try again shortly.", mainMenu);
  }
});

// Set Alert Initialization Step
bot.hears("🔔 Set Alert", (ctx) => {
  const id = ctx.from.id.toString();

  if (!alerts[id]) {
    alerts[id] = { savedAlerts: [] };
  }

  alerts[id].step = "coin";
  saveDatabase();

  ctx.reply(
    "Choose Asset:",
    Markup.keyboard([
      ["₿ Bitcoin"],
      ["⟠ Ethereum"],
      ["◎ Solana"],
      ["💎 BNB"]
    ]).resize()
  );
});

// Query Active User Custom Targets
bot.hears("📋 My Alerts", (ctx) => {
  const id = ctx.from.id.toString();

  if (!alerts[id] || !alerts[id].savedAlerts || alerts[id].savedAlerts.length === 0) {
    return ctx.reply("📋 You don't have any active alerts configured yet.", mainMenu);
  }

  let message = "📋 Your Active Alerts\n\n";
  alerts[id].savedAlerts.forEach((alert, index) => {
    const conditionText = alert.type === "above" ? "📈 Above" : "📉 Below";
    message += `${index + 1}. ${alert.coin} (${conditionText}) → $${alert.price.toLocaleString()}\n`;
  });

  ctx.reply(message, mainMenu);
});

// Clear Selected Alert Workflow Index
bot.hears("🗑 Delete Alert", (ctx) => {
  const id = ctx.from.id.toString();

  if (!alerts[id] || !alerts[id].savedAlerts || alerts[id].savedAlerts.length === 0) {
    return ctx.reply("📭 You don't have any targets running to delete.", mainMenu);
  }

  let message = "🗑 Reply with the reference index number of the alert you want to wipe:\n\n";
  alerts[id].savedAlerts.forEach((alert, index) => {
    const cond = alert.type === "above" ? "Above" : "Below";
    message += `${index + 1}. ${alert.coin} (${cond}) → $${alert.price.toLocaleString()}\n`;
  });

  alerts[id].step = "delete";
  saveDatabase();

  ctx.reply(message, Markup.removeKeyboard());
});

// Menu Support Context Fallback
bot.hears("❓ Help", (ctx) => {
  ctx.reply(
`❓ System Utility Documentation

📊 Check Prices
Returns instantaneous spot price validations across tracked digital assets.

🔔 Set Alert
Construct unlimited background watcher evaluations evaluating custom threshold targets.

📋 My Alerts / Delete Alert
Audit configuration conditions or dynamically remove target arrays cleanly from disk metrics.`,
    mainMenu
  );
});

// ======================
// CONVERSATIONAL STEP WIZARDS
// ======================
bot.on("text", (ctx) => {
  const id = ctx.from.id.toString();
  if (!alerts[id] || !alerts[id].step) return;

  // Process Alert Deletion Execution
  if (alerts[id].step === "delete") {
    const number = Number(ctx.message.text);

    if (isNaN(number) || number < 1 || number > alerts[id].savedAlerts.length) {
      return ctx.reply("❌ Invalid alert identification key reference. Please evaluate input value range.");
    }

    const deletedAlert = alerts[id].savedAlerts.splice(number - 1, 1)[0];
    alerts[id].step = "";
    saveDatabase();

    return ctx.reply(
`✅ Target Configuration Cleared!

Asset: ${deletedAlert.coin}
Trigger: Run ${deletedAlert.type === "above" ? "Above" : "Below"}
Value: $${deletedAlert.price.toLocaleString()}`,
      mainMenu
    );
  }

  // Configuration Step 1: Asset Assignment Verification
  if (alerts[id].step === "coin") {
    alerts[id].coin = ctx.message.text;
    alerts[id].step = "condition";
    saveDatabase();

    return ctx.reply(
      "Choose your background alert parameter filter metric:",
      Markup.keyboard([
        ["📈 Above Price"],
        ["📉 Below Price"]
      ]).resize()
    );
  }

  // Configuration Step 2: Direction Assessment Evaluation
  if (alerts[id].step === "condition") {
    if (ctx.message.text === "📈 Above Price") {
      alerts[id].condition = "above";
    } else if (ctx.message.text === "📉 Below Price") {
      alerts[id].condition = "below";
    } else {
      return ctx.reply("Please leverage system interaction layout controls selection arrays explicitly.");
    }

    alerts[id].step = "price";
    saveDatabase();

    return ctx.reply(
      "💰 Enter your execution target boundary price in USD equivalent integers.\n\nExample:\n98250",
      Markup.removeKeyboard()
    );
  }

  // Configuration Step 3: Array Boundary Storage Commit
  if (alerts[id].step === "price") {
    const targetPrice = Number(ctx.message.text.replace(/[^0-9.]/g, ""));

    if (isNaN(targetPrice) || targetPrice <= 0) {
      return ctx.reply("❌ Please supply a strictly positive numerical value format asset valuation string.");
    }

    alerts[id].savedAlerts.push({
      coin: alerts[id].coin,
      price: targetPrice,
      type: alerts[id].condition
    });

    alerts[id].step = ""; // Clear process state tracking cleanly
    saveDatabase();

    return ctx.reply(
`✅ Persistent Monitoring Alert Configured

Asset: ${alerts[id].coin}
Condition: Notify When ${alerts[id].condition === "above" ? "Above" : "Below"} Target
Boundary Target: $${targetPrice.toLocaleString()}

System monitoring profiles contain ${alerts[id].savedAlerts.length} active tracker parameters. background processes will flag updates instantly upon detection validation paths.`,
      mainMenu
    );
  }
});

// ======================
// BACKGROUND WORKER ENGINE (REAL-TIME POLLING CHANNELS)
// ======================
setInterval(async () => {
  try {
    const response = await axios.get(
      "https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum,solana,binancecoin&vs_currencies=usd"
    );
    const prices = response.data;
    let databaseModified = false;

    for (const userId in alerts) {
      if (!alerts[userId].savedAlerts || alerts[userId].savedAlerts.length === 0) continue;

      const initialLength = alerts[userId].savedAlerts.length;
      
      alerts[userId].savedAlerts = alerts[userId].savedAlerts.filter((alert) => {
        let currentPrice = 0;

        if (alert.coin.includes("Bitcoin")) currentPrice = prices.bitcoin.usd;
        else if (alert.coin.includes("Ethereum")) currentPrice = prices.ethereum.usd;
        else if (alert.coin.includes("Solana")) currentPrice = prices.solana.usd;
        else if (alert.coin.includes("BNB")) currentPrice = prices.binancecoin.usd;

        if (currentPrice === 0) return true; // Retain state logic if tracking index misses validation points

        const triggeredAbove = alert.type === "above" && currentPrice >= alert.price;
        const triggeredBelow = alert.type === "below" && currentPrice <= alert.price;

        if (triggeredAbove || triggeredBelow) {
          const arrowDirection = alert.type === "above" ? "📈" : "📉";
          
          bot.telegram.sendMessage(
            userId,
            `🚨 Crypto Price Target Hit!\n\n${alert.coin} crossed your designated boundary parameters.\n\n🎯 Target Threshold: $${alert.price.toLocaleString()} (${alert.type === "above" ? "Or Above" : "Or Below"})\n${arrowDirection} Exact Value Checked: *$${currentPrice.toLocaleString()}*`
          ).catch((err) => console.error(`⚠️ Failed to push updates to ${userId}:`, err.message));

          databaseModified = true;
          return false; // Safely drop match threshold instances out of active queue records
        }

        return true;
      });

      if (alerts[userId].savedAlerts.length !== initialLength) {
        databaseModified = true;
      }
    }

    if (databaseModified) {
      saveDatabase();
    }
  } catch (error) {
    console.error("⚠️ Background synchronization engine logging error exception:", error.message);
  }
}, 60000);

// Run Instance Application Loop
bot.launch().then(() => {
  console.log("✅ OcLabz Engine Activation Complete.");
  console.log("🖥 Persistent Database JSON sync mapping verified active.");
});

// Safe Process Intercept Handlers
process.once("SIGINT", () => bot.stop("SIGINT"));
process.once("SIGTERM", () => bot.stop("SIGTERM"));
// Tiny express/http server tweak to satisfy Render's Web Service port requirements
const http = require("http");
const PORT = process.env.PORT || 3000;
http.createServer((req, res) => {
  res.writeHead(200, { "Content-Type": "text/plain" });
  res.end("Bot is running active!");
}).listen(PORT, () => {
  console.log(`📡 Port tracking active on port ${PORT}`);
});