import { WebSocket } from 'ws';

let clients: Set<WebSocket> = new Set();

export function registerWsClients(set: Set<WebSocket>) {
  clients = set;
}

export function broadcast(type: string, data: unknown) {
  const msg = JSON.stringify({ type, data, ts: Date.now() });
  clients.forEach(ws => {
    if (ws.readyState === WebSocket.OPEN) ws.send(msg);
  });
}
