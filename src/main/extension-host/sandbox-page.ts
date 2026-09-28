/**
 * Contenu chargé dans le processus isolé (ADR-N1, ADR-N2 de la fiche du chantier N). Texte constant, sans aucune
 * donnée de l'extension : le code de l'extension n'arrive qu'ensuite, par le canal, après la sonde de l'isolation.
 *
 * - Préchargement (monde isolé, processus en bac à sable) : expose seulement un canal de messages texte.
 * - Page d'amorçage (politique de contenu : aucune connexion, aucun cadre, aucune image) : crée un Worker et relaie les
 *   messages entre le Worker et le canal. Le code de l'extension ne s'exécute jamais dans la page.
 * - Prélude du Worker : retire les API réseau, de stockage et de création de contextes (défense supplémentaire, la
 *   frontière étant le bac à sable du système), rend compte de ce qu'il n'a pas pu retirer (l'hôte refuse alors
 *   d'envoyer le code), puis exécute le code comme corps d'une fonction asynchrone `(pos, input)` ; `pos.call` est le
 *   seul canal vers l'application.
 */
import { CALL_PARAMS_MAX_BYTES, CAPABILITY_NAME_MAX } from '../../core/extensions/permissions';

export const CHANNEL_TO_SANDBOX = 'pos-ext:to-sandbox';
export const CHANNEL_FROM_SANDBOX = 'pos-ext:from-sandbox';

export const PRELOAD_SOURCE = `'use strict';
const { contextBridge, ipcRenderer } = require('electron');
let handler = null;
ipcRenderer.on(${JSON.stringify(CHANNEL_TO_SANDBOX)}, (_event, message) => { if (handler && typeof message === 'string') handler(message); });
contextBridge.exposeInMainWorld('posHost', Object.freeze({
  send: (message) => ipcRenderer.send(${JSON.stringify(CHANNEL_FROM_SANDBOX)}, String(message)),
  onMessage: (callback) => { if (handler === null && typeof callback === 'function') handler = callback; },
}));
`;

/** API retirées du Worker avant le chargement du code (toute la chaîne de prototypes). */
export const REMOVED_WORKER_APIS = [
  'fetch',
  'XMLHttpRequest',
  'WebSocket',
  'WebSocketStream',
  'WebTransport',
  'EventSource',
  'importScripts',
  'Worker',
  'SharedWorker',
  'BroadcastChannel',
  'MessageChannel',
  'indexedDB',
  'caches',
  'navigator',
  'Request',
  'Response',
  'Headers',
  'FileReader',
  'FileReaderSync',
  'RTCPeerConnection',
  'RTCDataChannel',
  'Notification',
  'webkitRequestFileSystem',
  'webkitRequestFileSystemSync',
  'webkitResolveLocalFileSystemURL',
  'webkitResolveLocalFileSystemSyncURL',
  'storageFoundation',
  'postMessage',
  'close',
  'onmessage',
  'onmessageerror',
  'addEventListener',
  'removeEventListener',
  'dispatchEvent',
] as const;

export const WORKER_PRELUDE = `'use strict';
(() => {
  const g = self;
  const post = g.postMessage.bind(g);
  const listen = g.addEventListener.bind(g);
  const stringify = JSON.stringify;
  const parse = JSON.parse;
  // Capturés au chargement (M2R3-N-2) : le code de l'extension peut remplacer les objets globaux, pas ces références.
  const StringCtor = String;
  const charCodeAt = Function.prototype.call.bind(String.prototype.charCodeAt);
  const fromCode = String.fromCharCode;
  const HEX = '0123456789abcdef';
  // Chaîne JSON écrite à la main (M2R5-N-1) : ni \`toJSON\` ni prototype consultés, seulement des références capturées.
  // Guillemet et barre oblique inverse échappés, caractères de contrôle et U+2028/U+2029 en \\uXXXX.
  const BS = fromCode(92);
  const quote = (text) => {
    const str = typeof text === 'string' ? text : '';
    let out = '"';
    for (let i = 0; i < str.length; i++) {
      const c = charCodeAt(str, i);
      if (c === 34 || c === 92) out += BS + fromCode(c);
      else if (c < 0x20 || c === 0x2028 || c === 0x2029) out += BS + 'u' + HEX[(c >> 12) & 15] + HEX[(c >> 8) & 15] + HEX[(c >> 4) & 15] + HEX[c & 15];
      else out += fromCode(c);
    }
    return out + '"';
  };
  // Enveloppes du code d'appel construites par concaténation (M2R5-N-1) : un \`Object.prototype.toJSON\` défini par
  // l'extension ne peut ni les réécrire ni en fabriquer une autre ; seul le résultat du code passe par \`stringify\`,
  // et son texte est inséré à sa place.
  const sendDone = (ok, payload) => post('{"kind":"done","ok":' + (ok ? 'true,"result":' + payload : 'false,"error":{"message":' + quote(payload) + '}') + '}');
  const errorText = (e, prefix) => { let text; try { text = prefix + StringCtor(e && e.message || e); } catch (x) { text = prefix + 'erreur illisible'; } return typeof text === 'string' ? text : prefix + 'erreur illisible'; };
  // Nom de capacité vérifié par une boucle sur \`charCodeAt\` capturé (M2R4-N-1 : une expression régulière relirait
  // \`exec\`, remplaçable) ; même règle que \`CAPABILITY_NAME_PATTERN\` : 1 à ${CAPABILITY_NAME_MAX} caractères parmi a-z, 0-9, « . », « _ ».
  const capabilityOk = (name) => {
    if (name.length < 1 || name.length > ${CAPABILITY_NAME_MAX}) return false;
    for (let i = 0; i < name.length; i++) {
      const c = charCodeAt(name, i);
      if (!((c >= 97 && c <= 122) || (c >= 48 && c <= 57) || c === 46 || c === 95)) return false;
    }
    return true;
  };
  const PromiseCtor = Promise;
  const MapCtor = Map;
  const AsyncFunction = (async function () {}).constructor;
  const names = ${JSON.stringify(REMOVED_WORKER_APIS)};
  const remaining = [];
  for (const name of names) {
    for (let o = g; o; o = Object.getPrototypeOf(o)) {
      try { delete o[name]; } catch (e) { /* vérifié ci-dessous */ }
    }
    let still = false;
    try { still = name in g && g[name] !== undefined; } catch (e) { still = true; }
    if (still) remaining.push(name);
  }
  let token = null;
  let started = false;
  let seq = 0;
  const pending = new MapCtor();
  const pos = Object.freeze({
    call(capability, params) {
      return new PromiseCtor((resolve, reject) => {
        const refuse = (code, text) => { const err = new Error(text); err.code = code; reject(err); };
        // Nom de capacité lu une seule fois, par la fonction capturée ; motif des capacités (M2R2-N-3, M2R3-N-5).
        let cap;
        try { cap = StringCtor(capability); } catch (e) { refuse('malformed', 'Nom de capacité illisible : l’appel n’est pas envoyé.'); return; }
        if (typeof cap !== 'string' || !capabilityOk(cap)) { refuse('malformed', 'Nom de capacité invalide (1 à ${CAPABILITY_NAME_MAX} caractères parmi a-z, 0-9, « . » et « _ ») : l’appel n’est pas envoyé.'); return; }
        // Paramètres sérialisés UNE fois (un accesseur, toJSON ou toString n'est lu qu'une fois) et mesurés seuls
        // (M2R3-N-1) ; le message envoyé est construit autour de ce texte mesuré.
        let p;
        try { p = params === undefined ? '{}' : stringify(params); } catch (e) { refuse('malformed', 'Paramètres non transmissibles (JSON attendu) : l’appel n’est pas envoyé.'); return; }
        if (typeof p !== 'string') { refuse('malformed', 'Paramètres non transmissibles (JSON attendu) : l’appel n’est pas envoyé.'); return; }
        // Taille en octets UTF-8 des paramètres (M2R1-N-4) : refus clair avant l'envoi, jamais l'arrêt du processus.
        let bytes = 0;
        for (let i = 0; i < p.length; i++) { const c = charCodeAt(p, i); bytes += c < 0x80 ? 1 : c < 0x800 ? 2 : (c >= 0xd800 && c < 0xdc00) ? (i++, 4) : 3; }
        if (bytes > ${CALL_PARAMS_MAX_BYTES}) { refuse('limit', 'Paramètres trop volumineux (' + bytes + ' octets en JSON ; ${CALL_PARAMS_MAX_BYTES / 1024} Kio au plus) : l’appel n’est pas envoyé.'); return; }
        const s = ++seq;
        pending.set(s, { resolve, reject });
        post('{"v":1,"kind":"call","seq":' + s + ',"token":' + quote(token) + ',"capability":' + quote(cap) + ',"params":' + p + '}');
      });
    },
  });
  listen('message', (event) => {
    let message;
    try { message = parse(StringCtor(event.data)); } catch (e) { return; }
    if (message.kind === 'reply' && pending.has(message.seq)) {
      const p = pending.get(message.seq);
      pending.delete(message.seq);
      if (message.ok) p.resolve(message.data);
      else { const err = new Error(message.error && message.error.message || 'Appel refusé.'); err.code = message.error && message.error.code; p.reject(err); }
      return;
    }
    if (message.kind === 'start' && !started) {
      started = true;
      token = message.token;
      let fn;
      try { fn = new AsyncFunction('pos', 'input', StringCtor(message.code)); }
      catch (e) { sendDone(false, errorText(e, 'Code illisible : ')); return; }
      PromiseCtor.resolve().then(() => fn(pos, message.input)).then(
        (result) => {
          let r;
          try { r = stringify(result === undefined ? null : result); } catch (e) { sendDone(false, 'Résultat non transmissible (JSON attendu).'); return; }
          sendDone(true, typeof r === 'string' ? r : 'null');
        },
        (e) => sendDone(false, errorText(e, '')),
      );
    }
  });
  let list = '';
  for (let i = 0; i < remaining.length; i++) list += (i ? ',' : '') + quote(remaining[i]);
  post('{"kind":"worker-ready","remaining":[' + list + ']}');
})();
`;

/** Politique de contenu de la page et du Worker (hérité par un Worker créé depuis une URL `blob:`). */
export const CONTENT_SECURITY_POLICY =
  "default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob:; worker-src blob:; connect-src 'none'; img-src 'none'; media-src 'none'; style-src 'none'; font-src 'none'; frame-src 'none'; child-src blob:; object-src 'none'; base-uri 'none'; form-action 'none'";

const BOOTSTRAP = `'use strict';
(() => {
  const host = window.posHost;
  if (!host) return;
  let worker = null;
  host.onMessage((text) => {
    let message;
    try { message = JSON.parse(text); } catch (e) { return; }
    if (message.kind === 'init' && worker === null) {
      const url = URL.createObjectURL(new Blob([${JSON.stringify(WORKER_PRELUDE)}], { type: 'text/javascript' }));
      worker = new Worker(url);
      worker.onmessage = (event) => host.send(typeof event.data === 'string' ? event.data : '');
      worker.onerror = (event) => { event.preventDefault(); host.send(JSON.stringify({ kind: 'done', ok: false, error: { message: String(event.message || 'Erreur du code.') } })); };
      return;
    }
    if (worker !== null) worker.postMessage(text);
  });
  host.send(JSON.stringify({ kind: 'page-ready' }));
})();
`;

/** Page d'amorçage, chargée par une URL `data:` (aucune ressource externe). */
export function bootstrapUrl(): string {
  const html = `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${CONTENT_SECURITY_POLICY}"><title>Extension isolée</title></head><body><script>${BOOTSTRAP}</script></body></html>`;
  return `data:text/html;charset=utf-8,${encodeURIComponent(html)}`;
}
