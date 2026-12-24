// newdomain.js
// Routes:
//   GET  /ajxdtx/button  — HTML page with switch button
//   POST /ajxdtx/switch  — stops current tunnel, starts new one, updates botconfig.json

const ngrokconfig = require('./ngrokconfig.json');

const PAGE_HTML = `<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Управление доменом</title>
<style>
body{font:16px system-ui;background:#10131b;color:#e8edf7;display:grid;min-height:100vh;place-items:center;margin:0;padding:24px}
main{max-width:520px;padding:24px;border:1px solid #30384a;border-radius:16px;background:#191f2c}
h1{font-size:1.25rem;margin-top:0}p{line-height:1.55;color:#b9c3d6}
</style>
</head>
<body><main>
<h1>Управление доменом</h1>
<p>Публичное переключение туннеля отключено. Операция доступна только владельцу через запрос с действующей сессией.</p>
</main></body>
</html>`;

async function handleNewDomainRoutes(req, res, parsed, ngrokManager, botHandler) {
    const pathname = parsed.pathname;

    // Only active if switchdomain: true in ngrokconfig.json
    if (!ngrokconfig.switchdomain) return false;

    // GET /ajxdtx/button — serve the HTML page
    if (pathname === '/ajxdtx/button' && req.method === 'GET') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(PAGE_HTML);
        return true;
    }

    // POST /ajxdtx/switch — owner session required; never expose tunnel control publicly.
    if (pathname === '/ajxdtx/switch' && req.method === 'POST') {
        const uid = String(req.headers['x-kg-user-id'] || '');
        const authorization = String(req.headers.authorization || '');
        const bearer = authorization.toLowerCase().startsWith('bearer ') ? authorization.slice(7).trim() : '';
        const ownerId = process.env.OWNER_ID;
        let authorized = false;
        try {
            authorized = !!ownerId && uid === String(ownerId) && !!bearer &&
                typeof botHandler?.checkToken === 'function' && !!botHandler.checkToken(uid, bearer);
        } catch {
            authorized = false;
        }
        if (!authorized) {
            res.writeHead(403, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
            res.end(JSON.stringify({ success: false, error: 'Требуется сессия владельца' }));
            return true;
        }
        try {
            console.log('[NewDomain] Stopping current tunnel...');

            // Stop current tunnel + monitoring (uses ngrokManager.stop())
            await ngrokManager.stop();

            console.log('[NewDomain] Starting new tunnel...');

            // Re-initialize with same port (ngrokManager.port is saved from first initialize call)
            const success = await ngrokManager.initialize(ngrokManager.port);

            if (!success) {
                res.writeHead(500, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ success: false, error: 'Failed to start new ngrok tunnel' }));
                return true;
            }

            // ngrokManager.tunnel holds the new public URL (set inside startTunnel)
            const newDomain = ngrokManager.tunnel;
            console.log('[NewDomain] New domain:', newDomain);

            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ success: true, newDomain }));
            return true;

        } catch (err) {
            console.error('[NewDomain] Switch error:', err);
            res.writeHead(500, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ success: false, error: err.message }));
            return true;
        }
    }

    return false;
}

module.exports = handleNewDomainRoutes;
