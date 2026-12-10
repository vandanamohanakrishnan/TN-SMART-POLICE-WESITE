// Durable Object that holds the dashboard WebSocket connections and
// broadcasts "something changed" messages (replaces the FastAPI ConnectionManager).
export class DashboardHub {
  constructor(state) { this.state = state; }

  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === '/broadcast' && request.method === 'POST') {
      const message = await request.text();
      for (const ws of this.state.getWebSockets()) {
        try { ws.send(message); } catch { /* socket already gone */ }
      }
      return new Response('ok');
    }
    if (request.headers.get('Upgrade') !== 'websocket') {
      return new Response('Expected a WebSocket request', { status: 426 });
    }
    const [client, server] = Object.values(new WebSocketPair());
    this.state.acceptWebSocket(server); // hibernation API: idle sockets cost nothing
    return new Response(null, { status: 101, webSocket: client });
  }

  webSocketMessage(ws, message) {
    if (message === 'ping') ws.send('pong');
  }
  webSocketClose(ws, code) {
    try { ws.close(code === 1005 || code === 1006 ? 1000 : code, 'closing'); } catch { /* ignore */ }
  }
  webSocketError(ws) {
    try { ws.close(1011, 'error'); } catch { /* ignore */ }
  }
}
