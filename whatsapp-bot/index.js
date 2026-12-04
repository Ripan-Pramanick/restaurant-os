const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const QRCode = require('qrcode');
const { Client, LocalAuth, MessageMedia } = require('whatsapp-web.js');

const app = express();
app.use(cors());
app.use(express.json({ limit: '15mb' }));

const PORT = process.env.PORT || 8000;
const AUTH_DIR =
    process.platform === 'linux'
        ? '/tmp/.wwebjs_auth'
        : path.join(__dirname, '.wwebjs_auth');

let botStatus = 'initializing';
let qrDataUrl = null;
let connectedPhone = null;
let lastError = null;
let readyFallbackTimer = null;

function resolveChromiumPath() {
    if (process.env.PUPPETEER_EXECUTABLE_PATH && fs.existsSync(process.env.PUPPETEER_EXECUTABLE_PATH)) {
        return process.env.PUPPETEER_EXECUTABLE_PATH;
    }
    const candidates = [
        '/usr/bin/chromium',
        '/usr/bin/chromium-browser',
        '/usr/bin/google-chrome',
        'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
        'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    ];
    return candidates.find((p) => fs.existsSync(p));
}

function createWhatsAppClient() {
    const executablePath = resolveChromiumPath();
    const client = new Client({
        authStrategy: new LocalAuth({ dataPath: AUTH_DIR }),
        puppeteer: {
            headless: true,
            ...(executablePath ? { executablePath } : {}),
            args: [
                '--no-sandbox',
                '--disable-setuid-sandbox',
                '--disable-dev-shm-usage',
                '--disable-accelerated-2d-canvas',
                '--no-first-run',
                '--no-zygote',
                '--disable-gpu',
                '--disable-extensions',
                '--disable-software-rasterizer',
                '--disable-background-networking',
                '--disable-default-apps',
                '--disable-sync',
                '--mute-audio',
                '--renderer-process-limit=1',
                '--js-flags=--max-old-space-size=220',
            ],
        },
    });

    client.on('qr', async (qr) => {
        if (readyFallbackTimer) {
            clearTimeout(readyFallbackTimer);
            readyFallbackTimer = null;
        }
        botStatus = 'qr';
        lastError = null;
        try {
            qrDataUrl = await QRCode.toDataURL(qr, { width: 280, margin: 1 });
        } catch (err) {
            lastError = String(err?.message || err);
        }
        console.log('[WhatsApp Bot] Fresh QR generated');
    });

    client.on('authenticated', () => {
        botStatus = 'authenticating';
        qrDataUrl = null;
        lastError = null;
        console.log('[WhatsApp Bot] QR scanned & authenticated, syncing session...');

        if (readyFallbackTimer) clearTimeout(readyFallbackTimer);
        readyFallbackTimer = setTimeout(() => {
            if (botStatus === 'authenticating') {
                botStatus = 'connected';
                connectedPhone = client.info?.wid?.user || connectedPhone;
                console.log('[WhatsApp Bot] Promoted authenticated session to connected');
            }
        }, 12000);
    });

    client.on('ready', () => {
        if (readyFallbackTimer) {
            clearTimeout(readyFallbackTimer);
            readyFallbackTimer = null;
        }
        botStatus = 'connected';
        qrDataUrl = null;
        lastError = null;
        connectedPhone = client.info?.wid?.user || null;
        console.log('[WhatsApp Bot] Ready & Connected:', connectedPhone || 'active');
    });

    client.on('auth_failure', (msg) => {
        botStatus = 'disconnected';
        qrDataUrl = null;
        lastError = msg || 'Authentication failed';
        console.error('[WhatsApp Bot] Auth failure:', lastError);
    });

    client.on('disconnected', (reason) => {
        if (readyFallbackTimer) {
            clearTimeout(readyFallbackTimer);
            readyFallbackTimer = null;
        }
        botStatus = 'disconnected';
        qrDataUrl = null;
        connectedPhone = null;
        lastError = String(reason || 'Disconnected');
        console.warn('[WhatsApp Bot] Disconnected:', lastError);
        setTimeout(() => {
            botStatus = 'initializing';
            client.initialize().catch((e) => {
                lastError = String(e?.message || e);
            });
        }, 3000);
    });

    return client;
}

let waClient = createWhatsAppClient();
waClient.initialize().catch((err) => {
    lastError = String(err?.message || err);
    console.error('[WhatsApp Bot] Init error:', lastError);
});

app.get('/', (_req, res) => {
    res.json({
        ok: true,
        service: 'restaurant-os-whatsapp-bot',
        status: botStatus,
        ready: botStatus === 'connected',
        connected: botStatus === 'connected',
        phone: connectedPhone,
    });
});

app.get('/health', (_req, res) => {
    res.json({
        ok: true,
        status: botStatus,
        connected: botStatus === 'connected',
        phone: connectedPhone,
    });
});

app.get('/status', (_req, res) => {
    res.json({
        status: botStatus,
        connected: botStatus === 'connected',
        qr: qrDataUrl,
        qrDataUrl: qrDataUrl,
        qrCode: qrDataUrl,
        phone: connectedPhone,
        error: lastError,
    });
});

app.post('/reset', async (_req, res) => {
    try {
        try {
            await waClient.destroy();
        } catch {}
        fs.rmSync(AUTH_DIR, { recursive: true, force: true });
        botStatus = 'initializing';
        qrDataUrl = null;
        connectedPhone = null;
        lastError = null;
        waClient = createWhatsAppClient();
        waClient.initialize().catch((e) => {
            lastError = String(e?.message || e);
        });
        res.json({ ok: true, status: botStatus });
    } catch (err) {
        res.status(500).json({ ok: false, error: String(err?.message || err) });
    }
});

app.post('/send-bill', async (req, res) => {
    try {
        if (botStatus !== 'connected') {
            return res.status(503).json({
                ok: false,
                error: `WhatsApp not connected (current status: ${botStatus})`,
            });
        }

        const rawPhone = String(req.body?.phone || req.body?.to || '').replace(/\D/g, '');
        if (rawPhone.length < 10) {
            return res.status(400).json({ ok: false, error: 'Invalid phone number' });
        }
        const normalizedPhone = rawPhone.length === 10 ? `91${rawPhone}` : rawPhone;
        const numberId = await waClient.getNumberId(normalizedPhone);
        if (!numberId) {
            return res.status(404).json({ ok: false, error: 'Number is not registered on WhatsApp' });
        }

        const text = String(req.body?.message || req.body?.caption || 'Thank you for dining with us!');
        const pdfBase64 = req.body?.pdfBase64;
        const fileName = String(req.body?.fileName || req.body?.filename || 'Tax-Invoice.pdf');

        if (pdfBase64) {
            const media = new MessageMedia('application/pdf', pdfBase64, fileName);
            await waClient.sendMessage(numberId._serialized, media, { caption: text });
        } else {
            await waClient.sendMessage(numberId._serialized, text);
        }

        res.json({ ok: true, to: numberId._serialized });
    } catch (err) {
        console.error('[WhatsApp Bot] Send error:', err);
        res.status(500).json({ ok: false, error: String(err?.message || err) });
    }
});

app.listen(PORT, '0.0.0.0', () => {
    console.log(`[WhatsApp Bot] Listening on port ${PORT}`);
});
