const TelegramBot = require("node-telegram-bot-api");
const crypto = require("crypto");
const config = require("./botconfig.json");
const { saveUser, getUserByTelegramId } = require("./apis");

class TelegramBotHandler {
  constructor() {
    this.bot = new TelegramBot(process.env.BOT_TOKEN, {
      polling: true,
      baseApiUrl: "http://48.102.32.24:8081"
    });
    require("./kg_session").secretKey();
    if (!/^https:\/\//.test(process.env.FRONTEND_URL || "")) throw new Error("Задайте FRONTEND_URL=https://...");
    require("./kg_gifts")(this.bot, require("./database").db);
    require("./korgram_admin")(this.bot, require("./database").db);
    this.initializeCommands();
  }

  createToken(userId) {
    return require("./kg_session").sign(require("./database").db, userId);
  }

  generateUniqueCode() {
    return crypto.randomBytes(8).toString('hex').toUpperCase();
  }

  initializeCommands() {
    // Handle /start command with optional referral
    this.bot.onText(/\/start(.*)/, async (msg, match) => {
      const chatId = msg.chat.id;
      const params = match[1] ? match[1].trim() : '';
      
      let referralCode = null;
      
      // Parse start parameters for referral
      if (params) {
        const urlParams = new URLSearchParams(params.replace(/^[\s=]/, ''));
        referralCode = urlParams.get('referral');
      }

      await this.handleStart(chatId, referralCode);
    });

    // Handle /play command
    this.bot.onText(/\/play/, async (msg) => {
      const chatId = msg.chat.id;
      await this.handlePlay(chatId);
    });
  }

  // handleStart method ko replace karo
async handleStart(chatId, referralCode = null) {
    try {
        let user = await getUserByTelegramId(chatId);
        
        if (!user) {
            // Create new user with userid
            const uniqueCode = String(chatId);
            user = await saveUser({
                telegramId: chatId,
                uniqueCode: uniqueCode,
                referredBy: referralCode || null,
                newUser: true,
                name: null,
                createdAt: new Date().toISOString()
            });
            // A concurrent /start may have created the row between SELECT and INSERT.
            if (!user) user = await getUserByTelegramId(chatId);
            if (!user) throw new Error('User could not be loaded or created');
        }

        const token = this.createToken(chatId);
        
        // Check if user needs to register (no name or new_user = 1)
        const needsRegistration = !user.name || user.new_user === 1;
        
        const targetUrl = needsRegistration
            ? `/new?uid=${chatId}&token=${token}${referralCode ? `&ref=${referralCode}` : ''}`
            : `/game?uid=${chatId}&token=${token}`;

        const gameUrl = `${process.env.FRONTEND_URL}${targetUrl}`;

        const keyboard = {
            reply_markup: {
                inline_keyboard: [[{
                    text: 'Открыть приложение',
                    url: gameUrl }], [{ text: 'Подарки', url: gameUrl.replace(/\/(game|new)\?/, '/gifts?')
          }], [{ text: 'Турниры', url: gameUrl.replace(/\/(game|new)\?/, '/tournaments?')
                }]]
            }
        };

        await this.bot.sendMessage(chatId, config.messages.welcome, keyboard);

    } catch (error) {
        console.error('Error handling start command:', error);
        await this.bot.sendMessage(chatId, "❌ An error occurred. Please try again.");
    }
}

  async handlePlay(chatId) {
    try {
      // Check if user exists, if not create one
      let user = await getUserByTelegramId(chatId);
      
      if (!user) {
        const uniqueCode = this.generateUniqueCode();
        user = await saveUser({
          telegramId: chatId,
          uniqueCode: uniqueCode,
          referredBy: null,
          newUser: true,
          name: null,
          createdAt: new Date().toISOString()
        });
        if (!user) user = await getUserByTelegramId(chatId);
        if (!user) throw new Error('User could not be loaded or created');
      }

      const token = this.createToken(chatId);
      const gameUrl = `${process.env.FRONTEND_URL}/game?uid=${chatId}&token=${token}`;

      const keyboard = {
        reply_markup: {
          inline_keyboard: [[{
            text: 'Открыть приложение',
            url: gameUrl }], [{ text: 'Подарки', url: gameUrl.replace(/\/(game|new)\?/, '/gifts?')
          }], [{ text: 'Турниры', url: gameUrl.replace(/\/(game|new)\?/, '/tournaments?')
          }]]
        }
      };

      await this.bot.sendMessage(chatId, config.messages.play_prompt, keyboard);

    } catch (error) {
      console.error('Error handling play command:', error);
      await this.bot.sendMessage(chatId, "âŒ An error occurred. Please try again.");
    }
  }

  checkToken(uid, token) {
    return require("./kg_session").verify(require("./database").db, uid, token);
  }
}

module.exports = TelegramBotHandler;