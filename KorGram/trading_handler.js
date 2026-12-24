// Trading System API Handler - COMPLETE WITH DAILY PROFIT TRACKING
const fs = require('fs');
const path = require('path');
const dbManager = require('./database');

const TRADING_CONFIG_PATH = path.join(__dirname, 'control', 'trading.json');

// ==================== CONFIG MANAGEMENT ====================

function loadTradingConfig() {
    try {
        if (!fs.existsSync(TRADING_CONFIG_PATH)) {
            console.error('[TradingHandler] Config not found');
            return { tradingApp: false, assets: [] };
        }

        const data = fs.readFileSync(TRADING_CONFIG_PATH, 'utf8');
        return JSON.parse(data);
    } catch (error) {
        console.error('[TradingHandler] Error loading config:', error);
        return { tradingApp: false, assets: [] };
    }
}

// ==================== WALLET OPERATIONS ====================

function getTradingWallet(telegramId) {
    try {
        const wallet = dbManager.getTradingWallet(telegramId);
        
        // 🔥 Add daily profits to response (safely)
        let dailyProfits = [];
        try {
            if (dbManager.getUserDailyProfits) {
                dailyProfits = dbManager.getUserDailyProfits(telegramId) || [];
            }
        } catch (dailyError) {
            console.log('[TradingHandler] Daily profits not available yet');
        }
        
        return {
            ...wallet,
            dailyProfits: dailyProfits
        };
    } catch (error) {
        console.error('[TradingHandler] Error getting wallet:', error);
        return { balance: 0, dailyProfits: [] };
    }
}

function depositToTradingWallet(telegramId, amount) {
    try {
        const depositAmount = parseInt(amount);
        if (!Number.isSafeInteger(depositAmount) || depositAmount <= 0) {
            return { success: false, message: 'Invalid amount. Please enter a valid number.' };
        }
        const { getWalletData } = require('./phone_api');
        const onlineWallet = getWalletData(telegramId);
        const fee = Math.ceil(depositAmount / 100);
        const totalRequired = depositAmount + fee;
        if (!onlineWallet.wallet_active) return { success: false, message: 'Online wallet not activated. Please activate from bank first.' };
        if (onlineWallet.wallet_balance < totalRequired) {
            return { success: false, message: `Not enough balance. Need ${totalRequired} (${depositAmount} + ${fee} fee)` };
        }

        // Обе операции и запись истории в одной транзакции: списание не потеряется
        return dbManager.db.transaction(() => {
            const withdrawResult = dbManager.withdrawFromWallet(telegramId, totalRequired);
            if (!withdrawResult.success) return { success: false, message: 'Failed to deduct from online wallet' };
            const result = dbManager.depositToTradingWallet(telegramId, depositAmount);
            if (!result.success) throw new Error('Deposit failed');
            dbManager.createTradingTransaction(telegramId, 'deposit', depositAmount, fee, 'Deposit to Trading Wallet');
            return {
                success: true,
                message: `Deposited ${depositAmount} to trading wallet (Fee: ${fee})`,
                newBalance: result.newBalance,
                fee
            };
        });
    } catch (error) {
        console.error('[TradingHandler] Error depositing:', error.message);
        return { success: false, message: 'Deposit failed' };
    }
}

function withdrawFromTradingWallet(telegramId, amount) {
    try {
        const withdrawAmount = parseInt(amount);
        if (!Number.isSafeInteger(withdrawAmount) || withdrawAmount <= 0) {
            return { success: false, message: 'Invalid amount. Please enter a valid number.' };
        }
        const { getWalletData } = require('./phone_api');
        const onlineWallet = getWalletData(telegramId);
        const fee = Math.ceil(withdrawAmount / 100);
        const amountAfterFee = withdrawAmount - fee;
        if (!onlineWallet.wallet_active) return { success: false, message: 'Online wallet not activated.' };
        if (amountAfterFee <= 0) return { success: false, message: 'Amount too small after fee' };

        return dbManager.db.transaction(() => {
            const result = dbManager.withdrawFromTradingWallet(telegramId, withdrawAmount);
            if (!result.success) return result;
            const deposit = dbManager.depositToWallet(telegramId, amountAfterFee);
            if (!deposit.success) throw new Error('Failed to credit online wallet');
            dbManager.createTradingTransaction(telegramId, 'withdraw', withdrawAmount, fee, 'Withdraw from Trading Wallet');
            return {
                success: true,
                message: `Withdrawn ${amountAfterFee} to online wallet (Fee: ${fee})`,
                newBalance: result.newBalance,
                amountReceived: amountAfterFee,
                fee
            };
        });
    } catch (error) {
        console.error('[TradingHandler] Error withdrawing:', error.message);
        return { success: false, message: 'Withdrawal failed' };
    }
}

// ==================== TRADING OPERATIONS ====================

function buyAsset(telegramId, assetId, investedAmount) {
    try {
        const amount = parseInt(investedAmount);
        if (!Number.isSafeInteger(amount) || amount <= 0) return { success: false, message: 'Invalid amount' };
        const config = loadTradingConfig();
        if (!config.tradingApp) return { success: false, message: 'Trading disabled' };
        const asset = (config.assets || []).find(a => a.id === assetId);
        if (!asset) return { success: false, message: 'Asset not found' };

        return dbManager.db.transaction(() => {
            const deductResult = dbManager.withdrawFromTradingWallet(telegramId, amount);
            if (!deductResult.success) return { success: false, message: 'Insufficient balance. Please deposit first.' };
            const expireDate = new Date();
            expireDate.setHours(expireDate.getHours() + 24);
            const result = dbManager.createTradingPosition(
                telegramId, assetId, asset.name, amount, parseFloat(asset.currentPosition), expireDate
            );
            if (!result.success) throw new Error('Failed to create position');
            return { success: true, message: `Bought ${asset.name} for ${amount} coins`, position: result.position };
        });
    } catch (error) {
        console.error('[TradingHandler] Error buying asset:', error.message);
        return { success: false, message: 'Failed to buy asset' };
    }
}

function sellPosition(telegramId, positionId) {
    try {
        const uid = parseInt(telegramId), posId = parseInt(positionId);
        if (!Number.isSafeInteger(uid) || !Number.isSafeInteger(posId)) return { success: false, message: 'Invalid data' };
        return dbManager.db.transaction(() => {
            const position = dbManager.getTradingPosition(posId);
            if (!position) return { success: false, message: 'Position not found' };
            if (position.telegram_id != uid) return { success: false, message: 'This position does not belong to you' };
            if (position.status !== 'active') return { success: false, message: 'Position already closed' };
            const config = loadTradingConfig();
            const asset = (config.assets || []).find(a => a.id === position.asset_id);
            if (!asset) return { success: false, message: 'Asset not found' };

            const exitPrice = parseFloat(asset.currentPosition);
            const entryPrice = parseFloat(position.entry_price);
            const investedAmount = parseInt(position.invested_amount);
            if (!(entryPrice > 0) || !(exitPrice > 0)) return { success: false, message: 'Invalid price' };
            const priceChangePercent = ((exitPrice - entryPrice) / entryPrice) * 100;
            const profitLoss = Math.floor((investedAmount * priceChangePercent) / 100);
            const currentValue = investedAmount + profitLoss;

            const closeResult = dbManager.closeTradingPosition(posId, exitPrice, profitLoss);
            if (!closeResult.success) return closeResult;
            dbManager.createTradingTransaction(uid, profitLoss >= 0 ? 'profit' : 'loss', Math.abs(profitLoss), 0,
                `Sold ${position.asset_name} | Entry: ${entryPrice} | Exit: ${exitPrice}`);

            let message;
            if (profitLoss > 0) message = `✅ Sold with profit of +${profitLoss} coins! (${priceChangePercent.toFixed(2)}%)`;
            else if (profitLoss < 0) message = `✅ Sold with loss of ${profitLoss} coins. (${priceChangePercent.toFixed(2)}%)`;
            else message = '✅ Sold at break-even.';

            return {
                success: true, message, profitLoss, currentValue,
                newBalance: closeResult.newBalance,
                dailyProfits: getDailyProfits(uid)
            };
        });
    } catch (error) {
        console.error('[TradingHandler] Error selling position:', error.message);
        return { success: false, message: 'Failed to sell position' };
    }
}

function getUserPositions(telegramId) {
    try {
        return dbManager.getUserTradingPositions(telegramId);
    } catch (error) {
        console.error('[TradingHandler] Error getting positions:', error);
        return [];
    }
}

function getTradingTransactions(telegramId) {
    try {
        return dbManager.getTradingTransactions(telegramId);
    } catch (error) {
        console.error('[TradingHandler] Error getting transactions:', error);
        return [];
    }
}

// 🔥 NEW: Get daily profits
function getDailyProfits(telegramId) {
    try {
        // Check if method exists
        if (dbManager.getUserDailyProfits) {
            return dbManager.getUserDailyProfits(telegramId) || [];
        }
        return [];
    } catch (error) {
        console.error('[TradingHandler] Error getting daily profits:', error);
        return [];
    }
}

// ==================== EXPORTS ====================

module.exports = {
    loadTradingConfig,
    getTradingWallet,
    depositToTradingWallet,
    withdrawFromTradingWallet,
    buyAsset,
    sellPosition,
    getUserPositions,
    getTradingTransactions,
    getDailyProfits  // 🔥 NEW export
};