var __defProp = Object.defineProperty;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __esm = (fn, res) => function __init() {
  return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// src/config.js
import { mkdirSync } from "fs";
import path from "path";
function ensureDirs() {
  mkdirSync(CACHE_DIR, { recursive: true });
  mkdirSync("./logs", { recursive: true });
}
function envList(name, fallback = []) {
  const raw = (process.env[name] || "").trim();
  if (!raw) return fallback;
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v.map(Number).filter((n) => !Number.isNaN(n)) : fallback;
  } catch {
    return raw.replace(/[\[\]]/g, "").split(",").map((s) => Number(s.trim())).filter((n) => n && !Number.isNaN(n));
  }
}
function envBool(name, fallback = false) {
  const raw = (process.env[name] || "").trim().toLowerCase();
  if (!raw) return fallback;
  return ["1", "true", "on", "sim", "yes"].includes(raw);
}
var DATA_DIR, CACHE_DIR, LOGIN_FILE, DB_FILE;
var init_config = __esm({
  "src/config.js"() {
    DATA_DIR = path.resolve(process.env.DATA_DIR || ".");
    CACHE_DIR = path.join(DATA_DIR, "cache");
    LOGIN_FILE = path.join(CACHE_DIR, "login.json");
    DB_FILE = path.join(DATA_DIR, "database.db");
  }
});

// src/core/Database.js
var Database_exports = {};
__export(Database_exports, {
  sequelize: () => sequelize
});
import { Sequelize } from "sequelize";
var sequelize;
var init_Database = __esm({
  "src/core/Database.js"() {
    init_config();
    sequelize = new Sequelize({
      dialect: "sqlite",
      storage: DB_FILE,
      logging: false
    });
  }
});

// src/services/logger.js
import { createLogger, format, transports } from "winston";
function setupLogger() {
  const logPackets = envBool("LOG_PACKETS", false);
  const out = [new transports.Console()];
  if (envBool("LOG_FILE", false)) out.push(new transports.File({ filename: "./logs/app.log", maxsize: 5e6, maxFiles: 2 }));
  const logger = createLogger({
    format: format.combine(
      format.timestamp({ format: "DD-MM-YYYY HH:mm:ss" }),
      format.printf(({ timestamp, message }) => `[${timestamp}]: ${redact(message)}`)
    ),
    transports: out
  });
  const info = logger.info.bind(logger);
  logger.info = (msg, ...rest) => {
    if (!logPackets && typeof msg === "string" && (msg.startsWith("<< ") || msg.startsWith(">> "))) return logger;
    return info(msg, ...rest);
  };
  return logger;
}
var SECRET_ATTRS, redact;
var init_logger = __esm({
  "src/services/logger.js"() {
    init_config();
    SECRET_ATTRS = /\b(a|k|k1|k2|k3|p|pw|apikey)="[^"]*"/g;
    redact = (msg) => String(msg).replace(SECRET_ATTRS, '$1="***"');
  }
});

// src/services/state.js
var BotState;
var init_state = __esm({
  "src/services/state.js"() {
    init_config();
    BotState = class {
      constructor() {
        this.ws = null;
        this.isLoggingIn = false;
        this.isConnected = false;
        this.chatInfo = {};
        this.badwords = [];
        this.loginInfo = {};
        this.settings = {};
        this.commands = {};
        this.usersFlood = {};
        this.users = /* @__PURE__ */ new Map();
        this.userKicks = /* @__PURE__ */ new Map();
        this.lastMessageUserId = null;
        this.lastMessageTimestamp = 0;
        this.envData = {
          username: process.env.BOT_USER,
          apiKey: process.env.BOT_APIKEY,
          chat: process.env.BOT_CHAT,
          language: process.env.CHAT_LANGUAGE,
          chatId: Number(process.env.BOT_CHAT_ID) || 0,
          websocketUrl: process.env.WEBSOCKET_URL || "wss://bots.xat.com/v2",
          websocketOrigin: process.env.WEBSOCKET_ORIGIN || "https://xat.com",
          openaiApiKey: process.env.OPENAI_KEY,
          owners: envList("BOT_OWNERS"),
          disabledPowers: envList("DISABLED_POWERS", [29])
        };
      }
      /**
       * Adds or updates a user in the users map.
       * @param {number} id User ID to add.
       * @param {User} user User instance to add.
       */
      addUser(id, user) {
        this.users.set(id, user);
      }
      /**
       * Increments kick count for a user and returns the new count.
       * @param {number} userId
       * @return {number}
       */
      incrementKick(userId) {
        const kicks = (this.userKicks.get(userId) || 0) + 1;
        this.userKicks.set(userId, kicks);
        return kicks;
      }
      /**
       * Gets the current kick count for a user.
       * @param {number} userId
       * @return {number}
       */
      getKicks(userId) {
        return this.userKicks.get(userId) || 0;
      }
      /**
       * Resets the kick count for a user.
       * @param {number} userId
       */
      resetKicks(userId) {
        this.userKicks.set(userId, 0);
      }
      /**
       * Removes a user from the users map by ID.
       * @param {number} userId User ID to remove.
       */
      removeUser(userId) {
        this.users.delete(userId);
      }
      /**
       * Gets a user by ID from the users map.
       * @param {number} userId User ID to retrieve.
       * @return {User|undefined}
       */
      getUser(userId) {
        return this.users.get(userId);
      }
    };
  }
});

// src/utils/helpers.js
function runIfConnected(fn, bot2, interval) {
  setInterval(async () => {
    if (bot2.state.isConnected && bot2.state.ws) {
      await fn();
    }
  }, interval);
}
var xmlToArray, sanitize, unsanitize, parseUser;
var init_helpers = __esm({
  "src/utils/helpers.js"() {
    xmlToArray = (data) => {
      const packets = [];
      const regex = /<(.*?)\/>/g;
      let match;
      while ((match = regex.exec(data)) !== null) {
        const packet = match[1];
        const [type, ...attrs] = packet.split(" ");
        if (packet.includes("<")) continue;
        const values = {};
        const attrRegex = /([a-z0-9]+)="(.*?)"/gi;
        let attrMatch;
        while ((attrMatch = attrRegex.exec(attrs.join(" "))) !== null) {
          values[attrMatch[1]] = unsanitize(attrMatch[2].trim());
        }
        packets.push([type, values]);
      }
      return packets;
    };
    sanitize = (data) => {
      return data.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
    };
    unsanitize = (data) => {
      return data.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'");
    };
    parseUser = (id) => {
      return parseInt(
        id.includes("_") ? id.split("_")[0] : id
      );
    };
  }
});

// src/services/websocket.js
import { WebSocket } from "ws";
function WebSocketData(bot2, room = 0) {
  const current = bot2.state.ws;
  if (current && (current.readyState === WebSocket.OPEN || current.readyState === WebSocket.CONNECTING)) {
    return current;
  }
  if (bot2.state.isLoggingIn) room = 3;
  const ws = new WebSocket(bot2.state.envData.websocketUrl, {
    headers: {
      "Origin": bot2.state.envData.websocketOrigin,
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
    },
    handshakeTimeout: 2e4
  });
  ws.on("open", async () => {
    if (bot2.state.ws !== ws) return ws.terminate();
    bot2.state.isConnected = true;
    bot2.state.lastPong = Date.now();
    bot2.state.users?.clear?.();
    await bot2.send("y", {
      r: room > 0 ? room : bot2.state.chatInfo.id,
      v: 0,
      u: bot2.state.loginInfo.i || 2
    });
  });
  ws.on("pong", () => {
    bot2.state.lastPong = Date.now();
  });
  ws.on("message", async (data) => {
    if (bot2.state.ws !== ws) return;
    bot2.state.lastPong = Date.now();
    try {
      bot2.logger.info(`<< ${data}`);
      const packets = xmlToArray(data.toString());
      for (const [type, packet] of packets) {
        await bot2.packetHandler.handle(type, packet);
      }
    } catch (error) {
      bot2.logger.error(`Packet error: ${error.message} - ${error.stack}`);
    }
  });
  ws.on("close", (code) => {
    if (bot2.state.ws !== ws) return;
    bot2.logger.info(`Conex\xE3o fechada (c\xF3digo ${code}).`);
    bot2.state.isConnected = false;
    bot2.state.inChat = false;
    bot2.state.ws = null;
    bot2.scheduleReconnect();
  });
  ws.on("error", (error) => {
    bot2.logger.error(`WebSocket error: ${error.message}`);
  });
  return ws;
}
var init_websocket = __esm({
  "src/services/websocket.js"() {
    init_helpers();
  }
});

// src/api/XatBlogAPI.js
import axios from "axios";
var XatBlogAPI;
var init_XatBlogAPI = __esm({
  "src/api/XatBlogAPI.js"() {
    XatBlogAPI = class {
      /**
       * Initializes XatBlogAPI client.
       */
      constructor() {
        this.baseUrl = "https://api.xatblog.net/";
        this.client = axios.create({
          baseURL: this.baseUrl,
          headers: {
            "Accept": "application/json",
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
          }
        });
      }
      /**
       * Sends a GET request to the specified API path.
       * @param {string} path API endpoint path.
       * @return {Promise<Object>} Decoded JSON response or error object.
       */
      async sendRequest(path2) {
        try {
          const response = await this.client.get(path2);
          return response.data || { error: "Failed to decode JSON response" };
        } catch (error) {
          return { error: "Failed to send request" };
        }
      }
      /**
       * Gets the latest blog posts.
       * @return {Promise<Object>} Decoded JSON response or error object.
       */
      async latest() {
        return await this.sendRequest("latest");
      }
      /**
       * Gets power prices.
       * @return {Promise<Object>} Decoded JSON response or error object.
       */
      async prices() {
        return await this.sendRequest("prices");
      }
      /**
       * Gets the countdown info.
       * @return {Promise<Object>} Decoded JSON response or error object.
       */
      async countdown() {
        return await this.sendRequest("countdown");
      }
      /**
       * Gets promoted chats.
       * @return {Promise<Object>} Decoded JSON response or error object.
       */
      async promoted() {
        return await this.sendRequest("promoted");
      }
      /**
       * Gets active pawns.
       * @return {Promise<Object>} Decoded JSON response or error object.
       */
      async activePawns() {
        return await this.sendRequest("activepawns");
      }
      /**
       * Converts regname to ID.
       * @param {string} username Regname to convert.
       * @return {Promise<Object>} Decoded JSON response or error object.
       */
      async regToId(username) {
        return await this.sendRequest(`reg2id/${username}`);
      }
      /**
       * Converts ID to regname.
       * @param {number|string} id ID to convert.
       * @return {Promise<Object>} Decoded JSON response or error object.
       */
      async idToReg(id) {
        return await this.sendRequest(`id2reg/${id}`);
      }
      /**
       * Gets name price.
       * @param {string} username Username to check.
       * @return {Promise<Object>} Decoded JSON response or error object.
       */
      async namePrice(username) {
        return await this.sendRequest(`nameprice/${username}`);
      }
      /**
       * Gets chat price.
       * @param {string} chatname Chat name to check.
       * @return {Promise<Object>} Decoded JSON response or error object.
       */
      async chatPrice(chatname) {
        return await this.sendRequest(`chatprice/${chatname}`);
      }
      /**
       * Gets chat info.
       * @param {string} chatname Chat name to check.
       * @return {Promise<Object>} Decoded JSON response or error object.
       */
      async chatInfo(chatname) {
        return await this.sendRequest(`chatinfo/${chatname}`);
      }
      /**
       * Searches for a power.
       * @param {string} powername Power name to search.
       * @return {Promise<Object>} Decoded JSON response or error object.
       */
      async powerSearch(powername) {
        return await this.sendRequest(`powersearch/${powername}`);
      }
      /**
       * Gets power info.
       * @param {string} powername Power name to check.
       * @return {Promise<Object>} Decoded JSON response or error object.
       */
      async powerInfo(powername) {
        return await this.sendRequest(`powerinfo/${powername}`);
      }
      /**
       * Gets power logs.
       * @param {string} powername Power name to check.
       * @return {Promise<Object>} Decoded JSON response or error object.
       */
      async powerLogs(powername) {
        return await this.sendRequest(`powerlogs/${powername}`);
      }
      /**
       * Gets promo price.
       * @param {number} hours Number of hours.
       * @param {string} [language] Language code (default 'en').
       * @return {Promise<Object>} Decoded JSON response or error object.
       */
      async promoPrice(hours, language = "en") {
        return await this.sendRequest(`promoprice/${hours}/${language}`);
      }
      /**
       * Converts days to xats.
       * @param {number} amount Number of days.
       * @return {Promise<Object>} Decoded JSON response or error object.
       */
      async daysToXats(amount) {
        return await this.sendRequest(`dx/${amount}`);
      }
      /**
       * Converts xats to days.
       * @param {number} amount Number of xats.
       * @return {Promise<Object>} Decoded JSON response or error object.
       */
      async xatsToDays(amount) {
        return await this.sendRequest(`x2d/${amount}`);
      }
      /**
       * Verifies a banner URL.
       * @param {string} url Banner URL to verify.
       * @return {Promise<Object>} Decoded JSON response or error object.
       */
      async verifyBanner(url) {
        return await this.sendRequest(`verifybanner/${url}`);
      }
      /**
       * Gets user gifts.
       * @param {string|number} userOrId User regname or ID.
       * @return {Promise<Object>} Decoded JSON response or error object.
       */
      async userGifts(userOrId) {
        return await this.sendRequest(`usergifts/${userOrId}`);
      }
      /**
       * Gets jinx list.
       * @param {string|null} [powername] Power name (optional).
       * @return {Promise<Object>} Decoded JSON response or error object.
       */
      async jinxList(powername = null) {
        return await this.sendRequest(powername ? `jinxlist/${powername}` : "jinxlist");
      }
    };
  }
});

// src/handlers/ChatConnectionHandler.js
var ChatConnectionHandler_default;
var init_ChatConnectionHandler = __esm({
  "src/handlers/ChatConnectionHandler.js"() {
    ChatConnectionHandler_default = {
      name: "y",
      // Packet name
      /**
       * Chat main connection
       * @param {object} bot - Bot instance
       * @param {object} packet - Packet data
       */
      async execute(bot2, packet) {
        if (!packet.i) {
          return;
        }
        if (bot2.state.isLoggingIn) {
          return await bot2.send("v", {
            n: bot2.state.envData.username,
            a: bot2.state.envData.apiKey
          });
        }
        if (!bot2.state.loginInfo.k1) return;
        const j2Packet = {
          cb: packet.c,
          Y: 2,
          l5: 65535,
          l4: 500,
          l3: 500,
          l2: 0,
          y: packet.i,
          k: bot2.state.loginInfo.k1,
          k3: bot2.state.loginInfo.k3,
          d1: bot2.state.loginInfo.d1 || false,
          z: "m1.67,3",
          p: 0,
          c: bot2.state.chatInfo.id,
          f: 0,
          u: bot2.state.loginInfo.i
        };
        if (bot2.state.envData.disabledPowers) {
          for (const k of bot2.state.envData.disabledPowers) {
            const subid = Math.pow(2, k % 32);
            const section = "m" + (k >> 5);
            if (j2Packet[section]) {
              j2Packet[section] += subid;
            } else {
              j2Packet[section] = subid;
            }
          }
        }
        j2Packet.d0 = bot2.state.loginInfo.d0 || false;
        for (let i = 2; i <= 35; i++) {
          const pid = "d" + i;
          if (bot2.state.loginInfo[pid]) {
            j2Packet[pid] = bot2.state.loginInfo[pid];
          }
        }
        j2Packet.dO = bot2.state.loginInfo.dO || false;
        j2Packet.dx = bot2.state.loginInfo.dx || false;
        j2Packet.dt = bot2.state.loginInfo.dt || false;
        j2Packet.N = bot2.state.loginInfo.n;
        j2Packet.n = `${bot2.state.settings.nick}##${bot2.state.settings.status}`;
        j2Packet.a = `${bot2.state.settings.avatar}#${bot2.state.settings.pcback}`;
        j2Packet.h = bot2.state.settings.home;
        j2Packet.v = bot2.state.loginInfo.d1 ? 1 : 0;
        j2Packet.W = Buffer.from(
          JSON.stringify({
            Pcplus: bot2.state.settings.pcplus,
            avatarSettings: Buffer.from(
              JSON.stringify({
                avatareffect: bot2.state.settings.avatareffect,
                avatarframe: bot2.state.settings.avatarframe,
                avatarspeed: bot2.state.settings.avatarspeed,
                avatarcolor: bot2.state.settings.avatarcolor
              })
            ).toString("base64"),
            Stealth: bot2.state.settings.stealth === "on" ? "enable" : "disable",
            StatusFx: Buffer.from(
              JSON.stringify({
                effect: bot2.state.settings.statusfx_effect,
                speed: bot2.state.settings.statusfx_speed,
                status2: bot2.state.settings.statusfx_status2,
                waveFrequency: bot2.state.settings.statusfx_wave_frequency
              })
            ).toString("base64"),
            pstyle: Buffer.from(
              JSON.stringify({
                pstyle: bot2.state.settings.pstyle_image,
                pstylecol: bot2.state.settings.pstyle_color,
                pstyleicon: bot2.state.settings.pstyle_icons === "true" ? false : true,
                pstylegradient: bot2.state.settings.pstyle_grad,
                pstylePos: "",
                pstyleVersion: "0.666z"
              })
            ).toString("base64")
          })
        ).toString("base64");
        await bot2.send("j2", j2Packet);
      }
    };
  }
});

// src/handlers/ChatControllerHandler.js
var ChatControllerHandler_default;
var init_ChatControllerHandler = __esm({
  "src/handlers/ChatControllerHandler.js"() {
    ChatControllerHandler_default = {
      name: "c",
      // Packet name
      /**
       * Chat controller (bans, kicks, etc)
       * @param {object} bot - Bot instance
       * @param {object} packet - Packet data
      */
      async execute(bot2, packet) {
        if (["/u", "/k", "/g"].includes(packet.t?.substr(0, 2)) && packet.d === bot2.state.loginInfo.i) {
          await bot2.restart();
        }
      }
    };
  }
});

// src/handlers/DoneHandler.js
var DoneHandler_default;
var init_DoneHandler = __esm({
  "src/handlers/DoneHandler.js"() {
    DoneHandler_default = {
      name: "done",
      // Packet name
      /**
       * Connected to chat
       * @param {object} bot - Bot instance
       * @param {object} packet - Packet data
      */
      async execute(bot2, packet) {
        bot2.state.isConnected = true;
        bot2.onReady();
      }
    };
  }
});

// src/handlers/DuplicateHandler.js
var DuplicateHandler_default;
var init_DuplicateHandler = __esm({
  "src/handlers/DuplicateHandler.js"() {
    DuplicateHandler_default = {
      name: "dup",
      // Packet name
      /**
       * Duplicate connection: the same xat account logged in somewhere else.
       * @param {object} bot - Bot instance
       * @param {object} packet - Packet data
      */
      async execute(bot2, packet) {
        bot2.logger.error("DUP: a mesma conta entrou no chat em outro lugar (bot rodando no PC tamb\xE9m?). Reiniciando em 60s.");
        bot2.state.ws = null;
        setTimeout(() => process.exit(1), 6e4);
      }
    };
  }
});

// src/handlers/IdleConnectionHandler.js
var IdleConnectionHandler_default;
var init_IdleConnectionHandler = __esm({
  "src/handlers/IdleConnectionHandler.js"() {
    IdleConnectionHandler_default = {
      name: "idle",
      // Packet name
      /**
       * Disconnected due to inactivity
       * @param {object} bot - Bot instance
       * @param {object} packet - Packet data
      */
      async execute(bot2, packet) {
        await bot2.restart();
      }
    };
  }
});

// src/handlers/KissTransferGiftHandler.js
var KissTransferGiftHandler_default;
var init_KissTransferGiftHandler = __esm({
  "src/handlers/KissTransferGiftHandler.js"() {
    KissTransferGiftHandler_default = {
      name: "a",
      // Packet name
      /**
       * Kisses, gifts and transfers
       * @param {object} bot - Bot instance
       * @param {object} packet - Packet data
      */
      async execute(bot2, packet) {
        if (packet.k === "T") {
          await bot2.relogin();
        }
      }
    };
  }
});

// src/handlers/LoginErrorHandler.js
import { writeFile } from "fs/promises";
var LoginErrorHandler_default;
var init_LoginErrorHandler = __esm({
  "src/handlers/LoginErrorHandler.js"() {
    init_config();
    LoginErrorHandler_default = {
      name: "v",
      // Packet name
      /**
       * Login, relogin and errors
       * @param {object} bot - Bot instance
       * @param {object} packet - Packet data
      */
      async execute(bot2, packet) {
        if (packet.e) {
          if ([21, 36].includes(parseInt(packet.e))) {
            return await bot2.connect();
          }
          bot2.logger.error(`Erro de login no xat: ${packet.e}. Confira BOT_USER e BOT_APIKEY. Nova tentativa em 5 minutos.`);
          await writeFile(LOGIN_FILE, "{}");
          setTimeout(() => process.exit(1), 5 * 60 * 1e3);
          return;
        }
        if (packet.n) {
          await writeFile(LOGIN_FILE, JSON.stringify(packet));
          bot2.state.loginInfo = packet;
          if (bot2.state.isLoggingIn) {
            bot2.state.isLoggingIn = false;
            bot2.logger.info(`Login feito como ${packet.n} (ID ${packet.i}). Entrando no chat...`);
            bot2.restart();
          }
        }
      }
    };
  }
});

// src/handlers/LogoutHandler.js
import { writeFile as writeFile2 } from "fs/promises";
var LogoutHandler_default;
var init_LogoutHandler = __esm({
  "src/handlers/LogoutHandler.js"() {
    init_config();
    LogoutHandler_default = {
      name: "logout",
      // Packet name
      /**
       * Got an error
       * @param {object} bot - Bot instance
       * @param {object} packet - Packet data
      */
      async execute(bot2, packet) {
        const error = (packet.e || "").toLowerCase();
        if (["e03", "e16", "f011", "e43", "e45"].includes(error)) {
          if (error === "e45") {
            bot2.logger.error("A conta est\xE1 banida temporariamente do xat. Nova tentativa em 30 minutos.");
            setTimeout(() => process.exit(1), 30 * 60 * 1e3);
            return;
          }
          return await bot2.connect();
        }
        bot2.logger.error(`xat desconectou o bot (${packet.e}). Fazendo login de novo em 15s...`);
        await writeFile2(LOGIN_FILE, "{}");
        bot2.state.loginInfo = {};
        bot2.state.isLoggingIn = true;
        setTimeout(() => bot2.restart(), 15e3);
      }
    };
  }
});

// src/games/Bingo.js
var Bingo_exports = {};
__export(Bingo_exports, {
  Bingo: () => Bingo,
  TEXTOS: () => TEXTOS
});
import { randomInt } from "crypto";
var TEXTOS, SEP, RE_CARTELA, Bingo;
var init_Bingo = __esm({
  "src/games/Bingo.js"() {
    TEXTOS = {
      jogadores: "Jogadores dessa rodada ({total}): {nomes}",
      semJogadores: "Ningu\xE9m na sala tem cartela no nick. Coloquem os 4 n\xFAmeros no nick (ex.: 05 12 51 69) e usem *startb de novo.",
      contagem: "Bingo come\xE7ando em {s} segundos! Preparem as cartelas.",
      continuando: "Bingo continuando em {s} segundos!",
      raia: "---------------------------------",
      conferindo: "Conferindo poss\xEDvel ganhador! tenha paci\xEAncia (D#)",
      ganhou: "{nome} Parab\xE9ns, voc\xEA ganhou! (clap#)",
      naoGanhou: "{nome}, ainda n\xE3o! Faltam: {faltam}.",
      rodadaCompleta: "Temos os {max} ganhadores da rodada! Use *stopb para encerrar.",
      acabou: "Sa\xEDram todos os 90 n\xFAmeros! Use *stopb para encerrar.",
      resumo: "Ganhadores da rodada: {lista}",
      semGanhadores: "Nenhum ganhador nesta rodada.",
      finalizado: "Bingo Finalizado! Tente outra vez (smirk#)",
      // Avisos em PM (não atrapalham o chat):
      foraDaRodada: "{nome}, voc\xEA n\xE3o est\xE1 nesta rodada: s\xF3 vale quem estava na sala com a cartela no nick quando o bingo come\xE7ou.",
      jaGanhou: "{nome}, voc\xEA j\xE1 ganhou nesta rodada!",
      outroConferindo: "{nome}, j\xE1 estamos conferindo outro jogador. Se voc\xEA completou, escreva rav de novo quando o bingo voltar."
    };
    SEP = "[\\s\\-*_.,/|:;+]+";
    RE_CARTELA = new RegExp(`(?<![\\dA-Za-z\xC0-\xFF])(\\d{1,2})${SEP}(\\d{1,2})${SEP}(\\d{1,2})${SEP}(\\d{1,2})(?!\\d)`, "g");
    Bingo = class _Bingo {
      constructor(bot2) {
        this.bot = bot2;
        this.estado = "parado";
        this.sorteados = [];
        this.timer = null;
        this.jogadores = /* @__PURE__ */ new Map();
        this.ganhadores = [];
        this.conferindoId = null;
        this.maxGanhadores = Math.max(1, Number(process.env.BINGO_GANHADORES) || 5);
        this.intervalo = Math.max(1e3, Number(process.env.BINGO_INTERVALO_MS) || 5e3);
        this.contagem = Math.max(0, Number(process.env.BINGO_CONTAGEM_MS ?? 5e3));
        this.esperaConferir = Math.max(0, Number(process.env.BINGO_CONFERIR_MS ?? 1e4));
      }
      /** Enquanto o bingo está ativo, os anúncios de ranking esperam. */
      get ativo() {
        return this.estado !== "parado";
      }
      get c() {
        return this.bot.state.settings?.char || "*";
      }
      async falar(texto) {
        try {
          await this.bot.sendMessage(texto);
        } catch (e) {
          this.bot.logger.error(`Bingo: falha ao enviar (${e.message})`);
        }
      }
      async pm(xatID, texto) {
        try {
          await this.bot.reply(texto, xatID, "pm");
        } catch {
        }
      }
      parar() {
        clearTimeout(this.timer);
        this.timer = null;
      }
      agendar(ms = this.intervalo) {
        this.parar();
        this.timer = setTimeout(() => this.sortear(), ms);
      }
      nomeDe(xatID) {
        const j = this.jogadores.get(Number(xatID));
        if (j) return j.nome;
        const user = this.bot.state.getUser?.(Number(xatID));
        return user?.getRegname?.() || _Bingo.nomeSemCartela(user?.getNick?.() || "") || String(xatID);
      }
      /** Quem está na sala agora com 4 números válidos no nick. */
      registrarJogadores() {
        const meuId = Number(this.bot.state.loginInfo?.i);
        const out = /* @__PURE__ */ new Map();
        for (const [id, user] of this.bot.state.users || []) {
          if (Number(id) === meuId) continue;
          const nick = user?.getNick?.() || "";
          const cartela = _Bingo.cartela(nick);
          if (!cartela) continue;
          const nome = user?.getRegname?.() || _Bingo.nomeSemCartela(nick) || String(id);
          out.set(Number(id), { nome, cartela });
        }
        return out;
      }
      /** Manda uma lista em mensagens curtas (o xat corta mensagem grande). */
      async falarLista(cabecalho, itens) {
        let atual = cabecalho;
        for (const item of itens) {
          const pedaco = (atual === cabecalho ? "" : ", ") + item;
          if ((atual + pedaco).length > 180 && atual !== cabecalho) {
            await this.falar(atual + ",");
            atual = item;
          } else atual += pedaco;
        }
        await this.falar(atual);
      }
      /** Contagem → raia → começa a sortear. Usado no início e ao continuar. */
      async contarERodar(texto) {
        this.estado = "contagem";
        await this.falar(texto.replace("{s}", Math.round(this.contagem / 1e3)));
        this.parar();
        this.timer = setTimeout(async () => {
          if (this.estado !== "contagem") return;
          await this.falar(TEXTOS.raia);
          this.estado = "rodando";
          this.agendar();
        }, this.contagem);
      }
      async iniciar() {
        if (this.ativo) return false;
        this.jogadores = this.registrarJogadores();
        if (!this.jogadores.size) {
          await this.falar(TEXTOS.semJogadores.replace("*", this.c));
          return "sem_jogadores";
        }
        this.sorteados = [];
        this.ganhadores = [];
        this.conferindoId = null;
        this.bot.logger.info(`Bingo iniciado com ${this.jogadores.size} jogadores: ${[...this.jogadores.values()].map((j) => `${j.nome} [${j.cartela.join(" ")}]`).join(", ")}`);
        await this.falarLista(TEXTOS.jogadores.replace("{total}", this.jogadores.size).replace("{nomes}", ""), [...this.jogadores.values()].map((j) => j.nome));
        await this.contarERodar(TEXTOS.contagem);
        return true;
      }
      async sortear() {
        if (this.estado !== "rodando") return;
        if (!this.bot.state.inChat) return this.agendar(2e3);
        const resto = [];
        for (let n2 = 1; n2 <= 90; n2++) if (!this.sorteados.includes(n2)) resto.push(n2);
        if (!resto.length) {
          this.estado = "pausado";
          await this.falar(TEXTOS.acabou.replace("*", this.c));
          return;
        }
        const n = resto[randomInt(resto.length)];
        this.sorteados.push(n);
        await this.falar(String(n));
        this.agendar();
      }
      /**
       * Alguém escreveu "rav". Só o primeiro é conferido: pausa, avisa,
       * e depois de 10s dá o resultado. Os outros recebem um aviso em PM.
       */
      async bingou(xatID) {
        const id = Number(xatID);
        if (this.estado === "pausado" && this.conferindoId !== null && this.conferindoId !== id && this.jogadores.has(id)) {
          await this.pm(id, TEXTOS.outroConferindo.replace("{nome}", this.nomeDe(id)));
          return false;
        }
        if (this.estado !== "rodando") return false;
        if (!this.jogadores.has(id)) {
          await this.pm(id, TEXTOS.foraDaRodada.replace("{nome}", this.nomeDe(id)));
          return false;
        }
        if (this.ganhadores.some((g) => g.id === id)) {
          await this.pm(id, TEXTOS.jaGanhou.replace("{nome}", this.nomeDe(id)));
          return false;
        }
        this.parar();
        this.estado = "pausado";
        this.conferindoId = id;
        this.bot.logger.info(`Bingo: ${this.nomeDe(id)} (ID ${id}) pediu bingo depois de ${this.sorteados.length} n\xFAmeros.`);
        await this.falar(TEXTOS.conferindo);
        this.timer = setTimeout(() => this.darResultado(id), this.esperaConferir);
        return true;
      }
      /** Confere pela cartela registrada no início (mudar o nick no meio não adianta). */
      conferirUsuario(xatID) {
        const j = this.jogadores.get(Number(xatID));
        if (!j) return { nome: String(xatID), cartela: null, resultado: "fora" };
        const faltam = j.cartela.filter((n) => !this.sorteados.includes(n));
        return { nome: j.nome, cartela: j.cartela, faltam, resultado: faltam.length ? "faltam" : "ganhou" };
      }
      async darResultado(id) {
        if (this.estado !== "pausado" || this.conferindoId !== id) return;
        this.conferindoId = null;
        const r = this.conferirUsuario(id);
        this.bot.logger.info(`Bingo: ${r.nome} cartela=${r.cartela?.join(" ")} \u2192 ${r.resultado}`);
        if (r.resultado === "ganhou") {
          this.ganhadores.push({ id, nome: r.nome, bolas: this.sorteados.length });
          await this.falar(TEXTOS.ganhou.replace("{nome}", r.nome));
          if (this.ganhadores.length >= this.maxGanhadores) {
            await this.falar(TEXTOS.rodadaCompleta.replace("{max}", this.maxGanhadores).replace("*", this.c));
          }
          return;
        }
        await this.falar(TEXTOS.naoGanhou.replace("{nome}", r.nome).replace("{faltam}", r.faltam.join(" ")));
        if (this.sorteados.length < 90) await this.contarERodar(TEXTOS.continuando);
      }
      /** *startg: contagem de 5s, raia e continua. */
      async continuar() {
        if (this.estado !== "pausado") return false;
        if (this.conferindoId !== null) return "conferindo";
        if (this.ganhadores.length >= this.maxGanhadores) return "completa";
        if (this.sorteados.length >= 90) return "acabou";
        await this.contarERodar(TEXTOS.continuando);
        return true;
      }
      /** *stopb: resumo dos ganhadores e fim. */
      async finalizar() {
        if (!this.ativo) return false;
        this.parar();
        this.estado = "parado";
        this.conferindoId = null;
        this.bot.logger.info(`Bingo finalizado depois de ${this.sorteados.length} n\xFAmeros. Ganhadores: ${this.ganhadores.map((g) => g.nome).join(", ") || "nenhum"}.`);
        if (this.ganhadores.length) {
          await this.falarLista(TEXTOS.resumo.replace("{lista}", ""), this.ganhadores.map((g, i) => `${i + 1}\xBA ${g.nome}`));
        } else {
          await this.falar(TEXTOS.semGanhadores);
        }
        await this.falar(TEXTOS.finalizado);
        return true;
      }
      /** "rav", "RAV", "Rav!" contam; "bem-vindo ao rav" não. */
      static ehBingo(texto) {
        return String(texto).toLowerCase().replace(/[^a-z]/g, "") === "rav";
      }
      /** Acha os 4 números no nick: "05 12 51 69", "05-12-51-69", "05*12*51*69"... */
      static cartela(nick) {
        const limpo = String(nick || "").split("##")[0].replace(/\([a-z][^)]*\)/gi, " ");
        let achou = null;
        RE_CARTELA.lastIndex = 0;
        for (let m; m = RE_CARTELA.exec(limpo); ) {
          const ns = m.slice(1, 5).map(Number);
          if (ns.every((n) => n >= 1 && n <= 90) && new Set(ns).size === 4) achou = ns;
          RE_CARTELA.lastIndex = m.index + 1;
        }
        return achou;
      }
      static nomeSemCartela(nick) {
        return String(nick || "").split("##")[0].replace(/\([a-z][^)]*\)/gi, " ").replace(RE_CARTELA, " ").replace(/\s+/g, " ").trim().replace(/[-*_.,/|:;+]+$/, "").trim();
      }
    };
  }
});

// src/handlers/MessageHandler.js
var MessageHandler_default;
var init_MessageHandler = __esm({
  "src/handlers/MessageHandler.js"() {
    init_helpers();
    init_Bingo();
    MessageHandler_default = {
      name: "m",
      // Packet name
      /**
       * Messages
       * @param {object} bot - Bot instance
       * @param {object} packet - Packet data
       */
      async execute(bot2, packet) {
        if (packet.s === "1" || packet.t[0] === "/") return;
        const userID = parseUser(packet.u);
        const message = packet.t.trim();
        if (!message) return;
        if (bot2.bingo?.ativo && Number(userID) !== Number(bot2.state.loginInfo?.i) && Bingo.ehBingo(message)) {
          await bot2.bingo.bingou(userID);
          return;
        }
        if (bot2.cartela?.ativo && Number(userID) !== Number(bot2.state.loginInfo?.i) && Bingo.ehBingo(message)) {
          await bot2.cartela.bingou(userID);
          return;
        }
        if (bot2.qq?.ativo && Bingo.ehBingo(message) && await bot2.qq.rav(userID)) return;
        if (message[0] === bot2.state.settings.char) {
          return await bot2.commandHandler.handle(
            message,
            userID,
            "main"
          );
        }
        if (bot2.state.settings.modFilters)
          await bot2.moderationFilters(userID, message);
      }
    };
  }
});

// src/handlers/PrivateMessageHandler.js
var PrivateMessageHandler_default;
var init_PrivateMessageHandler = __esm({
  "src/handlers/PrivateMessageHandler.js"() {
    init_helpers();
    PrivateMessageHandler_default = {
      name: "p",
      // Packet name
      /**
       * PC / PM messages
       * @param {object} bot - Bot instance
       * @param {object} packet - Packet data
       */
      async execute(bot2, packet) {
        if (packet.t[0] === "/") return;
        if (packet.t[0] === bot2.state.settings.char) {
          await bot2.commandHandler.handle(
            packet.t,
            parseUser(packet.u),
            packet.s == 2 ? "pc" : "pm"
          );
        }
      }
    };
  }
});

// src/handlers/TickleHandler.js
var TickleHandler_default;
var init_TickleHandler = __esm({
  "src/handlers/TickleHandler.js"() {
    init_helpers();
    TickleHandler_default = {
      name: "z",
      // Packet name
      /**
       * When someone tickles you
       * @param {object} bot - Bot instance
       * @param {object} packet - Packet data
      */
      async execute(bot2, packet) {
        const uid = parseUser(packet.u);
        if (!bot2.state.getUser(uid)) return;
        await bot2.send("z", {
          d: uid,
          u: bot2.state.loginInfo.i,
          t: "/aon"
        });
      }
    };
  }
});

// src/core/User.js
var User;
var init_User = __esm({
  "src/core/User.js"() {
    User = class {
      /**
       * Creates a User instance from a packet.
       * @param {Object} packet Raw user packet.
       */
      constructor(packet) {
        this.id = packet.u ?? 0;
        this.regname = packet.N ?? null;
        this.nick = packet.n ?? null;
        this.avatar = packet.a ?? null;
        this.home = packet.h ?? null;
        this.bride = packet.d2 ?? 0;
        this.app = packet.x ?? 0;
        this.gameban = packet.w ?? 0;
        this.wasHere = !!packet.s;
        this.flag0 = packet.f ?? 0;
        this.aflags = packet.d0 ?? 0;
        this.qflags = packet.q ?? 0;
        this.login = packet.cb ?? 0;
        this.rev = packet.v ?? 0;
      }
      /**
       * Gets the user ID.
       * @return {number}
       */
      getID() {
        return this.id;
      }
      /**
       * Gets the regname.
       * @return {string|null}
       */
      getRegname() {
        return this.regname;
      }
      /**
       * Gets the avatar URL.
       * @return {string|null}
       */
      getAvatar() {
        return this.avatar;
      }
      /**
       * Gets the home URL.
       * @return {string|null}
       */
      getHome() {
        return this.home;
      }
      /**
       * Gets the bride ID.
       * @return {number}
       */
      getBride() {
        return this.bride;
      }
      /**
       * Gets the gameban value.
       * @return {number}
       */
      getGameban() {
        return this.gameban;
      }
      /**
       * Gets the login timestamp.
       * @return {number}
       */
      getLoginTimestamp() {
        return this.login;
      }
      /**
       * Gets the flag0 value.
       * @return {number}
       */
      getFlag() {
        return this.flag0;
      }
      /**
       * Gets the rev value.
       * @return {number}
       */
      getRev() {
        return this.rev;
      }
      /**
       * Gets the user's nickname (without status/glow/hat tags).
       * @return {string}
       */
      getNick() {
        if (!this.nick) return "";
        let nick = this.nick;
        const pos = nick.indexOf("##");
        if (pos !== -1) nick = nick.substring(0, pos);
        nick = nick.replace(/\(glow[^)]+\)|\(hat[^)]+\)/g, "");
        return nick;
      }
      /**
       * Gets the user's status message (after ##).
       * @return {string}
       */
      getStatus() {
        if (!this.nick) return "";
        const idx = this.nick.indexOf("##");
        return idx !== -1 ? this.nick.substring(idx + 2) : "";
      }
      /**
       * Gets the status glow (color code in status).
       * @return {string}
       */
      getStatusglow() {
        const status = this.getStatus();
        const idx = status.indexOf("#");
        return idx !== -1 ? status.substring(idx) : "";
      }
      /**
       * Gets the name glow (color code in nickname).
       * @return {string}
       */
      getNameglow() {
        const nick = this.getNick();
        const idx = nick.indexOf("#");
        return idx !== -1 ? nick.substring(idx) : "";
      }
      /**
       * Gets the user's rank (0=guest, 1=main, 2=mod, 3=member, 4=owner).
       * @return {number}
       */
      getRank() {
        return this.flag0 & 7;
      }
      /**
       * Checks if the user is on xat.
       * @return {boolean}
       */
      onXat() {
        return (this.qflags & 1) !== 0;
      }
      /**
       * Checks if the user has gifts.
       * @return {boolean}
       */
      hasGifts() {
        return (this.aflags & 1 << 24) !== 0;
      }
      /**
       * Checks if the user was here.
       * @return {boolean}
       */
      hasBeenHere() {
        return this.wasHere;
      }
      /**
       * Checks if the user is gamebanned.
       * @return {boolean}
       */
      isGamebanned() {
        return ![176, 184, 0].includes(this.gameban);
      }
      /**
       * Checks if the user is a guest.
       * @return {boolean}
       */
      isGuest() {
        return this.getRank() === 0;
      }
      /**
       * Checks if the user is a main owner.
       * @return {boolean}
       */
      isMain() {
        return this.getRank() === 1;
      }
      /**
       * Checks if the user is an owner.
       * @return {boolean}
       */
      isOwner() {
        return this.getRank() === 4;
      }
      /**
       * Checks if the user is a moderator.
       * @return {boolean}
       */
      isMod() {
        return this.getRank() === 2;
      }
      /**
       * Checks if the user is a member.
       * @return {boolean}
       */
      isMember() {
        return this.getRank() === 3;
      }
      /**
       * Checks if the user is banned.
       * @return {boolean}
       */
      isBanned() {
        return (this.flag0 & 1 << 4) !== 0;
      }
      /**
       * Checks if the user has days.
       * @return {boolean}
       */
      hasDays() {
        return (this.flag0 & 1 << 5) !== 0 || (this.qflags & 2) !== 0;
      }
      /**
       * Checks if the user is forever.
       * @return {boolean}
       */
      isForever() {
        return (this.flag0 & 1 << 6) !== 0;
      }
      /**
       * Checks if the user is registered.
       * @return {boolean}
       */
      isRegistered() {
        return !!this.regname;
      }
      /**
       * Checks if the user is gagged.
       * @return {boolean}
       */
      isGagged() {
        return (this.flag0 & 1 << 8) !== 0;
      }
      /**
       * Checks if the user is in sin bin.
       * @return {boolean}
       */
      isSinBin() {
        return (this.flag0 & 1 << 9) !== 0;
      }
      /**
       * Checks if the user is invisible.
       * @return {boolean}
       */
      isInvisible() {
        return (this.flag0 & 1 << 10) !== 0;
      }
      /**
       * Checks if the user is bannished.
       * @return {boolean}
       */
      isBannished() {
        return (this.flag0 & 1 << 12) !== 0;
      }
      /**
       * Checks if the user is a bot.
       * @return {boolean}
       */
      isBot() {
        return (this.flag0 & 1 << 13) !== 0;
      }
      /**
       * Checks if the user is away.
       * @return {boolean}
       */
      isAway() {
        return (this.flag0 & 1 << 14) !== 0;
      }
      /**
       * Checks if the user is dunced.
       * @return {boolean}
       */
      isDunced() {
        return (this.flag0 & 1 << 15) !== 0;
      }
      /**
       * Checks if the user is typing.
       * @return {boolean}
       */
      isTyping() {
        return (this.flag0 & 1 << 16) !== 0;
      }
      /**
       * Checks if the user is zipped.
       * @return {boolean}
       */
      isZipped() {
        return (this.flag0 & 1 << 17) !== 0;
      }
      /**
       * Checks if the user is reverse banned.
       * @return {boolean}
       */
      isReverseBanned() {
        return (this.flag0 & 1 << 17) !== 0;
      }
      /**
       * Checks if the user is badged.
       * @return {boolean}
       */
      isBadged() {
        return (this.flag0 & 1 << 18) !== 0;
      }
      /**
       * Checks if the user is naughty.
       * @return {boolean}
       */
      isNaughty() {
        return (this.flag0 & 1 << 19) !== 0;
      }
      /**
       * Checks if the user is yellow carded.
       * @return {boolean}
       */
      isYellowCarded() {
        return (this.flag0 & 1 << 20) !== 0;
      }
      /**
       * Checks if the user is BFF.
       * @return {boolean}
       */
      isBFF() {
        return (this.aflags & 1) !== 0;
      }
      /**
      * Checks if the user is married.
      * @return {boolean}
      */
      isMarried() {
        return this.getBride() !== 0;
      }
      /**
       * Checks if the user is red carded.
       * @return {boolean}
       */
      isRedCarded() {
        return (this.aflags & 1 << 21) !== 0;
      }
      /**
       * Checks if the user is celebrity.
       * @return {boolean}
       */
      isCelebrity() {
        return (this.aflags & 1 << 71) !== 0;
      }
      /**
       * Checks if the user is verified (influencer).
       * @return {boolean}
       */
      isVerified() {
        return (this.aflags & 1 << 11) !== 0;
      }
    };
  }
});

// src/handlers/UserJoinedHandler.js
var UserJoinedHandler_default;
var init_UserJoinedHandler = __esm({
  "src/handlers/UserJoinedHandler.js"() {
    init_helpers();
    init_User();
    UserJoinedHandler_default = {
      name: "u",
      // Packet name
      /**
       * Someone joined chat
       * @param {object} bot - Bot instance
       * @param {object} packet - Packet data
       */
      async execute(bot2, packet) {
        const userId = parseUser(packet.u);
        if (userId >= 19e8) return;
        const user = new User(packet);
        bot2.state.addUser(userId, user);
        if (bot2.state.settings.welcome_msg && bot2.state.settings.welcome_msg != "off" && !user.hasBeenHere()) {
          const welcomeMessage = bot2.state.settings.welcome_msg.replace("{chatname}", bot2.state.chatInfo.name).replace("{chatid}", bot2.state.chatInfo.id).replace("{user}", user.getRegname() || "Unregistered").replace("{name}", user.getNick()).replace("{uid}", userId);
          await bot2.reply(welcomeMessage, userId, bot2.state.settings.welcome_type);
        }
      }
    };
  }
});

// src/handlers/UserLeftHandler.js
var UserLeftHandler_default;
var init_UserLeftHandler = __esm({
  "src/handlers/UserLeftHandler.js"() {
    init_helpers();
    UserLeftHandler_default = {
      name: "l",
      // Packet name
      /**
       * Someone left chat
       * @param {object} bot - Bot instance
       * @param {object} packet - Packet data
      */
      async execute(bot2, packet) {
        const userId = parseUser(packet.u);
        if (userId >= 19e8) return;
        bot2.state.removeUser(userId);
      }
    };
  }
});

// src/handlers/_all.js
var all_default;
var init_all = __esm({
  "src/handlers/_all.js"() {
    init_ChatConnectionHandler();
    init_ChatControllerHandler();
    init_DoneHandler();
    init_DuplicateHandler();
    init_IdleConnectionHandler();
    init_KissTransferGiftHandler();
    init_LoginErrorHandler();
    init_LogoutHandler();
    init_MessageHandler();
    init_PrivateMessageHandler();
    init_TickleHandler();
    init_UserJoinedHandler();
    init_UserLeftHandler();
    all_default = [
      ChatConnectionHandler_default,
      ChatControllerHandler_default,
      DoneHandler_default,
      DuplicateHandler_default,
      IdleConnectionHandler_default,
      KissTransferGiftHandler_default,
      LoginErrorHandler_default,
      LogoutHandler_default,
      MessageHandler_default,
      PrivateMessageHandler_default,
      TickleHandler_default,
      UserJoinedHandler_default,
      UserLeftHandler_default
    ];
  }
});

// src/core/PacketHandler.js
var PacketHandler;
var init_PacketHandler = __esm({
  "src/core/PacketHandler.js"() {
    init_all();
    PacketHandler = class {
      /**
       * Creates a PacketHandler instance.
       * @param {Object} bot Bot instance.
       */
      constructor(bot2) {
        this.bot = bot2;
        this.handlers = /* @__PURE__ */ new Map();
      }
      /**
       * Initializes the packet handler by loading all handlers.
       * @return {Promise<void>}
       */
      async init() {
        for (const handler of all_default) {
          const { name, execute } = handler;
          if (name && typeof execute === "function") {
            this.handlers.set(name.toLowerCase(), handler);
          }
        }
      }
      /**
       * Handles a packet by type.
       * @param {string} type Packet type name.
       * @param {Object} packet Packet data.
       * @return {Promise<void>}
       */
      async handle(type, packet) {
        const handlerName = type.toLowerCase();
        if (this.handlers.has(handlerName)) {
          await this.handlers.get(handlerName).execute(this.bot, packet);
        }
      }
    };
  }
});

// src/commands/PrCommand.js
var PrCommand_default;
var init_PrCommand = __esm({
  "src/commands/PrCommand.js"() {
    PrCommand_default = {
      name: "pr",
      // *PR — abre as inscrições do Pisão (só donos)
      async execute(bot2, xatID, message, from) {
        if (!bot2.hasPermission(xatID, from)) return;
        if (bot2.bingo?.ativo || bot2.qq?.ativo || bot2.cartela?.ativo) return bot2.reply("Espere o outro jogo terminar.", xatID, "pm");
        if (!await bot2.pisao.abrir()) return bot2.reply("J\xE1 tem um Pis\xE3o rolando.", xatID, "pm");
      }
    };
  }
});

// src/commands/PgCommand.js
var PgCommand_default;
var init_PgCommand = __esm({
  "src/commands/PgCommand.js"() {
    PgCommand_default = {
      name: "pg",
      // *PG — entra no Pisão (todos)
      async execute(bot2, xatID, message, from) {
        const r = bot2.pisao.inscrever(xatID);
        const c = bot2.state.settings.char;
        const msg = {
          ok: "Voc\xEA est\xE1 no Pis\xE3o! Come\xE7a com 3 vidas.",
          ja: "Voc\xEA j\xE1 est\xE1 inscrito no Pis\xE3o.",
          jogando: "O Pis\xE3o j\xE1 come\xE7ou. Espere a pr\xF3xima rodada de inscri\xE7\xF5es.",
          fechado: `As inscri\xE7\xF5es do Pis\xE3o n\xE3o est\xE3o abertas (o dono abre com ${c}PR).`
        }[r];
        if (msg) await bot2.reply(msg, xatID, "pm");
      }
    };
  }
});

// src/commands/PsCommand.js
var PsCommand_default;
var init_PsCommand = __esm({
  "src/commands/PsCommand.js"() {
    PsCommand_default = {
      name: "ps",
      // *PS — começa o Pisão (só donos)
      async execute(bot2, xatID, message, from) {
        if (!bot2.hasPermission(xatID, from)) return;
        const r = await bot2.pisao.comecar();
        if (r === "fechado") return bot2.reply(`Abra as inscri\xE7\xF5es primeiro com ${bot2.state.settings.char}PR.`, xatID, "pm");
        if (r === "jogando") return bot2.reply("O Pis\xE3o j\xE1 come\xE7ou.", xatID, "pm");
      }
    };
  }
});

// src/commands/PcCommand.js
var PcCommand_default;
var init_PcCommand = __esm({
  "src/commands/PcCommand.js"() {
    PcCommand_default = {
      name: "pc",
      // *PC — próxima rodada do Pisão, depois do resumo (só donos)
      async execute(bot2, xatID, message, from) {
        if (!bot2.hasPermission(xatID, from)) return;
        if (!await bot2.pisao.continuar()) {
          const msg = bot2.pisao.estado === "jogando" ? "A rodada ainda est\xE1 rolando." : "Nenhum Pis\xE3o pausado.";
          await bot2.reply(msg, xatID, "pm");
        }
      }
    };
  }
});

// src/commands/PfCommand.js
var PfCommand_default;
var init_PfCommand = __esm({
  "src/commands/PfCommand.js"() {
    PfCommand_default = {
      name: "pf",
      // *PF — cancela o Pisão (só donos)
      async execute(bot2, xatID, message, from) {
        if (!bot2.hasPermission(xatID, from)) return;
        if (!await bot2.pisao.cancelar()) await bot2.reply("Nenhum Pis\xE3o rolando.", xatID, "pm");
      }
    };
  }
});

// src/commands/QqCommand.js
var QqCommand_default;
var init_QqCommand = __esm({
  "src/commands/QqCommand.js"() {
    QqCommand_default = {
      name: "qq",
      // *qq — sorteia alguém da sala e manda uma frase (todos podem usar)
      async execute(bot2, xatID, message, from) {
        if (bot2.bingo?.ativo || bot2.pisao?.ativo || bot2.cartela?.ativo) {
          return bot2.reply("Espere o jogo que est\xE1 rolando acabar para usar o qq.", xatID, "pm");
        }
        const r = await bot2.qq.jogar();
        if (r.erro === "rodando") return bot2.reply("J\xE1 tem um qq rolando, espere terminar.", xatID, "pm");
        if (r.erro === "espera") return bot2.reply(`Calma! Espere ${r.falta}s para usar o qq de novo.`, xatID, "pm");
        if (r.erro === "vazio") return bot2.reply("N\xE3o tem ningu\xE9m na sala para sortear.", xatID, from);
      }
    };
  }
});

// src/commands/JogadoresCommand.js
var JogadoresCommand_default;
var init_JogadoresCommand = __esm({
  "src/commands/JogadoresCommand.js"() {
    JogadoresCommand_default = {
      name: "jogadores",
      // *jogadores — lista quem está na rodada do bingo, com a cartela (só donos)
      async execute(bot2, xatID, message, from) {
        if (!bot2.hasPermission(xatID, from)) return;
        const js = [...bot2.bingo.jogadores.values()];
        if (!bot2.bingo.ativo || !js.length) return bot2.reply("Nenhuma rodada de bingo em andamento.", xatID, from);
        const linhas = js.map((j) => `${j.nome} [${j.cartela.map((n) => String(n).padStart(2, "0")).join(" ")}]`);
        let atual = `Rodada (${js.length}):`;
        for (const l of linhas) {
          if ((atual + " " + l).length > 180) {
            await bot2.reply(atual, xatID, from);
            atual = l;
          } else atual += " " + l;
        }
        await bot2.reply(atual, xatID, from);
      }
    };
  }
});

// src/commands/StartbCommand.js
var StartbCommand_default;
var init_StartbCommand = __esm({
  "src/commands/StartbCommand.js"() {
    StartbCommand_default = {
      name: "startb",
      // *startb — começa o bingo (só donos)
      async execute(bot2, xatID, message, from) {
        if (!bot2.hasPermission(xatID, from)) return;
        if (bot2.qq?.ativo || bot2.pisao?.ativo || bot2.cartela?.ativo) return bot2.reply("Espere o outro jogo terminar.", xatID, from === "main" ? "pm" : from);
        const r = await bot2.bingo.iniciar();
        if (r === false) {
          await bot2.reply(`J\xE1 tem um bingo rolando. Use ${bot2.state.settings.char}stopb para encerrar.`, xatID, from === "main" ? "pm" : from);
        }
      }
    };
  }
});

// src/commands/StartgCommand.js
var StartgCommand_default;
var init_StartgCommand = __esm({
  "src/commands/StartgCommand.js"() {
    StartgCommand_default = {
      name: "startg",
      // *startg — contagem de 5s, raia e continua o bingo (só donos)
      async execute(bot2, xatID, message, from) {
        if (!bot2.hasPermission(xatID, from)) return;
        const r = await bot2.bingo.continuar();
        if (r === true) return;
        const c = bot2.state.settings.char;
        const motivo = {
          conferindo: "Espere: ainda estou conferindo o jogador.",
          completa: `A rodada j\xE1 tem os ${bot2.bingo.maxGanhadores} ganhadores. Use ${c}stopb para encerrar.`,
          acabou: `J\xE1 sa\xEDram os 90 n\xFAmeros. Use ${c}stopb para encerrar.`
        }[r] || (bot2.bingo.estado === "parado" ? `Nenhum bingo rolando. Use ${c}startb para come\xE7ar.` : "O bingo n\xE3o est\xE1 pausado.");
        await bot2.reply(motivo, xatID, from === "main" ? "pm" : from);
      }
    };
  }
});

// src/commands/StopbCommand.js
var StopbCommand_default;
var init_StopbCommand = __esm({
  "src/commands/StopbCommand.js"() {
    StopbCommand_default = {
      name: "stopb",
      // *stopb — resumo dos ganhadores e fim do bingo (só donos)
      async execute(bot2, xatID, message, from) {
        if (!bot2.hasPermission(xatID, from)) return;
        if (!await bot2.bingo.finalizar()) {
          await bot2.reply("Nenhum bingo rolando.", xatID, from === "main" ? "pm" : from);
        }
      }
    };
  }
});

// src/commands/ConferirCommand.js
var ConferirCommand_default;
var init_ConferirCommand = __esm({
  "src/commands/ConferirCommand.js"() {
    ConferirCommand_default = {
      name: "conferir",
      // *conferir — números que já saíram, em ordem (só donos)
      async execute(bot2, xatID, message, from) {
        if (!bot2.hasPermission(xatID, from)) return;
        const lista = [...bot2.bingo.sorteados].sort((a, b) => a - b);
        if (!lista.length) return bot2.reply("Nenhum n\xFAmero sorteado ainda.", xatID, from);
        const partes = [];
        let atual = `Sa\xEDram ${lista.length}:`;
        for (const n of lista) {
          if ((atual + " " + n).length > 180) {
            partes.push(atual);
            atual = String(n);
          } else atual += " " + n;
        }
        partes.push(atual);
        for (const p of partes) await bot2.reply(p, xatID, from);
      }
    };
  }
});

// src/commands/CsCommand.js
var CsCommand_default;
var init_CsCommand = __esm({
  "src/commands/CsCommand.js"() {
    CsCommand_default = {
      name: "cs",
      // *CS — começa o bingo de cartela, perguntando a modalidade (só donos)
      async execute(bot2, xatID, message, from) {
        if (!bot2.hasPermission(xatID, from)) return;
        const r = await bot2.cartela.iniciar();
        if (r === "ja_ativo") {
          await bot2.reply(`J\xE1 tem um bingo de cartela rolando. Use ${bot2.state.settings.char}CSTOP para encerrar.`, xatID, from === "main" ? "pm" : from);
        } else if (r === "outro_jogo") {
          await bot2.reply("Espere o outro jogo terminar.", xatID, from === "main" ? "pm" : from);
        }
      }
    };
  }
});

// src/commands/ClCommand.js
var ClCommand_default;
var init_ClCommand = __esm({
  "src/commands/ClCommand.js"() {
    ClCommand_default = {
      name: "cl",
      // *CL — modalidade linha (vertical, horizontal ou diagonal), só donos
      async execute(bot2, xatID, message, from) {
        if (!bot2.hasPermission(xatID, from)) return;
        const r = await bot2.cartela.escolherModalidade("linha");
        const c = bot2.state.settings.char;
        if (r === "nao_iniciado") {
          await bot2.reply(`Nenhum bingo de cartela rolando. Use ${c}CS para come\xE7ar.`, xatID, from === "main" ? "pm" : from);
        } else if (r === "ja_escolhida") {
          await bot2.reply(`A modalidade j\xE1 foi escolhida. Use ${c}CSTOP para encerrar e come\xE7ar de novo.`, xatID, from === "main" ? "pm" : from);
        }
      }
    };
  }
});

// src/commands/CfCommand.js
var CfCommand_default;
var init_CfCommand = __esm({
  "src/commands/CfCommand.js"() {
    CfCommand_default = {
      name: "cf",
      // *CF — modalidade cartela cheia, só donos
      async execute(bot2, xatID, message, from) {
        if (!bot2.hasPermission(xatID, from)) return;
        const r = await bot2.cartela.escolherModalidade("cheia");
        const c = bot2.state.settings.char;
        if (r === "nao_iniciado") {
          await bot2.reply(`Nenhum bingo de cartela rolando. Use ${c}CS para come\xE7ar.`, xatID, from === "main" ? "pm" : from);
        } else if (r === "ja_escolhida") {
          await bot2.reply(`A modalidade j\xE1 foi escolhida. Use ${c}CSTOP para encerrar e come\xE7ar de novo.`, xatID, from === "main" ? "pm" : from);
        }
      }
    };
  }
});

// src/commands/CcCommand.js
var CcCommand_default;
var init_CcCommand = __esm({
  "src/commands/CcCommand.js"() {
    CcCommand_default = {
      name: "cc",
      // *CC — continua o bingo de cartela depois da pausa (só donos)
      async execute(bot2, xatID, message, from) {
        if (!bot2.hasPermission(xatID, from)) return;
        const r = await bot2.cartela.continuar();
        if (r === true) return;
        const c = bot2.state.settings.char;
        const motivo = {
          nao_iniciado: `Nenhum bingo de cartela rolando. Use ${c}CS para come\xE7ar.`,
          nao_pausado: "O bingo de cartela n\xE3o est\xE1 pausado.",
          conferindo: "Espere: ainda estou conferindo a cartela.",
          acabou: `J\xE1 sa\xEDram os 90 n\xFAmeros. Use ${c}CSTOP para encerrar.`
        }[r] || "O bingo de cartela n\xE3o est\xE1 pausado.";
        await bot2.reply(motivo, xatID, from === "main" ? "pm" : from);
      }
    };
  }
});

// src/commands/CstopCommand.js
var CstopCommand_default;
var init_CstopCommand = __esm({
  "src/commands/CstopCommand.js"() {
    CstopCommand_default = {
      name: "cstop",
      // *CSTOP — encerra o bingo de cartela (só donos)
      async execute(bot2, xatID, message, from) {
        if (!bot2.hasPermission(xatID, from)) return;
        if (!await bot2.cartela.finalizar()) {
          await bot2.reply("Nenhum bingo de cartela rolando.", xatID, from === "main" ? "pm" : from);
        }
      }
    };
  }
});

// src/commands/AnunciosCommand.js
var AnunciosCommand_default;
var init_AnunciosCommand = __esm({
  "src/commands/AnunciosCommand.js"() {
    AnunciosCommand_default = {
      name: "anuncios",
      // Command name
      /**
       * !anuncios on/off — liga ou desliga os anúncios de ranking (só donos do bot).
       */
      async execute(bot2, xatID, message, from) {
        if (!bot2.hasPermission(xatID, from)) return;
        const rk = bot2.ranking;
        if (!rk) return bot2.reply("O ranking n\xE3o est\xE1 ativo.", xatID, from);
        const arg = message.trim().toLowerCase();
        if (arg === "on" || arg === "off") {
          rk.ativo = arg === "on";
          if (!rk.ativo) rk.fila.length = 0;
        }
        await bot2.reply(`An\xFAncios de ranking: ${rk.ativo ? "ligados" : "desligados"}. Use ${bot2.state.settings.char}anuncios on/off`, xatID, from);
      }
    };
  }
});

// src/commands/AvatarCommand.js
var AvatarCommand_default;
var init_AvatarCommand = __esm({
  "src/commands/AvatarCommand.js"() {
    AvatarCommand_default = {
      name: "avatar",
      // Command name
      /**
       * Executes the command.
       * @param {Bot} bot - Bot instance
       * @param {string} xatID - User ID
       * @param {string} message - Message
       * @param {string} from - Source (main, pc, pm)
       */
      async execute(bot2, xatID, message, from) {
        if (!bot2.hasPermission(xatID, from)) return;
        if (!message) {
          return await bot2.reply(
            `The current avatar is: ${bot2.state.settings.avatar}`,
            xatID,
            from
          );
        }
        await bot2.updateDb({ avatar: message });
        await bot2.reply(
          `Avatar updated to: ${message}`,
          xatID,
          from
        );
        await bot2.restart();
      }
    };
  }
});

// src/commands/CharCommand.js
var CharCommand_default;
var init_CharCommand = __esm({
  "src/commands/CharCommand.js"() {
    CharCommand_default = {
      name: "char",
      // Command name
      /**
       * Executes the command.
       * @param {Bot} bot - Bot instance
       * @param {string} xatID - User ID
       * @param {string} message - Message
       * @param {string} from - Source (main, pc, pm)
       */
      async execute(bot2, xatID, message, from) {
        if (!bot2.hasPermission(xatID, from)) return;
        if (!message) {
          return await bot2.reply(
            `The current command char is: ${bot2.state.settings.char}`,
            xatID,
            from
          );
        }
        await bot2.updateDb({ char: message });
        await bot2.reply(
          `Char updated to: ${message}`,
          xatID,
          from
        );
      }
    };
  }
});

// src/commands/ClearCommand.js
var ClearCommand_default;
var init_ClearCommand = __esm({
  "src/commands/ClearCommand.js"() {
    ClearCommand_default = {
      name: "clear",
      // Command name
      /**
       * Executes the command.
       * @param {Bot} bot - Bot instance
       * @param {string} xatID - User ID
       * @param {string} message - Message
       * @param {string} from - Source (main, pc, pm)
       */
      async execute(bot2, xatID, message, from) {
        if (!bot2.hasPermission(xatID, from)) return;
        for (let i = 0; i <= 25; i++) {
          await bot2.sendMessage("/d");
        }
        await bot2.reply(
          "Chat cleared!",
          xatID,
          from
        );
      }
    };
  }
});

// src/commands/CommandsCommand.js
var CommandsCommand_default;
var init_CommandsCommand = __esm({
  "src/commands/CommandsCommand.js"() {
    CommandsCommand_default = {
      name: "commands",
      // Command name
      /**
       * Executes the command.
       * @param {Bot} bot - Bot instance
       * @param {string} xatID - User ID
       * @param {string} message - Message
       * @param {string} from - Source (main, pc, pm)
       */
      async execute(bot2, xatID, message, from) {
        const commands = [...bot2.commands.keys(), ...bot2.customCommands?.keys() || []].map((name) => name.charAt(0).toUpperCase() + name.slice(1)).join(", ");
        await bot2.reply(
          `Comandos: ${commands}`,
          xatID,
          from
        );
      }
    };
  }
});

// src/commands/HomeCommand.js
var HomeCommand_default;
var init_HomeCommand = __esm({
  "src/commands/HomeCommand.js"() {
    HomeCommand_default = {
      name: "home",
      // Command name
      /**
       * Executes the command.
       * @param {Bot} bot - Bot instance
       * @param {string} xatID - User ID
       * @param {string} message - Message
       * @param {string} from - Source (main, pc, pm)
       */
      async execute(bot2, xatID, message, from) {
        if (!bot2.hasPermission(xatID, from)) return;
        if (!message) {
          return await bot2.reply(
            bot2.state.settings.home ? `The current home is: *${bot2.state.settings.home}*. To update it, send *home [message]*. To clear, send *home clear*.` : `Your home is currently empty. To update it, send *home [message]*.`,
            xatID,
            from
          );
        }
        if (message.trim().toLowerCase() === "clear") {
          await bot2.updateDb({ home: "" });
          await bot2.reply(
            "Home cleared.",
            xatID,
            from
          );
          await bot2.restart();
          return;
        }
        await bot2.updateDb({ home: message });
        await bot2.reply(
          `Home updated to: *${message}*`,
          xatID,
          from
        );
        await bot2.restart();
      }
    };
  }
});

// src/commands/IdCommand.js
var IdCommand_default;
var init_IdCommand = __esm({
  "src/commands/IdCommand.js"() {
    IdCommand_default = {
      name: "id",
      /**
       * Executes the command.
       * @param {Bot} bot - Bot instance
       * @param {string} xatID - User ID
       * @param {string} message - Message
       * @param {string} from - Source (main, pc, pm)
      */
      async execute(bot2, xatID, message, from) {
        if (!message) {
          return await bot2.reply(
            `Uso: ${bot2.state.settings.char}id [nome xat]`,
            xatID,
            from
          );
        }
        const json = await bot2.xatBlogAPI.regToId(message);
        const xatid = json.xatid ? parseInt(json.xatid) : 0;
        if (xatid < 7) {
          return await bot2.reply(
            "User not found.",
            xatID,
            from
          );
        }
        await bot2.reply(
          `ID for ${message} is: ${xatid}`,
          xatID,
          from
        );
      }
    };
  }
});

// src/commands/InfoCommand.js
var InfoCommand_default;
var init_InfoCommand = __esm({
  "src/commands/InfoCommand.js"() {
    InfoCommand_default = {
      name: "info",
      // Command name
      /**
       * Executes the command.
       * @param {Bot} bot - Bot instance
       * @param {string} xatID - User ID
       * @param {string} message - Message
       * @param {string} from - Source (main, pc, pm)
      */
      async execute(bot2, xatID, message, from) {
        await bot2.reply("Provided by bot.xatblog.net ;)", xatID, from);
      }
    };
  }
});

// src/commands/ModCommand.js
var ModCommand_default;
var init_ModCommand = __esm({
  "src/commands/ModCommand.js"() {
    ModCommand_default = {
      name: "mod",
      // Command name
      options: {
        maxkicks: { key: "maxKicks", type: "number" },
        bantime: { key: "banDurationHours", type: "number" },
        capslockmax: { key: "capsLockMax", type: "number" },
        linesmax: { key: "linesMax", type: "number" },
        maxletters: { key: "maxLetters", type: "number" },
        maxsmilies: { key: "maxSmilies", type: "number" },
        capslockdetect: { key: "capsLockDetect", type: "toggle" },
        flooddetect: { key: "floodDetect", type: "toggle" },
        spamdetect: { key: "spamDetect", type: "toggle" },
        inappdetect: { key: "inappDetect", type: "toggle" },
        spamsmiliesdetect: { key: "spamSmiliesDetect", type: "toggle" },
        linkdetect: { key: "linkDetect", type: "toggle" },
        openaidetect: { key: "openAiDetect", type: "toggle" },
        status: { key: "modFilters", type: "toggle" }
      },
      /**
       * Executes the command.
       * @param {Bot} bot - Bot instance
       * @param {string} xatID - User ID
       * @param {string} message - Message
       * @param {string} from - Source (main, pc, pm)
       */
      async execute(bot2, xatID, message, from) {
        if (!bot2.hasPermission(xatID, from)) return;
        const opts = bot2.state.settings;
        if (!message) {
          const bool = (v) => v ? "on" : "off";
          const status = Object.entries(this.options).map(([cmd, config2]) => {
            const value2 = opts[config2.key];
            const displayValue = config2.type === "toggle" ? bool(value2) : value2;
            return `${config2.key}:${displayValue}`;
          }).join(" | ");
          return await bot2.reply(status, xatID, from);
        }
        const [option, ...rest] = message.trim().split(/\s+/);
        const value = rest.join(" ");
        const optionLower = option.toLowerCase();
        let updateObj = {};
        if (optionLower === "linkwhitelist") {
          if (!rest.length) {
            const wl = opts.linkWhitelist && opts.linkWhitelist.length > 0 ? opts.linkWhitelist : "nenhuma";
            return await bot2.reply("Whitelist: " + wl, xatID, from);
          }
          const [action, ...linkParts] = rest;
          const link = linkParts.join(" ");
          if (!action || !["add", "remove"].includes(action.toLowerCase()) || !link)
            return await bot2.reply("Use: *mod linkwhitelist add|remove [link]", xatID, from);
          const currentList = opts.linkWhitelist ? opts.linkWhitelist.split(",") : [];
          if (action.toLowerCase() === "add") {
            if (!currentList.includes(link)) currentList.push(link);
          } else {
            const index = currentList.indexOf(link);
            if (index > -1) currentList.splice(index, 1);
          }
          updateObj.linkWhitelist = currentList.join(",");
        } else if (this.options[optionLower]) {
          const config2 = this.options[optionLower];
          if (config2.type === "number") {
            if (!/^[0-9]+$/.test(value))
              return await bot2.reply("Must be a number.", xatID, from);
            updateObj[config2.key] = parseInt(value);
          } else if (config2.type === "toggle") {
            if (!["on", "off"].includes(value.toLowerCase()))
              return await bot2.reply('Must be "on" or "off".', xatID, from);
            updateObj[config2.key] = value.toLowerCase() === "on";
          }
        } else {
          return await bot2.reply(
            "Available options: " + Object.keys(this.options).concat("linkwhitelist").join(", "),
            xatID,
            from
          );
        }
        await bot2.updateDb(updateObj);
        await bot2.reply("Settings updated.", xatID, from);
        await bot2.restart();
      }
    };
  }
});

// src/commands/NickCommand.js
var NickCommand_default;
var init_NickCommand = __esm({
  "src/commands/NickCommand.js"() {
    NickCommand_default = {
      name: "nick",
      // Command name
      /**
       * Executes the command.
       * @param {Bot} bot - Bot instance
       * @param {string} xatID - User ID
       * @param {string} message - Message
       * @param {string} from - Source (main, pc, pm)
       */
      async execute(bot2, xatID, message, from) {
        if (!bot2.hasPermission(xatID, from)) return;
        if (!message) {
          return await bot2.reply(
            `The current nick is: *${bot2.state.settings.nick}*. To change it, use *nick [new nick]`,
            xatID,
            from
          );
        }
        await bot2.updateDb({ nick: message });
        await bot2.reply(`Nick updated to: ${message}`, xatID, from);
        await bot2.restart();
      }
    };
  }
});

// src/commands/PcbackCommand.js
var PcbackCommand_default;
var init_PcbackCommand = __esm({
  "src/commands/PcbackCommand.js"() {
    PcbackCommand_default = {
      name: "pcback",
      // Command name
      /**
       * Executes the command.
       * @param {Bot} bot - Bot instance
       * @param {string} xatID - User ID
       * @param {string} message - Message
       * @param {string} from - Source (main, pc, pm)
       */
      async execute(bot2, xatID, message, from) {
        if (!bot2.hasPermission(xatID, from)) return;
        if (!message) {
          return await bot2.reply(
            bot2.state.settings.pcback ? `The current pcback is: *${bot2.state.settings.pcback}*. To update it, send *pcback [url]*. To clear, send *pcback clear*.` : `Your pcback is currently empty. To update it, send *pcback [message]*.`,
            xatID,
            from
          );
        }
        if (message.trim().toLowerCase() === "clear") {
          await bot2.updateDb({ pcback: "" });
          await bot2.reply(
            "Pcback cleared.",
            xatID,
            from
          );
          await bot2.restart();
          return;
        }
        await bot2.updateDb({ pcback: message });
        await bot2.reply(
          `Pcback updated to: *${message}*`,
          xatID,
          from
        );
        await bot2.restart();
      }
    };
  }
});

// src/commands/PingCommand.js
var PingCommand_default;
var init_PingCommand = __esm({
  "src/commands/PingCommand.js"() {
    PingCommand_default = {
      name: "ping",
      // Command name
      /**
       * Executes the command.
       * @param {Bot} bot - Bot instance
       * @param {string} xatID - User ID
       * @param {string} message - Message
       * @param {string} from - Source (main, pc, pm)
      */
      async execute(bot2, xatID, message, from) {
        await bot2.reply("Pong!", xatID, from);
      }
    };
  }
});

// src/commands/PstyleCommand.js
var PstyleCommand_default;
var init_PstyleCommand = __esm({
  "src/commands/PstyleCommand.js"() {
    PstyleCommand_default = {
      name: "pstyle",
      // Command name
      /**
       * Executes the command.
       * @param {Bot} bot - Bot instance
       * @param {string} xatID - User ID
       * @param {string} message - Message
       * @param {string} from - Source (main, pc, pm)
       */
      async execute(bot2, xatID, message, from) {
        if (!bot2.hasPermission(xatID, from)) return;
        if (!message) {
          return await bot2.reply(
            `The current pstyle is: ${bot2.state.settings.pstyle_image || "Not set"}`,
            xatID,
            from
          );
        }
        await bot2.updateDb({ pstyle_image: message });
        await bot2.reply(
          `Pstyle updated to: ${message}`,
          xatID,
          from
        );
        await bot2.restart();
      }
    };
  }
});

// src/commands/RegCommand.js
var RegCommand_default;
var init_RegCommand = __esm({
  "src/commands/RegCommand.js"() {
    RegCommand_default = {
      name: "reg",
      /**
       * Executes the command.
       * @param {Bot} bot - Bot instance
       * @param {string} xatID - User ID
       * @param {string} message - Message
       * @param {string} from - Source (main, pc, pm)
      */
      async execute(bot2, xatID, message, from) {
        if (!message) {
          return await bot2.reply(
            `Uso: ${bot2.state.settings.char}reg [id xat]`,
            xatID,
            from
          );
        }
        const json = await bot2.xatBlogAPI.idToReg(message);
        if (!json.username) {
          return await bot2.reply(
            "User not found.",
            xatID,
            from
          );
        }
        await bot2.reply(
          `Regname for ${message} is: ${json.username}`,
          xatID,
          from
        );
      }
    };
  }
});

// src/commands/RestartCommand.js
var RestartCommand_default;
var init_RestartCommand = __esm({
  "src/commands/RestartCommand.js"() {
    RestartCommand_default = {
      name: "restart",
      // Command name
      /**
       * *restart — sai e entra de novo no chat (só donos do bot).
       * @param {Bot} bot - Bot instance
       * @param {string} xatID - User ID
       * @param {string} message - Message
       * @param {string} from - Source (main, pc, pm)
       */
      async execute(bot2, xatID, message, from) {
        if (!bot2.hasPermission(xatID, from)) return;
        bot2.logger.info(`Restart pedido pelo ID ${xatID}.`);
        await bot2.reply("Reiniciando o bot... volto em alguns segundos.", xatID, from);
        setTimeout(() => bot2.restart(), 1500);
      }
    };
  }
});

// src/commands/SayCommand.js
var SayCommand_default;
var init_SayCommand = __esm({
  "src/commands/SayCommand.js"() {
    SayCommand_default = {
      name: "say",
      // Command name
      /**
       * Executes the command.
       * @param {Bot} bot - Bot instance
       * @param {string} xatID - User ID
       * @param {string} message - Message
       * @param {string} from - Source (main, pc, pm)
      */
      async execute(bot2, xatID, message, from) {
        if (!bot2.hasPermission(xatID, from)) return;
        await bot2.sendMessage(message);
      }
    };
  }
});

// src/commands/StatusCommand.js
var StatusCommand_default;
var init_StatusCommand = __esm({
  "src/commands/StatusCommand.js"() {
    StatusCommand_default = {
      name: "status",
      // Command name
      /**
       * Executes the command.
       * @param {Bot} bot - Bot instance
       * @param {string} xatID - User ID
       * @param {string} message - Message
       * @param {string} from - Source (main, pc, pm)
       */
      async execute(bot2, xatID, message, from) {
        if (!bot2.hasPermission(xatID, from)) return;
        if (!message) {
          return await bot2.reply(
            bot2.state.settings.status ? `The current status is: *${bot2.state.settings.status}*. To update it, send *status [message]*. To clear, send *status clear*.` : `Your status is currently empty. To update it, send *status [message]*.`,
            xatID,
            from
          );
        }
        if (message.trim().toLowerCase() === "clear") {
          await bot2.updateDb({ status: "" });
          await bot2.reply(
            "Status cleared.",
            xatID,
            from
          );
          await bot2.restart();
          return;
        }
        await bot2.updateDb({ status: message });
        await bot2.reply(
          `Status updated to: *${message}*`,
          xatID,
          from
        );
        await bot2.restart();
      }
    };
  }
});

// src/commands/StealthCommand.js
var StealthCommand_default;
var init_StealthCommand = __esm({
  "src/commands/StealthCommand.js"() {
    StealthCommand_default = {
      name: "stealth",
      // Command name
      /**
       * Executes the command.
       * @param {Bot} bot - Bot instance
       * @param {string} xatID - User ID
       * @param {string} message - Message
       * @param {string} from - Source (main, pc, pm)
       */
      async execute(bot2, xatID, message, from) {
        if (!bot2.hasPermission(xatID, from)) return;
        if (!message) {
          return await bot2.reply(
            `Stealth mode is currently: ${bot2.state.settings.stealth === "enable" ? "*enabled*, To enable or disable it, use *stealth on/off." : "*disabled*, To enable or disable it, use *stealth on/off."}`,
            xatID,
            from
          );
        }
        const normalizedMessage = message.toLowerCase();
        if (!["off", "on"].includes(normalizedMessage)) {
          return await bot2.reply(
            "Invalid command! Use *stealth on/off*.",
            xatID,
            from
          );
        }
        await bot2.updateDb({ stealth: normalizedMessage });
        await bot2.reply(
          `Stealth mode updated to: ${normalizedMessage}`,
          xatID,
          from
        );
        await bot2.restart();
      }
    };
  }
});

// src/ranking/jogos.js
function acharJogo(texto) {
  const t = String(texto || "").trim().toLowerCase();
  for (const [id, j] of Object.entries(JOGOS)) {
    if (id === t || j.apelidos.includes(t)) return id;
  }
  return null;
}
var num, sobe, fmtNum, fmtVit, SN2_MINIMO, JOGOS;
var init_jogos = __esm({
  "src/ranking/jogos.js"() {
    num = (v) => Number(v) || 0;
    sobe = (antes, depois, campo) => num(depois?.[campo]) > num(antes?.[campo]);
    fmtNum = (n) => num(n).toLocaleString("pt-BR");
    fmtVit = (n) => `${fmtNum(n)} ${num(n) === 1 ? "vit\xF3ria" : "vit\xF3rias"}`;
    SN2_MINIMO = Number(process.env.SN2_MINIMO) || 100;
    JOGOS = {
      flappy: {
        nome: "Flappy DJ",
        tabela: "fd_ranking",
        tempo: "best_em",
        // coluna que muda quando há algo para anunciar
        apelidos: ["flappy", "fd", "flappydj"],
        chave: (r) => r.nome_key,
        detectar(antes, depois) {
          if (!sobe(antes, depois, "best")) return [];
          return [{ msg: "flappy_recorde", vars: { pontos: fmtNum(depois.best) } }];
        },
        participa: (r) => num(r.best) > 0,
        ordem: (a, b) => num(b.best) - num(a.best),
        topo: (r) => `${r.nome} ${fmtNum(r.best)}`
      },
      ldv: {
        nome: "RAV Devil",
        tabela: "ldv_ranking",
        tempo: "atualizado_em",
        // coluna que muda quando há algo para anunciar
        apelidos: ["ravdevil", "devil", "ldv", "leveldevil", "rav devil"],
        chave: (r) => r.nome_key,
        // Anuncia só quando fecha um mundo (fase 10, 20, ... 100), para não lotar o chat.
        detectar(antes, depois) {
          const a = num(antes?.fase_max), d = num(depois?.fase_max);
          if (d <= a || Math.floor(d / 10) <= Math.floor(a / 10)) return [];
          const mundo = Math.floor(d / 10);
          if (mundo >= 10) return [{ msg: "ldv_zerou", vars: { mortes: fmtNum(depois.mortes) } }];
          return [{ msg: "ldv_mundo", vars: { mundo: String(mundo), fase: String(d), mortes: fmtNum(depois.mortes) } }];
        },
        participa: (r) => num(r.fase_max) > 0,
        // Mesma ordem do site: fase mais alta, depois menos mortes.
        ordem: (a, b) => num(b.fase_max) - num(a.fase_max) || num(a.mortes) - num(b.mortes),
        topo: (r) => `${r.nome} fase ${fmtNum(r.fase_max)}`
      },
      sn2: {
        nome: "Snake 2",
        tabela: "sn2_ranking",
        tempo: "melhor_em",
        // coluna que muda quando há algo para anunciar
        apelidos: ["snake2", "sn2", "slither", "snake 2"],
        chave: (r) => r.nome_key,
        // Novo recorde pessoal, a partir de SN2_MINIMO pontos (partidas curtinhas não lotam o chat).
        detectar(antes, depois) {
          if (!sobe(antes, depois, "melhor") || num(depois.melhor) < SN2_MINIMO) return [];
          return [{ msg: "sn2_recorde", vars: { pontos: fmtNum(depois.melhor) } }];
        },
        participa: (r) => num(r.melhor) > 0,
        ordem: (a, b) => num(b.melhor) - num(a.melhor),
        topo: (r) => `${r.nome} ${fmtNum(r.melhor)}`
      },
      uno: {
        nome: "UNO",
        tabela: "uno_ranking",
        tempo: "atualizado_em",
        // coluna que muda quando há algo para anunciar
        apelidos: ["uno"],
        chave: (r) => r.nome_key,
        detectar(antes, depois) {
          if (!sobe(antes, depois, "vitorias")) return [];
          const delta = num(depois.pontos) - num(antes?.pontos);
          return [{
            msg: delta > 0 ? "uno_vitoria_pontos" : "uno_vitoria",
            vars: { vitorias: fmtVit(depois.vitorias), delta: fmtNum(delta), total: fmtNum(depois.pontos) }
          }];
        },
        participa: (r) => num(r.partidas) > 0,
        // Mesma ordem do site: vitórias, depois pontos.
        ordem: (a, b) => num(b.vitorias) - num(a.vitorias) || num(b.pontos) - num(a.pontos),
        topo: (r) => `${r.nome} ${fmtNum(r.vitorias)}v`
      },
      sin: {
        nome: "Sinuca",
        tabela: "sin_ranking",
        tempo: "atualizado_em",
        // coluna que muda quando há algo para anunciar
        apelidos: ["sinuca", "sin", "bilhar"],
        chave: (r) => r.nome_key,
        // Sinuca tem dois rankings: online e contra a CPU.
        grupos: ["online", "cpu"],
        detectar(antes, depois) {
          const out = [];
          if (sobe(antes, depois, "vitorias_online")) {
            out.push({ msg: "sin_online", grupo: "online", vars: { vitorias: fmtVit(depois.vitorias_online) } });
          }
          if (sobe(antes, depois, "vitorias_cpu")) {
            out.push({ msg: "sin_cpu", grupo: "cpu", vars: { vitorias: fmtVit(depois.vitorias_cpu) } });
          }
          return out;
        },
        participaGrupo: (r, g) => num(r[`vitorias_${g}`]) + num(r[`derrotas_${g}`]) > 0,
        ordemGrupo: (g) => (a, b) => num(b[`vitorias_${g}`]) - num(a[`vitorias_${g}`]),
        topoGrupo: (g) => (r) => `${r.nome} ${fmtNum(r[`vitorias_${g}`])}v`
      },
      bmb: {
        nome: "Bomber",
        tabela: "bmb_ranking",
        tempo: "atualizado_em",
        // coluna que muda quando há algo para anunciar
        apelidos: ["bomber", "bmb", "bomba"],
        chave: (r) => r.nome_key,
        detectar(antes, depois) {
          const ganhouPontos = sobe(antes, depois, "pontos");
          const venceu = sobe(antes, depois, "vitorias");
          if (ganhouPontos) {
            return [{
              msg: venceu ? "bmb_pontos_vitoria" : "bmb_pontos",
              vars: {
                delta: fmtNum(num(depois.pontos) - num(antes?.pontos)),
                total: fmtNum(depois.pontos),
                vitorias: fmtVit(depois.vitorias)
              }
            }];
          }
          if (venceu) return [{ msg: "bmb_vitoria", vars: { total: fmtNum(depois.pontos), vitorias: fmtVit(depois.vitorias) } }];
          return [];
        },
        participa: (r) => num(r.partidas) > 0,
        ordem: (a, b) => num(b.pontos) - num(a.pontos),
        topo: (r) => `${r.nome} ${fmtNum(r.pontos)}`
      },
      snk: {
        nome: "Snake Vibe",
        tabela: "snk_ranking",
        tempo: "atualizado_em",
        // coluna que muda quando há algo para anunciar
        apelidos: ["snake", "snk", "snakevibe", "cobra"],
        chave: (r) => r.nome_key,
        detectar(antes, depois) {
          if (!sobe(antes, depois, "vitorias")) return [];
          return [{ msg: "snk_vitoria", vars: { vitorias: fmtVit(depois.vitorias) } }];
        },
        participa: (r) => num(r.partidas) > 0,
        ordem: (a, b) => num(b.vitorias) - num(a.vitorias),
        topo: (r) => `${r.nome} ${fmtNum(r.vitorias)}v`
      }
    };
  }
});

// src/commands/TopCommand.js
var TopCommand_default;
var init_TopCommand = __esm({
  "src/commands/TopCommand.js"() {
    init_jogos();
    TopCommand_default = {
      name: "top",
      // Command name
      /**
       * !top [jogo] [modo]  — mostra o top 5 de um jogo do RAV.GAMES.
       * Ex.: *top flappy · *top devil · *top snake2 · *top uno · *top sinuca cpu
       */
      async execute(bot2, xatID, message, from) {
        const rk = bot2.ranking;
        if (!rk?.sb) return bot2.reply("O ranking n\xE3o est\xE1 conectado.", xatID, from);
        let [jogoTxt, extra] = message.trim().split(/\s+/);
        let id = extra ? acharJogo(`${jogoTxt}${extra}`) : null;
        if (id) extra = void 0;
        else id = acharJogo(jogoTxt || "flappy");
        if (!id) {
          const nomes = Object.values(JOGOS).map((j) => j.apelidos[0]).join(", ");
          return bot2.reply(`Jogo n\xE3o encontrado. Use: ${bot2.state.settings.char}top ${nomes}`, xatID, from);
        }
        const jogo = JOGOS[id];
        let grupo, rotulo = jogo.nome, linhaTxt = jogo.topo;
        if (jogo.grupos) {
          grupo = jogo.grupos.includes((extra || "").toLowerCase()) ? extra.toLowerCase() : jogo.grupos[0];
          rotulo += ` (${grupo === "cpu" ? "vs CPU" : grupo})`;
          linhaTxt = jogo.topoGrupo(grupo);
        } else if (jogo.grupo) {
          grupo = String(Number(extra) || 1);
          rotulo += ` modo ${grupo}`;
        }
        const lista = rk.lista(id, grupo).slice(0, 5);
        if (!lista.length) return bot2.reply(`Ningu\xE9m no ranking de ${rotulo} ainda.`, xatID, from);
        const texto = `Top ${rotulo}: ` + lista.map((r, i) => `${i + 1}\xBA ${linhaTxt(r)}`).join(" | ");
        await bot2.reply(texto, xatID, from);
      }
    };
  }
});

// src/commands/WelcomeMsgCommand.js
var WelcomeMsgCommand_default;
var init_WelcomeMsgCommand = __esm({
  "src/commands/WelcomeMsgCommand.js"() {
    WelcomeMsgCommand_default = {
      name: "welcomemsg",
      // Command name
      /**
       * Executes the command.
       * @param {Bot} bot - Bot instance
       * @param {string} xatID - User ID
       * @param {string} message - Message
       * @param {string} from - Source (main, pc, pm)
       */
      async execute(bot2, xatID, message, from) {
        if (!bot2.hasPermission(xatID, from)) return;
        if (!message) {
          return await bot2.reply(
            `The current welcome message is: ${bot2.state.settings.welcome_msg}. Options: {chatname} {chatid} {user} {name} {uid}.`,
            xatID,
            from
          );
        }
        await bot2.updateDb({ welcome_msg: message });
        await bot2.reply(
          `Welcome message updated to: ${message}`,
          xatID,
          from
        );
      }
    };
  }
});

// src/commands/WelcomeTypeCommand.js
var WelcomeTypeCommand_default;
var init_WelcomeTypeCommand = __esm({
  "src/commands/WelcomeTypeCommand.js"() {
    WelcomeTypeCommand_default = {
      name: "welcometype",
      // Command name
      /**
       * Executes the command.
       * @param {Bot} bot - Bot instance
       * @param {string} xatID - User ID
       * @param {string} message - Message
       * @param {string} from - Source (main, pc, pm)
       */
      async execute(bot2, xatID, message, from) {
        if (!bot2.hasPermission(xatID, from)) return;
        if (!message) {
          return await bot2.reply(
            `The current welcome type is: *${bot2.state.settings.welcome_type.toUpperCase()}*. To change, use *welcometype PC or *welcometype PM.`,
            xatID,
            from
          );
        }
        const normalizedMessage = message.trim().toLowerCase();
        if (!["pc", "pm"].includes(normalizedMessage)) {
          return await bot2.reply(
            "Invalid command! Use *welcometype PC or *welcometype PM.",
            xatID,
            from
          );
        }
        await bot2.updateDb({ welcome_type: normalizedMessage });
        await bot2.reply(
          `Welcome message type updated to: *${normalizedMessage.toUpperCase()}*`,
          xatID,
          from
        );
      }
    };
  }
});

// src/commands/_all.js
var all_default2;
var init_all2 = __esm({
  "src/commands/_all.js"() {
    init_PrCommand();
    init_PgCommand();
    init_PsCommand();
    init_PcCommand();
    init_PfCommand();
    init_QqCommand();
    init_JogadoresCommand();
    init_StartbCommand();
    init_StartgCommand();
    init_StopbCommand();
    init_ConferirCommand();
    init_CsCommand();
    init_ClCommand();
    init_CfCommand();
    init_CcCommand();
    init_CstopCommand();
    init_AnunciosCommand();
    init_AvatarCommand();
    init_CharCommand();
    init_ClearCommand();
    init_CommandsCommand();
    init_HomeCommand();
    init_IdCommand();
    init_InfoCommand();
    init_ModCommand();
    init_NickCommand();
    init_PcbackCommand();
    init_PingCommand();
    init_PstyleCommand();
    init_RegCommand();
    init_RestartCommand();
    init_SayCommand();
    init_StatusCommand();
    init_StealthCommand();
    init_TopCommand();
    init_WelcomeMsgCommand();
    init_WelcomeTypeCommand();
    all_default2 = [
      StartbCommand_default,
      StartgCommand_default,
      StopbCommand_default,
      ConferirCommand_default,
      CsCommand_default,
      ClCommand_default,
      CfCommand_default,
      CcCommand_default,
      CstopCommand_default,
      JogadoresCommand_default,
      QqCommand_default,
      PrCommand_default,
      PgCommand_default,
      PsCommand_default,
      PcCommand_default,
      PfCommand_default,
      AnunciosCommand_default,
      AvatarCommand_default,
      CharCommand_default,
      ClearCommand_default,
      CommandsCommand_default,
      HomeCommand_default,
      IdCommand_default,
      InfoCommand_default,
      ModCommand_default,
      NickCommand_default,
      PcbackCommand_default,
      PingCommand_default,
      PstyleCommand_default,
      RegCommand_default,
      RestartCommand_default,
      SayCommand_default,
      StatusCommand_default,
      StealthCommand_default,
      TopCommand_default,
      WelcomeMsgCommand_default,
      WelcomeTypeCommand_default
    ];
  }
});

// src/core/CustomCommands.js
import { readFileSync } from "fs";
function carregarComandos(logger) {
  try {
    const bruto = JSON.parse(readFileSync("./comandos.json", "utf-8"));
    const out = /* @__PURE__ */ new Map();
    for (const [nome, v] of Object.entries(bruto)) {
      const cfg = typeof v === "string" ? { resposta: v } : v || {};
      if (!cfg.resposta) continue;
      out.set(nome.toLowerCase().replace(/^[!\/]/, ""), cfg);
    }
    logger.info(`Comandos do comandos.json: ${[...out.keys()].join(", ") || "nenhum"}.`);
    return out;
  } catch (e) {
    if (e.code !== "ENOENT") logger.error(`comandos.json com erro (${e.message}). Confira v\xEDrgulas e aspas.`);
    return /* @__PURE__ */ new Map();
  }
}
async function executarComando(bot2, cfg, xatID, from) {
  if (cfg.so_dono && !bot2.hasPermission(xatID, from)) return;
  const user = bot2.state.getUser(Number(xatID));
  const texto = String(cfg.resposta).replace(/\{nome\}/g, user?.getNick?.() || String(xatID)).replace(/\{id\}/g, String(xatID));
  const onde = ["pm", "pc"].includes(cfg.onde) ? cfg.onde : from === "main" ? "main" : from;
  await bot2.reply(texto, xatID, onde);
}
var init_CustomCommands = __esm({
  "src/core/CustomCommands.js"() {
  }
});

// src/core/CommandHandler.js
var CommandHandler;
var init_CommandHandler = __esm({
  "src/core/CommandHandler.js"() {
    init_all2();
    init_CustomCommands();
    CommandHandler = class {
      /**
       * Creates a CommandHandler instance.
       * @param {Object} bot Bot instance.
       */
      constructor(bot2) {
        this.bot = bot2;
        this.commands = /* @__PURE__ */ new Map();
      }
      /**
       * Initializes the command handler by loading all commands.
       * @return {Promise<void>}
       */
      async init() {
        for (const command of all_default2) {
          const { name, execute } = command;
          if (name && typeof execute === "function") {
            this.commands.set(name.toLowerCase(), command);
          }
        }
        this.bot.commands = this.commands;
        this.custom = carregarComandos(this.bot.logger);
        this.bot.customCommands = this.custom;
      }
      /**
       * Handles a command message.
       * @param {string} text Command message (e.g. "/cmd args").
       * @param {number|string} xatID User ID.
       * @param {string} [from] Source (default 'main').
       * @return {Promise<void>}
       */
      async handle(text, xatID, from = "main") {
        const [cmd, ...args] = text.split(" ");
        const commandName = cmd.slice(1).toLowerCase();
        if (this.commands.has(commandName)) {
          await this.commands.get(commandName).execute(this.bot, xatID, args.join(" "), from);
        } else if (this.custom?.has(commandName)) {
          await executarComando(this.bot, this.custom.get(commandName), xatID, from);
        }
      }
    };
  }
});

// src/models/Settings.js
import { DataTypes } from "sequelize";
var Settings;
var init_Settings = __esm({
  "src/models/Settings.js"() {
    init_Database();
    Settings = sequelize.define("settings", {
      maxKicks: {
        type: DataTypes.INTEGER,
        defaultValue: 3
      },
      banDurationHours: {
        type: DataTypes.INTEGER,
        defaultValue: 1
      },
      capsLockMax: {
        type: DataTypes.INTEGER,
        defaultValue: 6
      },
      linesMax: {
        type: DataTypes.INTEGER,
        defaultValue: 4
      },
      maxLetters: {
        type: DataTypes.INTEGER,
        defaultValue: 8
      },
      maxSmilies: {
        type: DataTypes.INTEGER,
        defaultValue: 4
      },
      modFilters: {
        type: DataTypes.BOOLEAN,
        defaultValue: true
      },
      capsLockDetect: {
        type: DataTypes.BOOLEAN,
        defaultValue: true
      },
      floodDetect: {
        type: DataTypes.BOOLEAN,
        defaultValue: true
      },
      inappDetect: {
        type: DataTypes.BOOLEAN,
        defaultValue: true
      },
      spamDetect: {
        type: DataTypes.BOOLEAN,
        defaultValue: true
      },
      spamSmiliesDetect: {
        type: DataTypes.BOOLEAN,
        defaultValue: true
      },
      linkDetect: {
        type: DataTypes.BOOLEAN,
        defaultValue: true
      },
      openAiDetect: {
        type: DataTypes.BOOLEAN,
        defaultValue: true
      },
      linkWhitelist: {
        type: DataTypes.STRING,
        defaultValue: "xat.wiki,xatblog.net,xatimg.com,xat.com,google.com,facebook.com,instagram.com,twitter.com,discord.gg,youtube.com"
      },
      char: {
        type: DataTypes.STRING,
        defaultValue: "*"
      },
      welcome_msg: {
        type: DataTypes.STRING,
        defaultValue: "Welcome to {chatname}, {name}!"
      },
      welcome_type: {
        type: DataTypes.STRING,
        defaultValue: "pm"
      },
      nick: {
        type: DataTypes.STRING,
        defaultValue: "Bot"
      },
      stealth: {
        type: DataTypes.STRING,
        defaultValue: "disable"
      },
      status: {
        type: DataTypes.STRING,
        defaultValue: "xat.com"
      },
      avatar: {
        type: DataTypes.STRING,
        defaultValue: "171"
      },
      pcback: {
        type: DataTypes.STRING,
        defaultValue: "https://i.thuk.space/pcback.jpg"
      },
      home: {
        type: DataTypes.STRING,
        defaultValue: "xat.com"
      },
      pstyle_image: {
        type: DataTypes.STRING,
        defaultValue: "https://i.thuk.space/tucco.gif"
      },
      pstyle_color: {
        type: DataTypes.STRING,
        defaultValue: "#000000"
      },
      pstyle_icons: {
        type: DataTypes.STRING,
        defaultValue: "true"
      },
      pstyle_grad: {
        type: DataTypes.STRING,
        defaultValue: "pg1"
      },
      statusfx_effect: {
        type: DataTypes.STRING,
        defaultValue: "1"
      },
      statusfx_speed: {
        type: DataTypes.STRING,
        defaultValue: "3"
      },
      statusfx_status2: {
        type: DataTypes.STRING,
        defaultValue: ""
      },
      statusfx_wave_frequency: {
        type: DataTypes.STRING,
        defaultValue: "5"
      },
      avatareffect: {
        type: DataTypes.STRING,
        defaultValue: ""
      },
      avatarframe: {
        type: DataTypes.STRING,
        defaultValue: "none"
      },
      avatarspeed: {
        type: DataTypes.STRING,
        defaultValue: "13"
      },
      avatarcolor: {
        type: DataTypes.STRING,
        defaultValue: "#FFFFFF"
      },
      pcplus: {
        type: DataTypes.STRING,
        defaultValue: "off"
      }
    }, {
      timestamps: false
    });
  }
});

// src/api/OpenAI.js
import axios2 from "axios";
var OpenAI;
var init_OpenAI = __esm({
  "src/api/OpenAI.js"() {
    OpenAI = class {
      /**
       * Initializes OpenAI client using API key from state.
       */
      constructor(state) {
        this.state = state;
        this.baseUrl = "https://api.openai.com/v1/";
        this.apiKey = this.state.envData.openaiApiKey;
        this.client = axios2.create({
          baseURL: this.baseUrl,
          headers: {
            "Authorization": `Bearer ${this.apiKey}`,
            "Content-Type": "application/json",
            "Accept": "application/json",
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
          }
        });
      }
      /**
       * Sends input to OpenAI moderation endpoint.
       * @param {string|string[]} input Text or array of texts to moderate.
       * @return {Promise<Object>} OpenAI API moderation response.
       */
      async moderate(input) {
        try {
          const response = await this.client.post(
            "moderations",
            {
              model: "omni-moderation-latest",
              input
            }
          );
          return response.data;
        } catch (error) {
          if (error.status === 401)
            console.log("[OpenAI] Invalid token");
          return { error: "Failed to moderate content" };
        }
      }
      /**
       * Parses moderation result into friendly boolean flags.
       * @param {Object} result OpenAI moderation API response.
       * @return {Object} Object with boolean flags for each moderation category.
       */
      static parseModerationResult(result) {
        const r = result?.results?.[0] || {};
        const c = r.categories || {};
        return {
          isFlagged: !!r.flagged,
          isSexual: !!c["sexual"],
          isSexualMinors: !!c["sexual/minors"],
          isHarassment: !!c["harassment"],
          isHarassmentThreatening: !!c["harassment/threatening"],
          isHate: !!c["hate"],
          isHateThreatening: !!c["hate/threatening"],
          isIllicit: !!c["illicit"],
          isIllicitViolent: !!c["illicit/violent"],
          isSelfHarm: !!c["self-harm"],
          isSelfHarmIntent: !!c["self-harm/intent"],
          isSelfHarmInstructions: !!c["self-harm/instructions"],
          isViolence: !!c["violence"],
          isViolenceGraphic: !!c["violence/graphic"]
        };
      }
    };
  }
});

// src/core/Bot.js
var Bot_exports = {};
__export(Bot_exports, {
  Bot: () => Bot
});
import { promises as fs } from "fs";
var Bot;
var init_Bot = __esm({
  "src/core/Bot.js"() {
    init_logger();
    init_state();
    init_websocket();
    init_XatBlogAPI();
    init_helpers();
    init_PacketHandler();
    init_CommandHandler();
    init_Settings();
    init_OpenAI();
    init_config();
    Bot = class {
      /**
       * Initializes the bot instance, handlers and WebSocket.
       */
      constructor() {
        this.logger = setupLogger();
        this.state = new BotState();
        this.OpenAI = new OpenAI(this.state);
        this.xatBlogAPI = new XatBlogAPI();
        this.packetHandler = new PacketHandler(this);
        this.commandHandler = new CommandHandler(this);
        this.reconnectTimer = null;
        this.reconnectAttempts = 0;
        this.listeners = { ready: [] };
        this.init();
      }
      /**
       * Initializes the bot, loads settings, logs in,
       * and connects to the chat server.
       */
      async init() {
        try {
          await this.getFromDb();
          if (!this.state.settings) {
            await Settings.create({
              id: 1,
              modFilters: envBool("MODERACAO", false),
              welcome_msg: process.env.BOAS_VINDAS || "off"
            });
            await this.getFromDb();
          }
          await this.applyEnvSettings();
          await this.getChatInfo();
          await this.packetHandler.init();
          await this.commandHandler.init();
          try {
            const data = await fs.readFile("./badwords.json", "utf-8");
            const allBadwords = JSON.parse(data);
            const lang = (this.state.envData.language || "en").toLowerCase();
            if (lang === "all") {
              const merged = Object.values(allBadwords).flat();
              this.state.badwords = Array.from(new Set(merged.map((w) => (w || "").trim().toLowerCase()).filter(Boolean)));
            } else {
              this.state.badwords = allBadwords[lang] || allBadwords["en"] || [];
            }
          } catch (e) {
          }
          await this.login();
          await this.connect();
          await this.keepRunning();
        } catch (error) {
          this.logger.error(`Init error: ${error.message} - ${error.stack}`);
          process.exit(1);
        }
      }
      /**
       * Log in to xat.
       */
      async login() {
        var loginData;
        try {
          loginData = JSON.parse(await fs.readFile(LOGIN_FILE, "utf-8"));
        } catch {
        }
        if (loginData?.i === void 0) {
          this.state.isLoggingIn = true;
        } else {
          this.state.loginInfo = loginData;
        }
      }
      /**
       * Establishes a WebSocket connection.
       * @param {number} room - Chat ID
       */
      async connect(room = 0) {
        this.state.ws = WebSocketData(this, room);
      }
      /**
       * Reconnects after an unexpected disconnect, waiting longer each time
       * (3s, 6s, 12s ... up to 60s) so xat does not get hammered.
       */
      scheduleReconnect() {
        if (this.reconnectTimer) return;
        const delay = Math.min(6e4, 3e3 * 2 ** this.reconnectAttempts);
        this.reconnectAttempts++;
        this.logger.info(`Conex\xE3o caiu. Tentando de novo em ${Math.round(delay / 1e3)}s...`);
        this.reconnectTimer = setTimeout(() => {
          this.reconnectTimer = null;
          this.connect();
        }, delay);
      }
      /**
       * Called when the bot is fully inside the chat.
       */
      onReady() {
        const first = !this.state.wasReady;
        this.state.wasReady = true;
        this.state.inChat = true;
        this.reconnectAttempts = 0;
        this.logger.info(`Bot conectado no chat ${this.state.chatInfo.name || this.state.chatInfo.id}.`);
        for (const fn of this.listeners.ready) {
          try {
            fn(first);
          } catch (e) {
            this.logger.error(`ready listener: ${e.message}`);
          }
        }
      }
      on(event, fn) {
        (this.listeners[event] ||= []).push(fn);
      }
      /**
       * Applies bot look (nick, status, avatar, home) from environment variables,
       * so it survives redeploys even without a persistent disk.
       */
      async applyEnvSettings() {
        const map = {
          BOT_NICK: "nick",
          BOT_STATUS: "status",
          BOT_AVATAR: "avatar",
          BOT_HOME: "home",
          BOT_PCBACK: "pcback",
          BOT_PREFIXO: "char"
        };
        const update = {};
        for (const [env, field] of Object.entries(map)) {
          const v = process.env[env];
          if (v !== void 0 && v !== "" && v !== this.state.settings[field]) update[field] = v;
        }
        if (process.env.MODERACAO !== void 0 && process.env.MODERACAO !== "") {
          const on = envBool("MODERACAO", false);
          if (on !== Boolean(this.state.settings.modFilters)) update.modFilters = on;
        }
        if (process.env.BOAS_VINDAS !== void 0 && process.env.BOAS_VINDAS !== "" && process.env.BOAS_VINDAS !== this.state.settings.welcome_msg) {
          update.welcome_msg = process.env.BOAS_VINDAS;
        }
        if (Object.keys(update).length) await this.updateDb(update);
      }
      /**
       * Sends a packet to xat.
       * @param {string} name - Packet name
       * @param {object} data - Packet data
       */
      async send(name, data) {
        if (!this.state.ws) return;
        try {
          let packet = `<${name} `;
          for (const [key, value] of Object.entries(data)) {
            if (value !== false && value !== void 0 && value !== null) {
              packet += `${key}="${sanitize(value.toString())}" `;
            }
          }
          packet += packet.endsWith(" ") ? "/>" : " />";
          this.logger.info(`>> ${packet}`);
          this.state.ws.send(packet + "\0");
        } catch (error) {
          this.logger.error(`Send error: ${error.message} - ${error.stack}`);
        }
      }
      /**
       * Retrieves about the current chat.
       */
      async getChatInfo() {
        if (this.state.envData.chatId) {
          this.state.chatInfo = { id: this.state.envData.chatId, name: this.state.envData.chat || String(this.state.envData.chatId) };
          return;
        }
        const data = await this.xatBlogAPI.chatInfo(this.state.envData.chat);
        if (!data?.chat?.id) {
          this.logger.error(`Chat "${this.state.envData.chat}" n\xE3o encontrado. Confira BOT_CHAT ou defina BOT_CHAT_ID com o n\xFAmero do chat.`);
          process.exit(1);
        }
        this.state.chatInfo = data.chat;
      }
      /**
       * Reply to a message.
       * @param {string} message - Message
       * @param {string} to - User ID
       */
      async reply(message, userId, to) {
        if (to === "pm") {
          return await this.sendPM(message, userId);
        } else if (to === "pc") {
          return await this.sendPC(message, userId);
        }
        await this.sendMessage(message);
      }
      /**
       * Sends a PC to a user.
       * @param {string} message - Message
       * @param {number} userId - User ID
       */
      async sendPC(message, userId) {
        await this.send("p", {
          u: userId,
          t: message,
          s: 2,
          d: this.state.loginInfo.i
        });
      }
      /**
       * Sends a PM to a user.
       * @param {string} message - Message
       * @param {number} userId - User ID
       */
      async sendPM(message, userId) {
        await this.send("p", {
          u: userId,
          t: message
        });
      }
      /**
       * Sends a message to the chat room.
       * @param {string} message - Message
       */
      async sendMessage(message) {
        await this.send("m", {
          t: message,
          u: this.state.loginInfo.i
        });
      }
      /**
       * Restart xat bot.
       */
      async restart() {
        if (this.reconnectTimer) {
          clearTimeout(this.reconnectTimer);
          this.reconnectTimer = null;
        }
        const old = this.state.ws;
        if (old && old.readyState === 1) await this.send("C", {});
        this.state.isConnected = false;
        this.state.inChat = false;
        this.state.ws = null;
        try {
          old?.terminate();
        } catch {
        }
        this.connect();
      }
      /**
       * Force the bot to relogin.
       */
      async relogin() {
        await this.send("v", {
          n: this.state.loginInfo.i,
          p: 0
        });
      }
      /**
       * Load data from settings.
       */
      async getFromDb() {
        this.state.settings = await Settings.findOne({
          where: { id: 1 }
        });
      }
      /**
       * Update fields on database.
       * @param {object} toUpdate 
       */
      async updateDb(toUpdate) {
        try {
          await Settings.update(toUpdate, {
            where: { id: 1 }
          });
          await this.getFromDb();
        } catch (error) {
          this.logger.error(`Error updating settings: ${error} - ${error.stack}`);
        }
      }
      /**
       * Kicks a user.
       * @param {number} userId - User ID to kick.
       * @param {string} [reason=''] - Reason for kick.
       * @param {string} [sound=''] - Optional sound string.
       */
      async kick(userId, reason = "", sound = "") {
        const maxKicks = Number(this.state.settings.maxKicks);
        const banDurationHours = Number(this.state.settings.banDurationHours);
        const user = this.state.getUser(userId);
        if (!user || user.isMod() || user.isOwner() || user.isMain()) return;
        if (maxKicks > 0 && banDurationHours > 0) {
          const kicks = this.state.incrementKick(userId);
          reason += ` [${kicks}/${maxKicks}]`;
          if (kicks >= maxKicks) {
            this.state.resetKicks(userId);
            return this.ban(userId, banDurationHours, reason);
          }
        }
        this.send("c", {
          p: reason + sound,
          u: userId,
          t: "/k"
        });
      }
      /**
       * Bans a user for a specified number of hours.
       * @param {number} userId - User ID to ban.
       * @param {number} hours - Duration in hours.
       * @param {string} reason - Reason for ban.
       * @param {string} [type='g'] - Ban type (default global).
       * @param {string} [gamebanid=''] - Optional gameban ID.
       */
      async ban(userId, hours, reason, type = "g", gamebanid = "") {
        if (hours < 0) hours = 1;
        const seconds = hours * 3600;
        const packet = {
          p: reason,
          u: userId,
          t: `/${type}${seconds}`
        };
        if (gamebanid) packet.w = gamebanid;
        this.send("c", packet);
      }
      /**
       * Unbans a user.
       * @param {number} userId - User ID to unban.
       */
      async unban(userId) {
        this.send("c", {
          u: userId,
          t: "/u"
        });
      }
      /**
       * Changes a user's rank.
       * @param {number} userId - User ID.
       * @param {string} rank - Rank string: 'owner', 'moderator', 'member', 'guest'.
       */
      async giveRank(userId, rank) {
        const rankCmd = {
          owner: "/M",
          moderator: "/m",
          member: "/e",
          guest: "/r"
        };
        if (!rankCmd[rank]) return;
        this.send("c", {
          u: userId,
          t: rankCmd[rank]
        });
      }
      /**
       * Gives a temporary rank to a user.
       * @param {number} userId - User ID.
       * @param {string} rank - Rank string: 'owner', 'moderator', 'member'.
       * @param {number} hours - Number of hours (1-24).
       */
      async giveTempRank(userId, rank, hours) {
        if (!hours || hours < 1 || hours > 24) hours = 1;
        const rankCmd = {
          owner: "/mo",
          moderator: "/m",
          member: "/mb"
        };
        if (!rankCmd[rank]) return;
        await this.sendPC(`${rankCmd[rank]}${hours}`, userId);
      }
      /**
       * Moderation filter based on OpenAI.
       * @param {number} userId - User ID
       * @param {string} message - Message to check
       */
      async moderationFilters(userId, message) {
        if (!message || !userId) return;
        const capsLockDetect = this.state.settings.capsLockDetect ?? true;
        const capsLockMax = Number(this.state.settings.capsLockMax) || 5;
        const floodDetect = this.state.settings.floodDetect ?? true;
        const linesMax = Number(this.state.settings.linesMax) || 4;
        const spamDetect = this.state.settings.spamDetect ?? true;
        const maxLetters = Number(this.state.settings.maxLetters) || 4;
        const spamSmiliesDetect = this.state.settings.spamSmiliesDetect ?? true;
        const maxSmilies = Number(this.state.settings.maxSmilies) || 4;
        const linkDetect = this.state.settings.linkDetect ?? true;
        const openAiDetect = this.state.settings.openAiDetect ?? true;
        const inappDetect = this.state.settings.inappDetect ?? true;
        const linkWhitelist = (this.state.settings.linkWhitelist || "").split(",").map((s) => s.trim()).filter(Boolean);
        const now = Date.now();
        let reason = null;
        if (capsLockDetect) {
          const text = message.replace(/\s*\([^)]*\)/g, "").trim();
          const caps = (text.match(/\b[A-Z]{2,}\b/g) || []).length;
          if (caps > capsLockMax)
            reason = `Too many words in caps (${caps}/${capsLockMax} allowed)`;
        }
        if (!reason && floodDetect) {
          if (this.state.lastMessageUserId !== userId || now - this.state.lastMessageTimestamp > 3e4)
            this.state.usersFlood[userId] = 1;
          else
            this.state.usersFlood[userId] = (this.state.usersFlood[userId] || 0) + 1;
          if (this.state.lastMessageUserId !== null && this.state.lastMessageUserId !== userId)
            this.state.usersFlood[this.state.lastMessageUserId] = 0;
          this.state.lastMessageUserId = userId;
          this.state.lastMessageTimestamp = now;
          if (this.state.usersFlood[userId] > linesMax) {
            this.state.usersFlood[userId] = 0;
            reason = `Flood detected: limit is ${linesMax} consecutive messages`;
          }
        }
        if (!reason && spamDetect) {
          const text = message.replace(/\s*\([^)]*\)/g, "").trim();
          for (const word of text.split(" ")) {
            const w = word.toLowerCase().replace(/[- =+*~.,?!|&%\[\]{}k]/g, "");
            if (w && new RegExp(`(.)\\1{${maxLetters},}`).test(w)) {
              reason = `Repeated letters detected (max ${maxLetters} consecutive)`;
              break;
            }
          }
        }
        if (!reason && spamSmiliesDetect) {
          const text = message.toLowerCase().replace(/[^a-z :()]/g, "");
          const smilies = [":)", ":d", ":p", ";)", ":s", ":$", ":@", ":'(", ":-*", ":("];
          let smilieCount = 0;
          for (const word of text.split(" ")) {
            if (word) {
              if (word.startsWith("(") && !word.includes(" ")) smilieCount++;
              if (smilies.includes(word)) smilieCount++;
            }
          }
          if (smilieCount > maxSmilies)
            reason = `Too many smilies. Limit is ${maxSmilies} per message`;
        }
        if (!reason && linkDetect) {
          const text = message.toLowerCase();
          let allowed = false;
          for (const wl of linkWhitelist) if (wl && text.includes(wl)) allowed = true;
          if (!allowed && /(https?:\/\/|www\.|[a-z0-9-]+\.[a-z]{2,})/i.test(text))
            reason = "Links are not allowed in chat";
        }
        if (!reason && inappDetect && this.state.badwords.length > 0) {
          const msgNorm = message.toLowerCase().normalize("NFKC");
          for (const wordRaw of this.state.badwords) {
            const word = (wordRaw || "").trim();
            if (!word) continue;
            let pattern;
            if (word.includes(" ")) {
              const part = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ +/g, "[\\s\\p{P}]+");
              pattern = new RegExp(`\\b${part}\\b`, "iu");
            } else {
              pattern = new RegExp(`\\b${word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "iu");
            }
            if (pattern.test(msgNorm)) {
              reason = `Inappropriate language detected`;
              break;
            }
          }
        }
        if (!reason && openAiDetect) {
          try {
            const result = await this.OpenAI.moderate(message);
            const flags = this.OpenAI.constructor.parseModerationResult(result);
            if (flags.isFlagged) {
              const flagged = Object.entries(flags).filter(([k, v]) => k !== "isFlagged" && v === true).map(([k]) => k.replace(/^is/, ""));
              reason = `${flagged.join(", ") || "No reason"}`;
            }
          } catch (e) {
          }
        }
        if (reason) {
          await this.kick(userId, reason);
          return;
        }
      }
      /**
       * Keeps the bot running and run tasks.
       */
      async keepRunning() {
        runIfConnected(() => this.state.ws.ping(), this, 3e4);
        setInterval(() => {
          const ws = this.state.ws;
          if (!ws || ws.readyState !== 1) return;
          if (Date.now() - (this.state.lastPong || 0) > 12e4) {
            this.logger.info("Sem resposta do xat h\xE1 2 minutos, reconectando...");
            ws.terminate();
          }
        }, 3e4);
        runIfConnected(() => this.send("ping", []), this, 6e4);
        runIfConnected(() => this.send("c", {
          u: this.state.loginInfo.i,
          t: "/KEEPALIVE"
        }), this, 9e5);
      }
      /**
       * Checks if a user has enough permissions.
       * @param {number} uid - User ID
       * @param {string} from - Source (main, pc, pm)
       * @returns {boolean} - True or False
       */
      hasPermission(uid, from) {
        const hasPermission = this.state.envData.owners?.includes(Number(uid));
        if (!hasPermission) {
          this.reply(
            "S\xF3 os donos do bot podem usar esse comando.",
            uid,
            from === "main" ? "pm" : from
          );
          return false;
        }
        return true;
      }
    };
  }
});

// src/ranking/RankingWatcher.js
var RankingWatcher_exports = {};
__export(RankingWatcher_exports, {
  RankingWatcher: () => RankingWatcher
});
import { readFileSync as readFileSync2 } from "fs";
import { createClient } from "@supabase/supabase-js";
import WebSocket2 from "ws";
function carregarMensagens(logger) {
  try {
    const arq = JSON.parse(readFileSync2("./mensagens.json", "utf-8"));
    return { ...MENSAGENS_PADRAO, ...arq };
  } catch (e) {
    if (e.code !== "ENOENT") logger.error(`mensagens.json com erro (${e.message}). Usando as mensagens padr\xE3o.`);
    return { ...MENSAGENS_PADRAO };
  }
}
var MENSAGENS_PADRAO, RankingWatcher;
var init_RankingWatcher = __esm({
  "src/ranking/RankingWatcher.js"() {
    init_jogos();
    init_config();
    MENSAGENS_PADRAO = {
      flappy_recorde: "{nome} fez {pontos} pontos no Flappy DJ! Novo recorde pessoal ({pos}\xBA no ranking)",
      ldv_mundo: "{nome} venceu o Mundo {mundo} do RAV Devil! Chegou na fase {fase} com {mortes} mortes ({pos}\xBA no ranking)",
      ldv_zerou: "{nome} ZEROU o RAV Devil! 100 fases com {mortes} mortes ({pos}\xBA no ranking)",
      sn2_recorde: "{nome} fez {pontos} pontos no Snake 2! Novo recorde pessoal ({pos}\xBA no ranking)",
      uno_vitoria_pontos: "{nome} venceu no UNO e fez {delta} pontos! Agora tem {vitorias} ({pos}\xBA no ranking)",
      uno_vitoria: "{nome} venceu no UNO! Agora tem {vitorias} ({pos}\xBA no ranking)",
      sin_online: "{nome} venceu uma partida de Sinuca online! {vitorias} online ({pos}\xBA)",
      sin_cpu: "{nome} venceu a CPU na Sinuca! {vitorias} contra a CPU ({pos}\xBA)",
      bmb_pontos: "{nome} fez {delta} pontos no Bomber! Total: {total} ({pos}\xBA no ranking)",
      bmb_pontos_vitoria: "{nome} venceu no Bomber e fez {delta} pontos! Total: {total} ({pos}\xBA no ranking)",
      bmb_vitoria: "{nome} venceu uma partida no Bomber! ({pos}\xBA no ranking)",
      snk_vitoria: "{nome} venceu no Snake Vibe! {vitorias} ({pos}\xBA no ranking)"
    };
    RankingWatcher = class {
      constructor(bot2, opts = {}) {
        this.bot = bot2;
        this.logger = bot2.logger;
        this.url = opts.url ?? process.env.SUPABASE_URL;
        this.key = opts.key ?? process.env.SUPABASE_KEY;
        this.mensagens = carregarMensagens(this.logger);
        this.ativo = envBool("ANUNCIAR", true);
        this.soTop = Number(process.env.ANUNCIAR_SO_TOP) || 0;
        this.intervalo = Math.max(800, Number(process.env.ANUNCIO_INTERVALO_MS) || 2e3);
        const lista = (process.env.ANUNCIAR_JOGOS || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
        this.jogosAtivos = new Set(lista.length ? lista : Object.keys(JOGOS));
        this.cache = {};
        this.pronto = {};
        for (const id of Object.keys(JOGOS)) {
          this.cache[id] = /* @__PURE__ */ new Map();
          this.pronto[id] = false;
        }
        this.fila = [];
        this.enviando = false;
        this.canal = null;
        this.ultimoJoin = 0;
        this.marca = {};
        this.checando = false;
        this.checagem = Math.max(1e3, Number(process.env.RANKING_CHECAGEM_MS) || 2e4);
        this.reassinarTimer = null;
        this.avisouFalta = /* @__PURE__ */ new Set();
        this.tentouFaltaEm = 0;
        this.faltaMs = Math.max(1e3, Number(process.env.RANKING_FALTA_MS) || 6e4);
      }
      /** Liga a escuta. Sem SUPABASE_URL/SUPABASE_KEY o bot roda só como bot normal. */
      async iniciar() {
        if (!this.url || !this.key) {
          this.logger.info("SUPABASE_URL/SUPABASE_KEY n\xE3o definidos: an\xFAncios de ranking desligados.");
          return;
        }
        this.sb = createClient(this.url, this.key, {
          auth: { persistSession: false, autoRefreshToken: false },
          realtime: { transport: WebSocket2, params: { eventsPerSecond: 20 } }
        });
        await this.carregarTudo();
        this.assinar();
        setInterval(() => this.vigiarCanal(), 6e4);
        setInterval(() => this.checar(), this.checagem);
        setInterval(() => this.esvaziarFila(), this.intervalo);
        this.logger.info(`Ranking: ouvindo ${Object.keys(JOGOS).length} jogos. An\xFAncios ${this.ativo ? "ligados" : "desligados"}.`);
      }
      async carregarTabela(id) {
        const jogo = JOGOS[id];
        const { data, error } = await this.sb.from(jogo.tabela).select("*").limit(1e4);
        if (error) {
          if (!this.avisouFalta.has(id)) {
            this.avisouFalta.add(id);
            this.logger.error(`Ranking: n\xE3o consegui ler ${jogo.tabela} (${error.message}). Os outros jogos seguem normais; tento de novo a cada minuto.`);
          }
          return false;
        }
        if (this.avisouFalta.delete(id)) this.logger.info(`Ranking: ${jogo.tabela} dispon\xEDvel agora.`);
        const m = /* @__PURE__ */ new Map();
        for (const r of data || []) m.set(jogo.chave(r), r);
        this.cache[id] = m;
        this.pronto[id] = true;
        this.atualizarMarca(id, data || []);
        return true;
      }
      async carregarTudo() {
        await Promise.all(Object.keys(JOGOS).map((id) => this.carregarTabela(id)));
      }
      atualizarMarca(id, linhas) {
        const col = JOGOS[id].tempo;
        if (!col) return;
        for (const r of linhas) {
          const v = r?.[col];
          if (v && (!this.marca[id] || Date.parse(v) > Date.parse(this.marca[id]))) this.marca[id] = v;
        }
      }
      /**
       * Pede ao banco só as linhas que mudaram desde a última vista (pela coluna "tempo")
       * e passa cada uma pela mesma comparação do tempo real. O que o tempo real já
       * entregou fica igual no cache, então nada é anunciado duas vezes.
       */
      async checar() {
        if (this.checando || !this.sb) return;
        this.checando = true;
        let recuperadas = 0;
        try {
          const faltando = Object.keys(JOGOS).filter((id) => !this.pronto[id]);
          if (faltando.length && Date.now() - this.tentouFaltaEm > this.faltaMs) {
            this.tentouFaltaEm = Date.now();
            const novas = (await Promise.all(faltando.map((id) => this.carregarTabela(id)))).some(Boolean);
            if (novas) this.assinar();
          }
          for (const [id, jogo] of Object.entries(JOGOS)) {
            if (!this.pronto[id] || !jogo.tempo) continue;
            let q = this.sb.from(jogo.tabela).select("*").order(jogo.tempo, { ascending: true }).limit(200);
            if (this.marca[id]) q = q.gte(jogo.tempo, this.marca[id]);
            const { data, error } = await q;
            if (error) {
              this.logger.error(`Ranking: checagem de ${jogo.tabela} falhou (${error.message}).`);
              continue;
            }
            for (const r of data || []) {
              const antes = this.cache[id].get(jogo.chave(r));
              if (antes && JSON.stringify(antes) === JSON.stringify(r)) continue;
              recuperadas += this.processar(id, { eventType: "UPDATE", new: r }).length;
            }
            this.atualizarMarca(id, data || []);
          }
        } catch (e) {
          this.logger.error(`Ranking: checagem falhou (${e.message}).`);
        } finally {
          this.checando = false;
        }
        if (recuperadas) this.logger.info(`Ranking: ${recuperadas} an\xFAncio(s) recuperado(s) pela checagem (o tempo real n\xE3o avisou).`);
      }
      /** Recria o canal do zero alguns segundos depois de uma queda. */
      reassinarDepois(ms = 5e3) {
        if (this.reassinarTimer) return;
        this.reassinarTimer = setTimeout(() => {
          this.reassinarTimer = null;
          this.assinar();
        }, ms);
      }
      assinar() {
        if (this.canal) {
          const velho = this.canal;
          this.canal = null;
          try {
            this.sb.removeChannel(velho);
          } catch {
          }
        }
        let canal = this.sb.channel(`rav-xat-bot-${Date.now()}`);
        const assinadas = /* @__PURE__ */ new Set();
        for (const [id, jogo] of Object.entries(JOGOS)) {
          if (!this.pronto[id]) continue;
          assinadas.add(id);
          canal = canal.on("postgres_changes", { event: "*", schema: "public", table: jogo.tabela }, (p) => this.processar(id, p));
        }
        this.canal = canal.subscribe((status, err) => {
          if (this.canal !== canal) return;
          if (status === "SUBSCRIBED") {
            this.ultimoJoin = Date.now();
            this.logger.info("Ranking: tempo real conectado.");
            this.carregarTudo().then(() => {
              if (this.canal === canal && Object.keys(JOGOS).some((id) => this.pronto[id] && !assinadas.has(id))) this.assinar();
            });
          } else {
            this.logger.error(`Ranking: tempo real ${status}${err ? ` (${err.message || err})` : ""}. Assinando de novo em 5s.`);
            this.reassinarDepois();
          }
        });
      }
      vigiarCanal() {
        if (!this.canal) return;
        const st = this.canal.state;
        if (st !== "joined" && Date.now() - this.ultimoJoin > 5 * 6e4) {
          this.logger.info(`Ranking: canal em "${st}" h\xE1 muito tempo, assinando de novo.`);
          this.ultimoJoin = Date.now();
          this.assinar();
        }
      }
      /**
       * Recebe uma mudança do Supabase (INSERT/UPDATE/DELETE) de um jogo.
       * Exposto para os testes.
       */
      processar(id, payload) {
        const jogo = JOGOS[id];
        const tipo = payload.eventType;
        const cache = this.cache[id];
        if (tipo === "DELETE") {
          const old = payload.old || {};
          const k2 = (() => {
            try {
              return jogo.chave(old);
            } catch {
              return null;
            }
          })();
          if (k2 && !String(k2).includes("undefined") && cache.has(k2)) cache.delete(k2);
          else this.carregarTabela(id);
          return [];
        }
        const depois = payload.new;
        if (!depois) return [];
        const k = jogo.chave(depois);
        const antes = cache.get(k);
        cache.set(k, depois);
        if (!this.pronto[id]) return [];
        const eventos = jogo.detectar(antes, depois) || [];
        const textos = [];
        for (const ev of eventos) {
          const pos = this.posicao(id, depois, ev.grupo);
          if (this.soTop && (!pos || pos > this.soTop)) continue;
          const texto = this.montar(ev.msg, { nome: depois.nome || depois.nome_key, jogo: jogo.nome, pos, ...ev.vars });
          if (texto) textos.push(texto);
        }
        if (this.ativo && this.jogosAtivos.has(id)) {
          for (const t of textos) this.enfileirar(t);
        }
        return textos;
      }
      /** Lista ordenada do ranking (para posição e para o !top). */
      lista(id, grupo) {
        const jogo = JOGOS[id];
        let linhas = [...this.cache[id].values()];
        if (jogo.grupos) {
          const g = grupo || jogo.grupos[0];
          return linhas.filter((r) => jogo.participaGrupo(r, g)).sort(jogo.ordemGrupo(g));
        }
        if (jogo.grupo && grupo != null) linhas = linhas.filter((r) => jogo.grupo(r) === String(grupo));
        return linhas.filter(jogo.participa).sort(jogo.ordem);
      }
      posicao(id, linha, grupo) {
        const jogo = JOGOS[id];
        const g = grupo ?? (jogo.grupo ? jogo.grupo(linha) : void 0);
        const lista = this.lista(id, g);
        const cmp = jogo.grupos ? jogo.ordemGrupo(g) : jogo.ordem;
        const k = jogo.chave(linha);
        if (!lista.some((r) => jogo.chave(r) === k)) return 0;
        return lista.filter((r) => cmp(r, linha) < 0).length + 1;
      }
      montar(chaveMsg, vars) {
        const modelo = this.mensagens[chaveMsg];
        if (!modelo || String(modelo).trim().toLowerCase() === "off") return null;
        return String(modelo).replace(/\{(\w+)\}/g, (m, v) => vars[v] ?? m);
      }
      enfileirar(texto) {
        this.fila.push(texto);
        if (this.fila.length > 30) this.fila.splice(0, this.fila.length - 30);
      }
      /** Uma mensagem por vez, com intervalo, para o xat não considerar flood. */
      async esvaziarFila() {
        if (this.enviando || !this.fila.length) return;
        if (!this.bot.state.inChat) return;
        if (this.bot.bingo?.ativo || this.bot.qq?.ativo || this.bot.pisao?.ativo || this.bot.cartela?.ativo) return;
        this.enviando = true;
        try {
          const texto = this.fila.shift();
          await this.bot.sendMessage(texto);
          this.logger.info(`An\xFAncio: ${texto}`);
        } catch (e) {
          this.logger.error(`Falha ao anunciar: ${e.message}`);
        } finally {
          this.enviando = false;
        }
      }
    };
  }
});

// src/games/CartelaBingo.js
var CartelaBingo_exports = {};
__export(CartelaBingo_exports, {
  CartelaBingo: () => CartelaBingo,
  TEXTOS: () => TEXTOS2
});
import { randomInt as randomInt2 } from "crypto";
import { readFileSync as readFileSync3 } from "fs";
var TEXTOS2, CartelaBingo;
var init_CartelaBingo = __esm({
  "src/games/CartelaBingo.js"() {
    TEXTOS2 = {
      perguntaModalidade: "Bingo de cartela! Escolha a modalidade: {CL} (linha) ou {CF} (cartela cheia).",
      jaAtivo: "J\xE1 tem um bingo de cartela rolando. Use {CSTOP} para encerrar.",
      semModalidadeAinda: "Primeiro escolha a modalidade: {CL} (linha) ou {CF} (cartela cheia).",
      modalidadeJaEscolhida: "A modalidade j\xE1 foi escolhida ({modo}). Bingo j\xE1 est\xE1 rolando.",
      contagem: "Bingo de cartela ({modo}) come\xE7ando em {s} segundos! Confiram as cartelas (n\xFAmero no come\xE7o do nick).",
      continuando: "Bingo de cartela continuando em {s} segundos!",
      raia: "---------------------------------",
      conferindo: "Conferindo a cartela #{numero}! Tenha paci\xEAncia (D#)",
      ganhou: "{nome} (cartela #{numero}) Parab\xE9ns, bateu {modo}! (clap#) Use {CC} para continuar ou {CSTOP} para encerrar.",
      naoGanhou: "{nome} (cartela #{numero}), ainda n\xE3o bateu {modo}. Use {CC} para continuar ou {CSTOP} para encerrar.",
      acabou: "Sa\xEDram todos os 90 n\xFAmeros! Use {CSTOP} para encerrar.",
      finalizado: "Bingo de cartela finalizado! Tente outra vez (smirk#)",
      semCartela: "{nome}, n\xE3o encontrei o n\xFAmero da sua cartela no nick. Coloque o n\xFAmero no come\xE7o (ex.: 12 Zark) e escreva rav de novo.",
      outroConferindo: "{nome}, j\xE1 estou conferindo outra cartela. Escreva rav de novo quando o bingo voltar."
    };
    CartelaBingo = class _CartelaBingo {
      constructor(bot2) {
        this.bot = bot2;
        this.cartelas = _CartelaBingo.carregarCartelas(bot2?.logger);
        this.estado = "parado";
        this.modalidade = null;
        this.sorteados = [];
        this.timer = null;
        this.conferindoId = null;
        this.conferindoNumero = null;
        this.intervalo = Math.max(1e3, Number(process.env.CARTELA_INTERVALO_MS) || 5e3);
        this.contagemMs = Math.max(0, Number(process.env.CARTELA_CONTAGEM_MS ?? 5e3));
        this.esperaConferir = Math.max(0, Number(process.env.CARTELA_CONFERIR_MS ?? 1e4));
      }
      static carregarCartelas(logger) {
        try {
          const bruto = JSON.parse(readFileSync3("./cartelas.json", "utf-8"));
          const out = {};
          for (const [k, v] of Object.entries(bruto)) out[Number(k)] = v;
          return out;
        } catch (e) {
          logger?.error?.(`cartelas.json com erro (${e.message}). Bingo de cartela ficar\xE1 sem cartelas.`);
          return {};
        }
      }
      get ativo() {
        return this.estado !== "parado";
      }
      get c() {
        return this.bot.state.settings?.char || "*";
      }
      texto(chave, extra = {}) {
        const c = this.c;
        return TEXTOS2[chave].replace("{CL}", `${c}CL`).replace("{CF}", `${c}CF`).replace("{CC}", `${c}CC`).replace("{CSTOP}", `${c}CSTOP`).replace(/\{(\w+)\}/g, (m, k) => extra[k] ?? m);
      }
      async falar(texto) {
        try {
          await this.bot.sendMessage(texto);
        } catch (e) {
          this.bot.logger.error(`CartelaBingo: falha ao enviar (${e.message})`);
        }
      }
      async pm(xatID, texto) {
        try {
          await this.bot.reply(texto, xatID, "pm");
        } catch {
        }
      }
      parar() {
        clearTimeout(this.timer);
        this.timer = null;
      }
      agendar(ms = this.intervalo) {
        this.parar();
        this.timer = setTimeout(() => this.sortear(), ms);
      }
      nomeDe(xatID) {
        const user = this.bot.state.getUser?.(Number(xatID));
        return user?.getRegname?.() || _CartelaBingo.nomeSemNumero(user?.getNick?.() || "") || String(xatID);
      }
      nomeModalidade() {
        return this.modalidade === "cheia" ? "a cartela cheia" : "na linha";
      }
      /** *CS: pergunta a modalidade. */
      async iniciar() {
        if (this.ativo) return "ja_ativo";
        if (this.bot.bingo?.ativo || this.bot.qq?.ativo || this.bot.pisao?.ativo) return "outro_jogo";
        this.estado = "modalidade";
        this.modalidade = null;
        this.sorteados = [];
        this.conferindoId = null;
        this.conferindoNumero = null;
        this.bot.logger.info("Bingo de cartela: aguardando modalidade (*CL ou *CF).");
        await this.falar(this.texto("perguntaModalidade"));
        return true;
      }
      /** *CL ou *CF: define a modalidade e começa a contagem. */
      async escolherModalidade(modo) {
        if (this.estado === "parado") return "nao_iniciado";
        if (this.estado !== "modalidade") return "ja_escolhida";
        this.modalidade = modo;
        this.bot.logger.info(`Bingo de cartela iniciado, modalidade: ${modo}.`);
        await this.contarERodar("contagem");
        return true;
      }
      async contarERodar(chaveTexto) {
        this.estado = "contagem";
        const s = Math.round((chaveTexto === "contagem" ? this.contagemMs : this.contagemMs) / 1e3);
        await this.falar(this.texto(chaveTexto, { s, modo: this.nomeModalidade() }));
        this.parar();
        this.timer = setTimeout(async () => {
          if (this.estado !== "contagem") return;
          await this.falar(TEXTOS2.raia);
          this.estado = "rodando";
          this.agendar();
        }, this.contagemMs);
      }
      async sortear() {
        if (this.estado !== "rodando") return;
        if (!this.bot.state.inChat) return this.agendar(2e3);
        const resto = [];
        for (let n2 = 1; n2 <= 90; n2++) if (!this.sorteados.includes(n2)) resto.push(n2);
        if (!resto.length) {
          this.estado = "pausado";
          await this.falar(this.texto("acabou"));
          return;
        }
        const n = resto[randomInt2(resto.length)];
        this.sorteados.push(n);
        await this.falar(String(n));
        this.agendar();
      }
      /** Alguém escreveu "rav": só o primeiro é conferido. */
      async bingou(xatID) {
        const id = Number(xatID);
        if (this.estado === "pausado" && this.conferindoId !== null && this.conferindoId !== id) {
          await this.pm(id, this.texto("outroConferindo", { nome: this.nomeDe(id) }));
          return false;
        }
        if (this.estado !== "rodando") return false;
        const user = this.bot.state.getUser?.(id);
        const numero = _CartelaBingo.numeroDoNick(user?.getNick?.() || "");
        if (!numero || !this.cartelas[numero]) {
          await this.pm(id, this.texto("semCartela", { nome: this.nomeDe(id) }));
          return false;
        }
        this.parar();
        this.estado = "pausado";
        this.conferindoId = id;
        this.conferindoNumero = numero;
        this.bot.logger.info(`CartelaBingo: ${this.nomeDe(id)} (ID ${id}) pediu bingo com a cartela #${numero} depois de ${this.sorteados.length} n\xFAmeros.`);
        await this.falar(this.texto("conferindo", { numero }));
        this.timer = setTimeout(() => this.darResultado(id), this.esperaConferir);
        return true;
      }
      conferirCartela(numero) {
        const grid = this.cartelas[numero];
        if (!grid) return null;
        const marcado = (v) => v === null || this.sorteados.includes(v);
        const bateu = this.modalidade === "cheia" ? _CartelaBingo.bateuCheia(grid, this.sorteados) : _CartelaBingo.bateuLinha(grid, this.sorteados);
        const faltam = grid.flat().filter((v) => v !== null && !marcado(v));
        return { bateu, faltam };
      }
      async darResultado(id) {
        if (this.estado !== "pausado" || this.conferindoId !== id) return;
        this.conferindoId = null;
        const numero = this.conferindoNumero;
        const r = this.conferirCartela(numero);
        const nome = this.nomeDe(id);
        this.bot.logger.info(`CartelaBingo: ${nome} cartela #${numero} \u2192 ${r?.bateu ? "bateu" : "ainda n\xE3o"}.`);
        const modo = this.nomeModalidade();
        if (r?.bateu) {
          await this.falar(this.texto("ganhou", { nome, numero, modo }));
        } else {
          await this.falar(this.texto("naoGanhou", { nome, numero, modo }));
        }
      }
      /** *CC: continua o sorteio depois da pausa. */
      async continuar() {
        if (this.estado !== "pausado") return this.estado === "parado" ? "nao_iniciado" : "nao_pausado";
        if (this.conferindoId !== null) return "conferindo";
        if (this.sorteados.length >= 90) return "acabou";
        await this.contarERodar("continuando");
        return true;
      }
      /** *CSTOP: encerra o jogo. */
      async finalizar() {
        if (!this.ativo) return false;
        this.parar();
        this.estado = "parado";
        this.modalidade = null;
        this.conferindoId = null;
        this.conferindoNumero = null;
        this.bot.logger.info(`Bingo de cartela finalizado depois de ${this.sorteados.length} n\xFAmeros.`);
        await this.falar(this.texto("finalizado"));
        return true;
      }
      /** "rav", "RAV", "Rav!" contam; "bem-vindo ao rav" não. */
      static ehBingo(texto) {
        return String(texto).toLowerCase().replace(/[^a-z]/g, "") === "rav";
      }
      /**
       * Número da cartela no COMEÇO do nick, com ou sem separador:
       * "1 laura" → 1, "12 zark" → 12, "15Jaqueline" → 15.
       * Só aceita 1 ou 2 dígitos colados: "123 Zark" fica ambíguo e não vale (null).
       */
      static numeroDoNick(nick) {
        const limpo = String(nick || "").split("##")[0].trim();
        const m = limpo.match(/^(\d+)/);
        if (!m || m[1].length > 2) return null;
        const n = Number(m[1]);
        return n >= 1 && n <= 30 ? n : null;
      }
      static nomeSemNumero(nick) {
        return String(nick || "").split("##")[0].replace(/^\s*\d{1,2}[\s._-]*/, "").replace(/\s+/g, " ").trim();
      }
      /** grid 5x5 (null = livre). Marcado = livre ou já sorteado. */
      static bateuLinha(grid, sorteados) {
        const marcado = (v) => v === null || sorteados.includes(v);
        for (let r = 0; r < 5; r++) if (grid[r].every(marcado)) return true;
        for (let col = 0; col < 5; col++) if (grid.every((row) => marcado(row[col]))) return true;
        if ([0, 1, 2, 3, 4].every((i) => marcado(grid[i][i]))) return true;
        if ([0, 1, 2, 3, 4].every((i) => marcado(grid[i][4 - i]))) return true;
        return false;
      }
      static bateuCheia(grid, sorteados) {
        const marcado = (v) => v === null || sorteados.includes(v);
        return grid.flat().every(marcado);
      }
    };
  }
});

// src/games/Qq.js
var Qq_exports = {};
__export(Qq_exports, {
  Qq: () => Qq,
  TEXTOS_QQ: () => TEXTOS_QQ
});
import { readFileSync as readFileSync4 } from "fs";
import { randomInt as randomInt3 } from "crypto";
var TEXTOS_QQ, IGNORAR_PADRAO, Qq;
var init_Qq = __esm({
  "src/games/Qq.js"() {
    init_Bingo();
    TEXTOS_QQ = {
      salvou: "Parab\xE9ns voc\xEA n\xE3o \xE9 um cabidu (un#)",
      cabidu: "Cabidu detectado!(bot1#)"
    };
    IGNORAR_PADRAO = "arcbot,evoxbot,fexbot";
    Qq = class _Qq {
      constructor(bot2) {
        this.bot = bot2;
        this.espera = Math.max(0, Number(process.env.QQ_ESPERA_MS ?? 1e4));
        this.ultimo = 0;
        this.recentes = [];
        this.descanso = Math.max(0, Number(process.env.QQ_DESCANSO ?? 3));
        this.baralho = [];
        this.frases = this.carregar();
        this.ignorar = new Set((process.env.QQ_IGNORAR || IGNORAR_PADRAO).split(",").map((x) => x.trim().toLowerCase()).filter(Boolean));
        this.passo = Math.max(100, Number(process.env.QQ_PASSO_MS ?? 1e3));
        this.alvo = null;
        this.timer = null;
      }
      carregar() {
        try {
          const v = JSON.parse(readFileSync4("./frases_qq.json", "utf-8"));
          const ok = (Array.isArray(v) ? v : []).map(String).filter((f) => f.includes("[NOME]"));
          if (ok.length) return ok;
        } catch (e) {
          if (e.code !== "ENOENT") this.bot.logger.error(`frases_qq.json com erro (${e.message}).`);
        }
        return ["[NOME], o escolhido da vez!"];
      }
      proximaFrase() {
        if (!this.baralho.length) {
          this.baralho = [...this.frases];
          for (let i = this.baralho.length - 1; i > 0; i--) {
            const j = randomInt3(i + 1);
            [this.baralho[i], this.baralho[j]] = [this.baralho[j], this.baralho[i]];
          }
        }
        return this.baralho.pop();
      }
      /** Nome para mostrar: registro, ou o nick sem status, efeitos e números do bingo. */
      static nome(user, id) {
        return user?.getRegname?.() || Bingo.nomeSemCartela(user?.getNick?.() || "") || String(id);
      }
      /** Rodada em andamento (contagem rolando). */
      get ativo() {
        return this.alvo !== null;
      }
      ehIgnorado(user, id) {
        const reg = String(user?.getRegname?.() || "").toLowerCase();
        const nick = Bingo.nomeSemCartela(user?.getNick?.() || "").toLowerCase();
        return Number(id) === Number(this.bot.state.loginInfo?.i) || this.ignorar.has(reg) || this.ignorar.has(nick);
      }
      async falar(t) {
        try {
          await this.bot.sendMessage(t);
        } catch (e) {
          this.bot.logger.error(`qq: falha ao enviar (${e.message})`);
        }
      }
      /** Contagem 3, 2, 1 (uma por mensagem); no fim, se não escreveu "rav", é cabidu. */
      contar(n) {
        this.timer = setTimeout(async () => {
          if (!this.ativo) return;
          if (n > 0) {
            await this.falar(String(n));
            return this.contar(n - 1);
          }
          this.alvo = null;
          await this.falar(TEXTOS_QQ.cabidu);
        }, this.passo);
      }
      /** O sorteado escreveu "rav" a tempo. */
      async rav(xatID) {
        if (!this.ativo || Number(xatID) !== this.alvo) return false;
        clearTimeout(this.timer);
        this.alvo = null;
        await this.falar(TEXTOS_QQ.salvou);
        return true;
      }
      /** Sorteia e anuncia. Retorna o texto, ou um motivo se não deu. */
      async jogar() {
        if (this.ativo) return { erro: "rodando" };
        const agora = Date.now();
        if (agora - this.ultimo < this.espera) return { erro: "espera", falta: Math.ceil((this.espera - (agora - this.ultimo)) / 1e3) };
        const online = [...this.bot.state.users || []].filter(([id2, u]) => !this.ehIgnorado(u, id2));
        if (!online.length) return { erro: "vazio" };
        let bloqueados = this.recentes.slice(-this.descanso);
        let candidatos = online.filter(([id2]) => !bloqueados.includes(Number(id2)));
        while (!candidatos.length && bloqueados.length) {
          bloqueados = bloqueados.slice(1);
          candidatos = online.filter(([id2]) => !bloqueados.includes(Number(id2)));
        }
        const [id, user] = candidatos[randomInt3(candidatos.length)];
        const texto = this.proximaFrase().replaceAll("[NOME]", _Qq.nome(user, id));
        this.ultimo = agora;
        this.recentes.push(Number(id));
        if (this.recentes.length > 10) this.recentes.shift();
        this.alvo = Number(id);
        await this.falar(texto);
        this.timer = setTimeout(async () => {
          if (!this.ativo) return;
          await this.falar("3");
          this.contar(2);
        }, Math.min(this.passo, 500));
        return { texto };
      }
    };
  }
});

// src/games/Pisao.js
var Pisao_exports = {};
__export(Pisao_exports, {
  Pisao: () => Pisao,
  TEXTOS_PISAO: () => TEXTOS_PISAO
});
import { randomInt as randomInt4 } from "crypto";
var TEXTOS_PISAO, Pisao;
var init_Pisao = __esm({
  "src/games/Pisao.js"() {
    init_Bingo();
    TEXTOS_PISAO = {
      aberto: "Pis\xE3o aberto! Digite *PG para entrar no jogo. Cada um come\xE7a com 3 vidas.",
      inscritos: "Inscritos no Pis\xE3o ({total}): {nomes}",
      ninguem: "Ningu\xE9m inscrito no Pis\xE3o ainda. Digite *PG para entrar!",
      poucos: "O Pis\xE3o precisa de pelo menos 2 jogadores. Digite *PG para entrar!",
      comecou: "O Pis\xE3o vai come\xE7ar! {total} jogadores com 3 vidas cada. Boa sorte!",
      rodada: "Rodada {n} ({vivos} vivos)",
      resumo: "Resumo da rodada {n}: {vivos}",
      eliminadosLista: "Eliminados: {nomes}",
      pausa: "Pausa! A pr\xF3xima rodada come\xE7a quando o dono mandar *PC.",
      pisao: "[NOME] Levou um pis\xE3o na cabe\xE7a. (dazed#)",
      eliminado: "[NOME] foi pra Baixa da \xC9gua! (banish#)",
      vencedor: "[NOME] Ganhou 2 pacotes de Cuscuz, e uma Cuscuzera! (maniac#cry2)",
      cancelado: "O Pis\xE3o foi cancelado."
    };
    Pisao = class {
      constructor(bot2) {
        this.bot = bot2;
        this.estado = "parado";
        this.jogadores = /* @__PURE__ */ new Map();
        this.timer = null;
        this.listaTimer = null;
        this.vidas = 3;
        this.porRodada = Math.max(1, Number(process.env.PISAO_POR_RODADA) || 3);
        this.intervaloLista = Math.max(1e3, Number(process.env.PISAO_LISTA_MS) || 1e4);
        this.passo = Math.max(100, Number(process.env.PISAO_PASSO_MS ?? 1e4));
        this.rodadaN = 0;
      }
      get ativo() {
        return this.estado !== "parado";
      }
      get c() {
        return this.bot.state.settings?.char || "*";
      }
      t(texto) {
        return texto.replaceAll("*PG", `${this.c}PG`).replaceAll("*PC", `${this.c}PC`);
      }
      async falar(texto) {
        try {
          await this.bot.sendMessage(texto);
        } catch (e) {
          this.bot.logger.error(`Pis\xE3o: falha ao enviar (${e.message})`);
        }
      }
      nomeDe(xatID) {
        const user = this.bot.state.getUser?.(Number(xatID));
        return user?.getRegname?.() || Bingo.nomeSemCartela(user?.getNick?.() || "") || String(xatID);
      }
      async falarLista(cabecalho, itens) {
        let atual = cabecalho;
        for (const item of itens) {
          const pedaco = (atual === cabecalho ? "" : ", ") + item;
          if ((atual + pedaco).length > 180 && atual !== cabecalho) {
            await this.falar(atual + ",");
            atual = item;
          } else atual += pedaco;
        }
        await this.falar(atual);
      }
      async mostrarInscritos() {
        if (this.estado !== "inscricao") return;
        const nomes = [...this.jogadores.values()].map((j) => j.nome);
        if (!nomes.length) return this.falar(this.t(TEXTOS_PISAO.ninguem));
        await this.falarLista(TEXTOS_PISAO.inscritos.replace("{total}", nomes.length).replace("{nomes}", ""), nomes);
      }
      /** *PR */
      async abrir() {
        if (this.ativo) return false;
        this.jogadores = /* @__PURE__ */ new Map();
        this.rodadaN = 0;
        this.estado = "inscricao";
        this.bot.logger.info("Pis\xE3o: inscri\xE7\xF5es abertas.");
        await this.falar(this.t(TEXTOS_PISAO.aberto));
        clearInterval(this.listaTimer);
        this.listaTimer = setInterval(() => this.mostrarInscritos(), this.intervaloLista);
        return true;
      }
      /** *PG */
      inscrever(xatID) {
        const id = Number(xatID);
        if (this.estado !== "inscricao") return this.estado === "jogando" ? "jogando" : "fechado";
        if (id === Number(this.bot.state.loginInfo?.i)) return "fechado";
        if (this.jogadores.has(id)) return "ja";
        this.jogadores.set(id, { nome: this.nomeDe(id), vidas: this.vidas });
        return "ok";
      }
      vivos() {
        return [...this.jogadores.entries()].filter(([, j]) => j.vidas > 0);
      }
      /** *PS */
      async comecar() {
        if (this.estado !== "inscricao") return this.estado === "jogando" ? "jogando" : "fechado";
        if (this.jogadores.size < 2) {
          await this.falar(this.t(TEXTOS_PISAO.poucos));
          return "poucos";
        }
        clearInterval(this.listaTimer);
        this.listaTimer = null;
        this.estado = "jogando";
        this.bot.logger.info(`Pis\xE3o come\xE7ou com ${this.jogadores.size}: ${[...this.jogadores.values()].map((j) => j.nome).join(", ")}`);
        await this.falar(TEXTOS_PISAO.comecou.replace("{total}", this.jogadores.size));
        this.agendar(() => this.rodada(), 3e3);
        return true;
      }
      agendar(fn, ms) {
        clearTimeout(this.timer);
        this.timer = setTimeout(fn, ms);
      }
      /**
       * Uma rodada: sorteia até 3 vivos (sempre sobra pelo menos 1 sem pisão,
       * então nunca são todos eliminados de uma vez) e pisa um por um, a cada 10s.
       */
      async rodada() {
        if (this.estado !== "jogando") return;
        if (!this.bot.state.inChat) return this.agendar(() => this.rodada(), 2e3);
        const vivos = this.vivos();
        if (vivos.length <= 1) return this.terminar();
        this.rodadaN++;
        await this.falar(TEXTOS_PISAO.rodada.replace("{n}", this.rodadaN).replace("{vivos}", vivos.length));
        const bolsa = [...vivos];
        const alvos = [];
        const qtd = Math.min(this.porRodada, vivos.length - 1);
        for (let i = 0; i < qtd; i++) alvos.push(bolsa.splice(randomInt4(bolsa.length), 1)[0]);
        const pisar = async (i) => {
          if (this.estado !== "jogando") return;
          if (i >= alvos.length) {
            if (this.vivos().length <= 1) return this.terminar();
            return this.resumo();
          }
          const [, j] = alvos[i];
          j.vidas--;
          await this.falar((j.vidas > 0 ? TEXTOS_PISAO.pisao : TEXTOS_PISAO.eliminado).replaceAll("[NOME]", j.nome));
          this.agendar(() => pisar(i + 1), this.passo);
        };
        await pisar(0);
      }
      /** Fim da rodada: vidas de quem sobrou, eliminados, e pausa até o *PC. */
      async resumo() {
        if (this.estado !== "jogando") return;
        const vivos = this.vivos().map(([, j]) => `${j.nome} (${j.vidas} ${j.vidas === 1 ? "vida" : "vidas"})`);
        const mortos = [...this.jogadores.values()].filter((j) => j.vidas <= 0).map((j) => j.nome);
        this.estado = "pausado";
        await this.falarLista(TEXTOS_PISAO.resumo.replace("{n}", this.rodadaN).replace("{vivos}", ""), vivos);
        if (mortos.length) await this.falarLista(TEXTOS_PISAO.eliminadosLista.replace("{nomes}", ""), mortos);
        await this.falar(this.t(TEXTOS_PISAO.pausa));
      }
      /** *PC: próxima rodada. */
      async continuar() {
        if (this.estado !== "pausado") return false;
        this.estado = "jogando";
        await this.rodada();
        return true;
      }
      async terminar() {
        if (this.estado !== "jogando" && this.estado !== "pausado") return;
        const [vencedor] = this.vivos();
        this.estado = "parado";
        clearTimeout(this.timer);
        this.bot.logger.info(`Pis\xE3o terminou: vencedor ${vencedor?.[1].nome} em ${this.rodadaN} rodadas.`);
        if (vencedor) await this.falar(TEXTOS_PISAO.vencedor.replaceAll("[NOME]", vencedor[1].nome));
      }
      /** *PF */
      async cancelar() {
        if (!this.ativo) return false;
        clearTimeout(this.timer);
        clearInterval(this.listaTimer);
        this.listaTimer = null;
        this.estado = "parado";
        await this.falar(TEXTOS_PISAO.cancelado);
        return true;
      }
    };
  }
});

// src/index.js
init_config();
import { config } from "dotenv";
import http from "http";
config();
ensureDirs();
var { sequelize: sequelize2 } = await Promise.resolve().then(() => (init_Database(), Database_exports));
var { Bot: Bot2 } = await Promise.resolve().then(() => (init_Bot(), Bot_exports));
var { RankingWatcher: RankingWatcher2 } = await Promise.resolve().then(() => (init_RankingWatcher(), RankingWatcher_exports));
var { Bingo: Bingo2 } = await Promise.resolve().then(() => (init_Bingo(), Bingo_exports));
var { CartelaBingo: CartelaBingo2 } = await Promise.resolve().then(() => (init_CartelaBingo(), CartelaBingo_exports));
var { Qq: Qq2 } = await Promise.resolve().then(() => (init_Qq(), Qq_exports));
var { Pisao: Pisao2 } = await Promise.resolve().then(() => (init_Pisao(), Pisao_exports));
for (const v of ["BOT_USER", "BOT_APIKEY"]) {
  if (!process.env[v]) console.error(`Falta a vari\xE1vel ${v}. Configure-a no painel da hospedagem (ou no .env).`);
}
if (!process.env.BOT_CHAT && !process.env.BOT_CHAT_ID) console.error("Falta BOT_CHAT (nome do chat) ou BOT_CHAT_ID.");
await sequelize2.authenticate();
await sequelize2.sync();
var bot = new Bot2();
bot.bingo = new Bingo2(bot);
bot.cartela = new CartelaBingo2(bot);
bot.qq = new Qq2(bot);
bot.pisao = new Pisao2(bot);
bot.ranking = new RankingWatcher2(bot);
bot.ranking.iniciar().catch((e) => bot.logger.error(`Ranking: ${e.message}`));
if (process.env.PORT) {
  http.createServer((req, res) => {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ noChat: Boolean(bot.state.inChat), fila: bot.ranking.fila.length }));
  }).listen(Number(process.env.PORT), () => bot.logger.info(`Status em http://0.0.0.0:${process.env.PORT}/`));
}
var sair = () => {
  try {
    bot.state.ws?.close();
  } catch {
  }
  process.exit(0);
};
process.on("SIGTERM", sair);
process.on("SIGINT", sair);
process.on("unhandledRejection", (e) => bot.logger.error(`Erro n\xE3o tratado: ${e?.message || e}`));
