function createTcpAntiFlood(options = {}) {
  const {
    windowMs = 60 * 1000,
    maxConnections = 30,
    onBlock = (ip) => console.warn(`[anti-flood/tcp] blocked ${ip}`)
  } = options;

  const connections = new Map(); // ip -> [timestamps]

  function prune(ip) {
    const now = Date.now();
    const arr = connections.get(ip) || [];
    const filtered = arr.filter(ts => now - ts <= windowMs);
    if (filtered.length) connections.set(ip, filtered);
    else connections.delete(ip);
    return filtered;
  }

  function handler(socket) {
    const ip = socket.remoteAddress || 'unknown';
    const now = Date.now();
    const arr = connections.get(ip) || [];
    arr.push(now);
    connections.set(ip, arr);

    const recent = prune(ip);
    if (recent.length > maxConnections) {
      onBlock(ip);
      try { socket.destroy(); } catch (e) {}
      return true;
    }

    socket.on('close', () => prune(ip));
    return false;
  }

  function attach(server) {
    server.on('connection', handler);
    return {
      detach() { server.off('connection', handler); }
    };
  }

  return { attach, handler, _connections: connections };
}

module.exports = createTcpAntiFlood;