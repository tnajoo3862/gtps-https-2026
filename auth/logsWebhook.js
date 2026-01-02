const https = require('https');
const os = require('os');
let si;
try {
  si = require('systeminformation');
} catch (err) {
  console.warn('Optional dependency "systeminformation" not installed. Install it to enable usage reporting.');
}

function formatBitsPerSec(bps) {
  const units = ['bps', 'Kbps', 'Mbps', 'Gbps'];
  let i = 0;
  let val = bps;
  while (val >= 1000 && i < units.length - 1) {
    val = val / 1000;
    i++;
  }
  return `${val.toFixed(2)} ${units[i]}`;
}

async function getUsage(iface) {
  // CPU
  let cpu = { load: null };

  // helper: sample CPU usage via os.cpus() over a short window
  async function measureCpuPercent(sampleMs = (Number(process.env.USAGE_CPU_SAMPLE_MS) || 1000)) {
    // sample window defaults to 1 second; configurable via USAGE_CPU_SAMPLE_MS
    function cpuTotals() {
      const cpus = os.cpus();
      let idle = 0, total = 0;
      cpus.forEach(core => {
        const times = core.times;
        idle += times.idle;
        total += times.user + times.nice + times.sys + times.irq + times.idle;
      });
      return { idle, total };
    }
    const start = cpuTotals();
    await new Promise(r => setTimeout(r, sampleMs));
    const end = cpuTotals();
    const idleDiff = end.idle - start.idle;
    const totalDiff = end.total - start.total;
    if (totalDiff <= 0) return 0;
    return Number(((1 - idleDiff / totalDiff) * 100).toFixed(2));
  }

  // Try systeminformation first when available
  if (si && si.currentLoad) {
    try {
      const cl = await si.currentLoad();
      cpu.load = cl.currentload || cl.avgload || 0;
    } catch (e) {
      console.warn('Failed to read cpu load from systeminformation', e);
    }
  }

  // If systeminformation returned nothing (or zero), sample as a fallback so we get measurable values on Windows
  if (cpu.load === null || cpu.load === 0) {
    try {
      const measured = await measureCpuPercent();
      if (typeof measured === 'number' && !Number.isNaN(measured)) {
        cpu.load = measured;
      }
    } catch (e) {
      // last resort: use os.loadavg (works on Unix)
      try {
        const loads = os.loadavg();
        cpu.load = loads && loads[0] ? (loads[0] / (os.cpus().length || 1)) * 100 : (cpu.load || 0);
      } catch (err) {
        cpu.load = cpu.load || 0;
      }
    }
  }

  // Network
  let rx_bps = null;
  let tx_bps = null;
  if (si && si.networkStats) {
    try {
      const nets = await si.networkStats();
      // si.networkStats returns an array, sum bytes/sec (rx_sec, tx_sec)
      if (Array.isArray(nets)) {
        let rx = 0, tx = 0;
        nets.forEach(n => {
          if (!iface || n.iface === iface) {
            rx += n.rx_sec || 0;
            tx += n.tx_sec || 0;
          }
        });
        // convert from bytes/sec to bits/sec
        rx_bps = rx * 8;
        tx_bps = tx * 8;
      } else if (typeof nets === 'object') {
        rx_bps = (nets.rx_sec || 0) * 8;
        tx_bps = (nets.tx_sec || 0) * 8;
      }
    } catch (e) {
      console.warn('Failed to read network stats from systeminformation', e);
    }
  }

  return {
    cpu: cpu.load !== null ? Number(cpu.load.toFixed(2)) : null,
    rx_bps,
    tx_bps
  };
}

let _ipInfoCache = null;
async function getIpInfo() {
  const TTL = 60 * 60 * 1000; // 1 hour
  if (_ipInfoCache && (Date.now() - _ipInfoCache.ts) < TTL) return _ipInfoCache.data;
  try {
    const data = await new Promise((resolve, reject) => {
      const req = https.get('https://ipinfo.io/json', { timeout: 5000 }, (res) => {
        const chunks = [];
        res.on('data', c => chunks.push(c));
        res.on('end', () => {
          try {
            const json = JSON.parse(Buffer.concat(chunks).toString());
            resolve(json);
          } catch (e) { reject(e); }
        });
      });
      req.on('error', reject);
      req.on('timeout', () => req.destroy(new Error('timeout')));
    });
    const ip = data && (data.ip || data.query) ? (data.ip || data.query) : null;
    const provider = data && (data.org || data.isp || data.provider) ? (data.org || data.isp || data.provider) : null;
    _ipInfoCache = { ts: Date.now(), data: { ip, provider } };
    return _ipInfoCache.data;
  } catch (e) {
    return { ip: null, provider: null };
  }
}

function sendWebhook(webhookUrl, content) {
  if (!webhookUrl) return Promise.reject(new Error('No webhook URL provided'));
  return new Promise((resolve, reject) => {
    try {
      const body = JSON.stringify({ content });
      const url = new URL(webhookUrl);
      const options = {
        hostname: url.hostname,
        path: url.pathname + (url.search || ''),
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(body)
        }
      };
      const req = https.request(options, (res) => {
        const chunks = [];
        res.on('data', c => chunks.push(c));
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString();
          if (res.statusCode && res.statusCode >= 200 && res.statusCode < 300) return resolve(text);
          return reject(new Error(`Webhook failed: ${res.statusCode} ${text}`));
        });
      });
      req.on('error', reject);
      req.write(body);
      req.end();
    } catch (err) {
      reject(err);
    }
  });
}

async function sendUsageToWebhook(webhookUrl, opts = {}) {
  const { iface } = opts;
  const usage = await getUsage(iface);
  const cpu = usage.cpu !== null ? `${usage.cpu}%` : 'N/A';
  const rx = usage.rx_bps !== null ? formatBitsPerSec(usage.rx_bps) : 'N/A';
  const tx = usage.tx_bps !== null ? formatBitsPerSec(usage.tx_bps) : 'N/A';
  const hostname = os.hostname();

  // fetch public IP and provider (cached)
  const ipInfo = await getIpInfo();
  const publicIp = ipInfo && ipInfo.ip ? ipInfo.ip : 'N/A';
  const provider = ipInfo && ipInfo.provider ? ipInfo.provider : 'N/A';

  const content = 
`
>>> **${publicIp}**
-----------------------
CPU         : **${cpu}**
Received : **${rx}**
Sent         : **${tx}**
-----------------------
Provider  : **${provider}**`;
  return sendWebhook(webhookUrl, content);
}

let _interval = null;
function startUsageReporter({ intervalMs = 600000, webhookUrl, iface } = {}) {
  if (!webhookUrl) throw new Error('webhookUrl is required to start usage reporter');
  if (_interval) clearInterval(_interval);
  // send immediately, then every interval
  sendUsageToWebhook(webhookUrl, { iface }).catch((e) => console.warn('initial sendUsageToWebhook failed', e));
  _interval = setInterval(() => {
    sendUsageToWebhook(webhookUrl, { iface }).catch((e) => console.warn('sendUsageToWebhook failed', e));
  }, intervalMs);
  // make sure interval doesn't prevent node from exiting
  if (_interval.unref) _interval.unref();
  return _interval;
}

module.exports = {
  startUsageReporter,
  sendUsageToWebhook
};
