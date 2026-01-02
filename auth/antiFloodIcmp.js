const { exec } = require('child_process');

// Lightweight ICMP spike detector (best-effort)
// This module periodically runs `netstat -s` and looks for ICMP counters.
// It's a heuristic (works cross-platform to an extent) and intended for
// basic detection+callback; for robust ICMP mitigation use OS-level firewall rules.

function createIcmpMonitor(options = {}) {
  const {
    interval = 5000,
    threshold = 100, // number of ICMP packets in interval to treat as attack
    onAttack = (count, delta) => console.warn(`[anti-flood/icmp] high ICMP rate: ${delta} in ${interval}ms`)
  } = options;

  let lastCount = null;
  let timer = null;

  function parseIcmpCount(output) {
    const lines = output.split(/\r?\n/);
    let total = 0;

    for (const line of lines) {
      // try to capture patterns like "ICMP Statistics" lines and following numeric lines
      const m = line.match(/(received|received messages|messages received|datagrams received)\D*(\d+)/i);
      if (m) total += parseInt(m[2], 10);

      const m2 = line.match(/ICMP.*?(\d+)/i);
      if (m2) total += parseInt(m2[1], 10);
    }

    return total || null;
  }

  function tick() {
    exec('netstat -s', (err, stdout) => {
      if (err) return;
      const count = parseIcmpCount(stdout);
      if (count == null) return;
      if (lastCount != null) {
        const delta = count - lastCount;
        if (delta > threshold) onAttack(count, delta);
      }
      lastCount = count;
    });
  }

  function start() {
    if (timer) return;
    tick();
    timer = setInterval(tick, interval);
  }

  function stop() {
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
  }

  return { start, stop };
}

module.exports = createIcmpMonitor;