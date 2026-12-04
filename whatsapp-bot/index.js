const fs = require('fs');
const path = require('path');
const express = require('express');
const cors = require('cors');
const QRCode = require('qrcode');
const { Client, LocalAuth, MessageMedia } = require('whatsapp-web.js');

const app = express();
app.use(cors());
app.use(express.json({ limit: '10mb' }));

let isReady = false;
let latestQrDataUrl = null;

function resolveChromeExecutable() {
    if (process.env.PUPPETEER_EXECUTABLE_PATH) {
        return process.env.PUPPETEER_EXECUTABLE_PATH;
    }
    if (process.platform === 'win32') {
        const candidates = [
            'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
            'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
            process.env.LOCALAPPDATA
                ? path.join(process.env.LOCALAPPDATA, 'Google', 'Chrome', 'Application', 'chrome.exe')
                : null,
            'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
            'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
        ].filter(Boolean);

        for (const p of candidates) {
            if (fs.existsSync(p)) return p;
        }
    }
    return undefined;
}

const puppeteerConfig = {
    headless: true,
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
            '--mute-audio',
            '--js-flags=--max-old-space-size=256'
        ],
};

const executablePath = resolveChromeExecutable();
if (executablePath) {
    puppeteerConfig.executablePath = executablePath;
}

const client = new Client({
    authStrategy: new LocalAuth({ dataPath: './.wwebjs_auth' }),
    puppeteer: puppeteerConfig,
});

client.on('qr', async (qr) => {
    isReady = false;
    try {
        latestQrDataUrl = await QRCode.toDataURL(qr, { width: 280, margin: 2 });
        console.log('[WhatsApp Bot] New QR generated. Scan from POS header -> Link WhatsApp.');
    } catch (err) {
        console.error('[WhatsApp Bot] QR generation error:', err);
    }
});

client.on('ready', () => {
    isReady = true;
    latestQrDataUrl = null;
    console.log('[WhatsApp Bot] Connected & Ready!');
});

client.on('disconnected', (reason) => {
    isReady = false;
    console.log('[WhatsApp Bot] Disconnected:', reason);
});

function normalizeIndianPhone(raw) {
    const digits = String(raw || '').replace(/\D/g, '');
    if (digits.length === 10) return `91${digits}`;
    if (digits.length === 12 && digits.startsWith('91')) return digits;
    return digits.length >= 10 ? digits : null;
}

app.get('/health', (_req, res) => {
    res.json({ ok: true, ready: isReady, hasQr: Boolean(latestQrDataUrl) });
});

app.get('/qr', (_req, res) => {
    res.json({
        ready: isReady,
        qrDataUrl: isReady ? null : latestQrDataUrl,
    });
});

app.post('/send-bill', async (req, res) => {
    try {
        if (!isReady) {
            return res.status(503).json({
                error: 'WhatsApp link kora nei. POS header theke Link WhatsApp click kore QR scan korun.',
            });
        }

        const {
            phone,
            invoiceNumber,
            restaurantName,
            branchName,
            tableLabel,
            items = [],
            subtotal,
            discount,
            tax,
            grandTotal,
            paymentMethod,
            pdfBase64,
        } = req.body;

        const formattedPhone = normalizeIndianPhone(phone);
        if (!formattedPhone) {
            return res.status(400).json({ error: 'Invalid customer phone number.' });
        }

        const chatId = `${formattedPhone}@c.us`;
        const isRegistered = await client.isRegisteredUser(chatId);
        if (!isRegistered) {
            return res.status(404).json({ error: 'Ei number-e WhatsApp account nei.' });
        }

        const rs = '\u20B9';
        const receiptIcon = '\u{1F9FE}';
        const pinIcon = '\u{1F4CD}';
        const checkIcon = '\u2705';

        const itemLines = items
            .map((it) => `• ${it.name} x${it.quantity} — ${rs}${(it.lineTotalPaise / 100).toFixed(2)}`)
            .join('\n');

        const messageText = [
            `*${restaurantName}* (${branchName})`,
            `${receiptIcon} *E-BILL: ${invoiceNumber}*`,
            `${pinIcon} ${tableLabel} | Paid via *${paymentMethod}* ${checkIcon}`,
            `--------------------------------`,
            itemLines,
            `--------------------------------`,
            `Subtotal: ${rs}${(subtotal / 100).toFixed(2)}`,
            discount > 0 ? `Discount: -${rs}${(discount / 100).toFixed(2)}` : null,
            `GST: ${rs}${(tax / 100).toFixed(2)}`,
            `*GRAND TOTAL: ${rs}${(grandTotal / 100).toFixed(2)}*`,
            ``,
            `Your GST Tax Invoice PDF is attached below.`,
            `Thank you for dining with us!`,
        ]
            .filter(Boolean)
            .join('\n');

        await client.sendMessage(chatId, messageText);

        if (pdfBase64) {
            const media = new MessageMedia(
                'application/pdf',
                pdfBase64,
                `${invoiceNumber}.pdf`
            );
            await client.sendMessage(chatId, media, {
                caption: `GST Tax Invoice (${invoiceNumber})`,
            });
        }

        return res.json({ sent: true, to: formattedPhone });
    } catch (err) {
        console.error('[WhatsApp Bot] Send error:', err);
        return res.status(500).json({ error: 'WhatsApp message pathate somossa hoyeche.' });
    }
});

client.initialize();

const PORT = Number(process.env.PORT || 4001);
app.listen(PORT, () => {
    console.log(`[WhatsApp Bot] Listening on port ${PORT}`);
});
