// Coins Management Database Operations — атомарные PostgreSQL-операции
class CoinsDB {
    constructor(db) {
        this.db = db;
        this.preparedStatements = {};
        this.prepareStatements();
    }

    prepareStatements() {
        this.preparedStatements = {
            getCoins: this.db.prepare('SELECT coins, total_words FROM user_coins WHERE telegram_id = ?'),
            insertCoins: this.db.prepare(`
                INSERT INTO user_coins (telegram_id, coins, total_words) VALUES (?, ?, ?)
                ON CONFLICT (telegram_id) DO NOTHING
            `),
            updateCoins: this.db.prepare(`
                UPDATE user_coins 
                SET coins = ?, total_words = ?, last_updated = CURRENT_TIMESTAMP
                WHERE telegram_id = ?
            `),
            incrementCoins: this.db.prepare(`
                UPDATE user_coins 
                SET coins = coins + ?, total_words = total_words + ?, last_updated = CURRENT_TIMESTAMP
                WHERE telegram_id = ?
            `),
            spendCoins: this.db.prepare(`
                UPDATE user_coins
                SET coins = coins - ?, last_updated = CURRENT_TIMESTAMP
                WHERE telegram_id = ? AND coins >= ?
            `)
        };
    }

    getCoins(telegramId) {
        const result = this.preparedStatements.getCoins.get(telegramId);
        if (!result) {
            this.preparedStatements.insertCoins.run(telegramId, 0, 0);
            return { coins: 0, total_words: 0 };
        }
        return result;
    }

    setCoins(telegramId, coins, totalWords) {
        if (!Number.isSafeInteger(coins) || coins < 0) throw new Error('Некорректный баланс');
        this.preparedStatements.insertCoins.run(telegramId, coins, totalWords || 0);
        this.preparedStatements.updateCoins.run(coins, totalWords || 0, telegramId);
        return this.getCoins(telegramId);
    }

    addCoins(telegramId, amount, words = 0) {
        if (!Number.isSafeInteger(amount) || amount < 0) throw new Error('Некорректная сумма');
        this.preparedStatements.insertCoins.run(telegramId, 0, 0);
        this.preparedStatements.incrementCoins.run(amount, words, telegramId);
        return this.getCoins(telegramId);
    }

    // Атомарное списание: возвращает false при недостатке монет, без изменения баланса
    spendCoins(telegramId, amount) {
        if (!Number.isSafeInteger(amount) || amount < 0) return false;
        if (amount === 0) return true;
        this.preparedStatements.insertCoins.run(telegramId, 0, 0);
        return this.preparedStatements.spendCoins.run(amount, telegramId, amount).changes > 0;
    }

    getLeaderboard(limit = 100) {
        return this.db.prepare(`
            SELECT u.telegram_id, u.name, u.unique_code, uc.coins, uc.total_words
            FROM users u
            JOIN user_coins uc ON u.telegram_id = uc.telegram_id
            ORDER BY uc.coins DESC
            LIMIT ?
        `).all(limit);
    }
}

module.exports = CoinsDB;
