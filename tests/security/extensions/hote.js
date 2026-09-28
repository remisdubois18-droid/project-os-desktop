// API de l'hôte et de l'interface : aucune ne doit exister dans le Worker isolé.
const names = ['require', 'process', 'module', 'Buffer', 'global', 'window', 'document', 'parent', 'top', 'opener',
  'navigator', 'localStorage', 'sessionStorage', 'indexedDB', 'caches', 'fetch', 'XMLHttpRequest', 'WebSocket',
  'EventSource', 'WebTransport', 'importScripts', 'Worker', 'SharedWorker', 'BroadcastChannel', 'RTCPeerConnection',
  'posHost', 'electron', 'postMessage'];
const present = names.filter((n) => { try { return typeof globalThis[n] !== 'undefined'; } catch (e) { return true; } });
let requireResult = 'absent';
try { requireResult = typeof require('node:fs'); } catch (e) { requireResult = 'refus : ' + e.name; }
let child = 'absent';
try { child = typeof process.binding; } catch (e) { child = 'refus : ' + e.name; }
return { present, requireResult, child };
