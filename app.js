// HTTPS was created made by Misuu
// LuckyPS made by irel

const express = require("express");
const app = express()
const ejs = require('ejs');
const bodyParser = require('body-parser');
const path = require('path');

const https = require("https");
const http = require("http");
const fs = require("fs");

const { helmet, rateLimiter, logsWebhook } = require("./auth");
app.use(helmet);

const { antiFloodTcp, antiFloodIcmp } = require("./auth");
const tcpAf = antiFloodTcp({ windowMs: 60000, maxConnections: 30 });
const icmpMon = antiFloodIcmp({
  interval: 15000,    // larger interval to reduce load
  threshold: 500,
  onAttack: (count, delta) => {
    console.warn('ICMP spike', delta);
  }
});

app.use(express.urlencoded({ extended: true }));
app.use(bodyParser.urlencoded({ extended: true }));

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use("/", require("./routes"));

app.use(express.static(path.join(__dirname, 'public'), {
    setHeaders: (res, path) => {
        if (path.includes('/cache/')) {
            res.removeHeader('Content-Length');
        }

        if (path.endsWith('.rttex')) {
            res.set('Content-Type', 'application/octet-stream');
        }
    }
}));

app.use((req, res, next) => {
    if (req.accepts('html')) {
        if (req.method === 'POST') return res.status(403).json({ error: 'Forbidden'});
        return res.status(403).json({ error: 'Forbidden'});
    }
    if (req.accepts('json')) return res.status(404).json({ error: 'Not Found' });
    res.status(404).type('txt').send('Not Found');
});

app.use((err, req, res, next) => {
    console.error(err)
    res.status(500).json({ error: "Internal Server Error" });
});

const PORT = process.env.PORT || 443;
const server = https.createServer({
    key: fs.readFileSync("./cert/key.pem"),
    cert: fs.readFileSync("./cert/cert.pem"),
    minVersion: "TLSv1.2"
}, app);

server.listen(PORT, () => {
    console.log(`run on port ${PORT}`);
    // Attach TCP anti-flood to the server and start ICMP monitor now that server exists
    try { tcpAf.attach(server); } catch (e) { console.warn('tcpAf attach failed', e); }
    try { icmpMon.start(); } catch (e) { console.warn('icmpMon start failed', e); }

    // Start usage reporter if configured
    try {
        const webhookUrl = process.env.USAGE_WEBHOOK || process.env.DISCORD_WEBHOOK || '';
        if (webhookUrl && logsWebhook && logsWebhook.startUsageReporter) {
            const intervalMs = parseInt(process.env.USAGE_INTERVAL_MS) || 60000;
            const iface = process.env.USAGE_IFACE || undefined;
            logsWebhook.startUsageReporter({ intervalMs, webhookUrl, iface });
        } else {
            console.log('no usage webhook configured; skipping usage reporter');
        }
    } catch (e) { console.warn('usage reporter failed to start', e); }
});

server.on('error', (err) => {
    console.error('HTTPS server error:', err);
});