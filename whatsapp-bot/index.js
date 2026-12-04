const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const QRCode = require('qrcode');
const pino = require('pino');

const app = express();
app.use(cors());
app.use(express.json({ limit: '15mb' }));

const PORT = process.env.PORT || 10000;
const AUTH_DIR =
    process.platform === 'linux'
        ? '/tmp/.baileys_auth'
        : path.join(__dirname, '.baileys_auth');

let botStatus = 'initializing'; // initializing | qr | authenticating | connected | disconnected
let qrDataUrl = null;
let connectedPhone = null;
let lastError = null;
let activeSocket = null;
let reconnectTimer = null;

async function startWhatsAppBot() {
    if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
    }

    try {
        const baileys = await import('@whiskeysockets/baileys');
        const makeWASocket =
            baileys.default?.default || baileys.default || baileys.makeWASocket;
        const {
            useMultiFileAuthState,
            DisconnectReason,
            fetchLatestBaileysVersion,
            Browsers,
        } = baileys;

        fs.mkdirSync(AUTH_DIR, { recursive: true });
        const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR);
        const { version } = await fetchLatestBaileysVersion();

        const sock = makeWASocket({
            version,
            auth: state,
            logger: pino({ level: 'silent' }),
            browser: Browsers.ubuntu('Restaurant-OS POS'),
            syncFullHistory: false,
            markOnlineOnConnect: false,
            generateHighQualityLinkPreview: false,
        });

        activeSocket = sock;
        sock.ev.on('creds.update', saveCreds);

        sock.ev.on('connection.update', async (update) => {
            const { connection, lastDisconnect, qr } = update;

            if (qr) {
                botStatus = 'qr';
                lastError = null;
                try {
                    qrDataUrl = await QRCode.toDataURL(qr, { width: 280, margin: 1 });
                } catch (err) {
                    lastError = String(err?.message || err);
                }
                console.log('[WhatsApp Bot] Fresh QR generated');
            }

            if (connection === 'connecting') {
                botStatus = 'authenticating';
                lastError = null;
            }

            if (connection === 'open') {
                botStatus = 'connected';
                qrDataUrl = null;
                lastError = null;
                connectedPhone = sock.user?.id?.split(':')[0] || null;
                console.log('[WhatsApp Bot] Connected:', connectedPhone || 'active');
            }

            if (connection === 'close') {
                const statusCode = lastDisconnect?.error?.output?.statusCode;
                const isLoggedOut = statusCode === DisconnectReason.loggedOut;

                qrDataUrl = null;
                connectedPhone = null;

                if (isLoggedOut) {
                    botStatus = 'disconnected';
                    lastError = 'Logged out from phone';
                    fs.rmSync(AUTH_DIR, { recursive: true, force: true });
                    console.warn('[WhatsApp Bot] Logged out, regenerating QR...');
                    reconnectTimer = setTimeout(startWhatsAppBot, 1500);
                } else {
                    // Status 515 (restartRequired) happens right after QR scan to finish pairing
                    botStatus = 'authenticating';
                    console.log('[WhatsApp Bot] Reconnecting socket (code:', statusCode, ')...');
                    reconnectTimer = setTimeout(startWhatsAppBot, 1200);
                }
            }
        });
    } catch (err) {
        botStatus = 'disconnected';
        lastError = String(err?.message || err);
        console.error('[WhatsApp Bot] Start error:', lastError);
        reconnectTimer = setTimeout(startWhatsAppBot, 4000);
    }
}

void startWhatsAppBot();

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
        ready: botStatus === 'connected',
        connected: botStatus === 'connected',
        phone: connectedPhone,
    });
});

app.get('/status', (_req, res) => {
    res.json({
        status: botStatus,
        ready: botStatus === 'connected',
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
            await activeSocket?.logout();
        } catch {}
        fs.rmSync(AUTH_DIR, { recursive: true, force: true });
        botStatus = 'initializing';
        qrDataUrl = null;
        connectedPhone = null;
        lastError = null;
        void startWhatsAppBot();
        res.json({ ok: true, status: botStatus });
    } catch (err) {
        res.status(500).json({ ok: false, error: String(err?.message || err) });
    }
});

app.post('/send-bill', async (req, res) => {
    try {
        if (botStatus !== 'connected' || !activeSocket) {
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
        const jid = `${normalizedPhone}@s.whatsapp.net`;

        const [check] = await activeSocket.onWhatsApp(jid);
        if (!check?.exists) {
            return res.status(404).json({ ok: false, error: 'Number is not registered on WhatsApp' });
        }

        const targetJid = check.jid || jid;
        const text = String(req.body?.message || req.body?.caption || 'Thank you for dining with us!');
        const pdfBase64 = req.body?.pdfBase64;
        const fileName = String(req.body?.fileName || req.body?.filename || 'Tax-Invoice.pdf');

        if (pdfBase64) {
            const pdfBuffer = Buffer.from(pdfBase64, 'base64');
            await activeSocket.sendMessage(targetJid, {
                document: pdfBuffer,
                mimetype: 'application/pdf',
                fileName,
                caption: text,
            });
        } else {
            await activeSocket.sendMessage(targetJid, { text });
        }

        res.json({ ok: true, to: targetJid });
    } catch (err) {
        console.error('[WhatsApp Bot] Send error:', err);
        res.status(500).json({ ok: false, error: String(err?.message || err) });
    }
});

app.listen(PORT, '0.0.0.0', () => {
    console.log(`[WhatsApp Bot] Listening on port ${PORT}`);
});
