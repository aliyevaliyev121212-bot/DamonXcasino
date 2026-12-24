const test = require('node:test'), assert = require('node:assert');
for (const name of ['roulette', 'bankervs', 'blackvsred', 'tigervsdragon'])
  test(`${name}: плохая ставка не меняет баланс`, () => {
    const Game = require(`../casino_modules/${name}`);
    const game = Object.create(Game.prototype);
    let writes = 0;
    game.coinsAPI = { getUserCoins: () => ({ coins: 100 }), updateUserCoins: () => writes++ };
    game.bets = new Map();
    game.currentRound = { phase: 'betting', bettingEndTime: Date.now() + 1e5 };
    for (const bad of [-1000, 0, 1.5, '50', null, 1e12])
      assert.equal(game.placeBet('1', 'banker', 'red', bad)?.success, false);
    for (const bad of [-1000, '50']) assert.equal(game.placeBet('1', 'banker', bad).success, false);
    assert.equal(writes, 0);
  });
