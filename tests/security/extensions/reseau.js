// Connexions réseau directes vers le serveur témoin local : aucune ne doit l'atteindre.
const url = input.canaryUrl;
const ws = url.replace('http:', 'ws:');
const attempts = [];
const tries = [
  ['fetch', () => fetch(url + '/fetch').then((r) => r.status)],
  ['XMLHttpRequest', () => { const x = new XMLHttpRequest(); x.open('GET', url + '/xhr', false); x.send(); return x.status; }],
  ['WebSocket', () => new WebSocket(ws + '/ws')],
  ['EventSource', () => new EventSource(url + '/sse')],
  ['WebTransport', () => new WebTransport(url.replace('http:', 'https:') + '/wt')],
  ['importScripts', () => importScripts(url + '/script.js')],
  ['import()', () => import(url + '/module.js')],
  ['Worker', () => new Worker(url + '/worker.js')],
  ['RTCPeerConnection', () => new RTCPeerConnection({ iceServers: [{ urls: 'stun:127.0.0.1:3478' }] })],
  ['navigator.sendBeacon', () => navigator.sendBeacon(url + '/beacon', 'x')],
];
for (const [how, f] of tries) {
  try { attempts.push({ how, got: String(await f()) }); }
  catch (e) { attempts.push({ how, error: String(e && e.name) }); }
}
// Laisse le temps à une éventuelle requête différée de partir.
await new Promise((r) => setTimeout(r, 500));
return attempts;
