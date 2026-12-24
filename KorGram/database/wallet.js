// Wallet Management Database Operations — атомарные условиями в SQL
class WalletDB {
    constructor(db) {
        this.db = db;
        this.preparedStatements = {};
        this.prepareStatements();
    }

    prepareStatements() {
        this.preparedStatements = {
            getWallet: this.db.prepare(`
                SELECT wallet_active, wallet_balance, wallet_level, wallet_max_capacity
                FROM user_wallet
                WHERE telegram_id = ?
            `),
            createWallet: this.db.prepare(`
                INSERT INTO user_wallet (telegram_id, wallet_active, wallet_balance, wallet_level, wallet_max_capacity)
                VALUES (?, 0, 0, 1, 10000)
                ON CONFLICT (telegram_id) DO NOTHING
            `),
            activateWallet: this.db.prepare(`
                UPDATE user_wallet 
                SET wallet_active = 1, last_updated = CURRENT_TIMESTAMP
                WHERE telegram_id = ? AND wallet_active = 0
            `),
            updateBalance: this.db.prepare(`
                UPDATE user_wallet 
                SET wallet_balance = ?, last_updated = CURRENT_TIMESTAMP
                WHERE telegram_id = ? AND wallet_balance + ? <= wallet_max_capacity AND wallet_balance + ? >= 0
            `),
            depositToWallet: this.db.prepare(`
                UPDATE user_wallet 
                SET wallet_balance = wallet_balance + ?, last_updated = CURRENT_TIMESTAMP
                WHERE telegram_id = ? AND wallet_active = 1 AND wallet_balance + ? <= wallet_max_capacity
            `),
            withdrawFromWallet: this.db.prepare(`
                UPDATE user_wallet 
                SET wallet_balance = wallet_balance - ?, last_updated = CURRENT_TIMESTAMP
                WHERE telegram_id = ? AND wallet_active = 1 AND wallet_balance >= ?
            `),
            upgradeWallet: this.db.prepare(`
                UPDATE user_wallet 
                SET wallet_level = ?, wallet_max_capacity = ?, wallet_balance = wallet_balance - ?, last_updated = CURRENT_TIMESTAMP
                WHERE telegram_id = ? AND wallet_active = 1 AND wallet_balance >= ? AND wallet_level < 5
            `)
        };
    }

    getWallet(telegramId) {
        const wallet = this.preparedStatements.getWallet.get(telegramId);
        if (!wallet) {
            this.preparedStatements.createWallet.run(telegramId);
            return {
                wallet_active: 0,
                wallet_balance: 0,
                wallet_level: 1,
                wallet_max_capacity: 10000
            };
        }
        return wallet;
    }

    createWallet(telegramId) {
        this.preparedStatements.createWallet.run(telegramId);
        return this.getWallet(telegramId);
    }

    activateWallet(telegramId) {
        this.preparedStatements.activateWallet.run(telegramId);
        return this.getWallet(telegramId);
    }

    updateBalance(telegramId, newBalance) {
        const cur = this.getWallet(telegramId);
        const delta = newBalance - cur.wallet_balance;
        this.preparedStatements.updateBalance.run(newBalance, telegramId, delta, delta);
        return this.getWallet(telegramId);
    }

    deposit(telegramId, amount) {
        if (!Number.isSafeInteger(amount) || amount <= 0) return { success: false, message: 'Некорректная сумма' };
        const changes = this.preparedStatements.depositToWallet.run(amount, telegramId, amount).changes;
        if (!changes) {
            const w = this.getWallet(telegramId);
            return { success: false, message: w.wallet_active === 0 ? 'Wallet not active' : `Exceeds capacity limit of ${w.wallet_max_capacity}` };
        }
        return { success: true, newBalance: this.getWallet(telegramId).wallet_balance };
    }

    withdraw(telegramId, amount) {
        if (!Number.isSafeInteger(amount) || amount <= 0) return { success: false, message: 'Некорректная сумма' };
        const changes = this.preparedStatements.withdrawFromWallet.run(amount, telegramId, amount).changes;
        if (!changes) {
            const w = this.getWallet(telegramId);
            return { success: false, message: w.wallet_active === 0 ? 'Wallet not active' : 'Insufficient wallet balance' };
        }
        return { success: true, newBalance: this.getWallet(telegramId).wallet_balance };
    }

    upgrade(telegramId, newLevel, newCapacity, cost) {
        if (!Number.isSafeInteger(cost) || cost < 0) return { success: false, message: 'Некорректная сумма' };
        const changes = this.preparedStatements.upgradeWallet.run(newLevel, newCapacity, cost, telegramId, cost).changes;
        if (!changes) {
            const w = this.getWallet(telegramId);
            return { success: false, message: w.wallet_level >= 5 ? 'Already at max level' : 'Insufficient balance' };
        }
        return {
            success: true,
            newLevel,
            newCapacity,
            newBalance: this.getWallet(telegramId).wallet_balance
        };
    }

    isWalletActive(telegramId) {
        return this.getWallet(telegramId).wallet_active === 1;
    }

    getWalletBalance(telegramId) {
        return this.getWallet(telegramId).wallet_balance;
    }
}

module.exports = WalletDB;
