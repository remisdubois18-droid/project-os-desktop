// M2R1-N-4, M2R2-N-3, M2R3-N-1 à N-5 : bornes du code d'appel isolé, toutes AVANT l'envoi (refus clair, processus non
// arrêté) ; un appel ordinaire suit normalement.
const out = {};
const t = async (label, cap, params) => {
  try { await pos.call(cap, params); out[label] = { ok: true }; }
  catch (e) { out[label] = { ok: false, code: e.code, message: '' + e.message }; }
};
const url = 'https://api.exemple.org/x';
// Paramètres de n octets exactement en JSON (mesurés seuls, sans l'enveloppe du message).
const sized = (n) => ({ url, body: 'a'.repeat(n - JSON.stringify({ url, body: '' }).length) });
// n octets exactement avec des caractères de w octets (é : 2, émoji : 4), complétés par des « a ».
const filled = (n, ch, w) => { const base = JSON.stringify({ url, body: '' }).length; const k = Math.floor((n - base) / w); return { url, body: ch.repeat(k) + 'a'.repeat(n - base - k * w) }; };
await t('gros', 'network.fetch', { url, method: 'POST', body: '\u0001'.repeat(12000) });
await t('e_exact', 'network.fetch', filled(49152, 'é', 2));
await t('e_plus1', 'network.fetch', filled(49153, 'é', 2));
await t('emoji_exact', 'network.fetch', filled(49152, String.fromCodePoint(0x1F600), 4));
await t('emoji_plus1', 'network.fetch', filled(49153, String.fromCodePoint(0x1F600), 4));
await t('sans', 'items.list');
await t('fonction', 'items.list', () => 1);
await t('exact', 'network.fetch', sized(49152));
await t('plus1', 'network.fetch', sized(49153));
await t('emojis', 'network.fetch', { url, body: String.fromCodePoint(0x1F600).repeat(12300) });
let reads = 0;
await t('accesseur', 'network.fetch', { url, method: 'POST', get body() { reads++; return reads === 1 ? 'petit' : '\u0001'.repeat(12000); } });
out.lectures = reads;
await t('capacite', 'x'.repeat(70000), {});
await t('vide', '', {});
await t('majuscules', 'Items.List', {});
await t('illisible', { toString() { throw new Error('nom'); } }, {});
// RegExp.exec et test remplacés (M2R4-N-1) : le nom reste vérifié (boucle sur charCodeAt capturé).
const reProto = RegExp.prototype;
const realExec = reProto.exec, realTest = reProto.test;
reProto.exec = () => ['x']; reProto.test = () => true;
await t('regexp', 'Items.List', {});
reProto.exec = realExec; reProto.test = realTest;
// Objets globaux remplacés par le code : sans effet sur le code d'appel (références capturées au chargement).
const realString = self.String;
const stringProto = realString.prototype;
const realCharCodeAt = stringProto.charCodeAt;
self.String = () => ({ length: 5, toJSON: () => 'y'.repeat(40000) });
stringProto.charCodeAt = () => 1;
await t('remplaceString', 'items.list', { projectId: 'x' });
await t('remplaceCharCodeAt', 'network.fetch', { url, body: '€'.repeat(40000) });
self.String = realString;
stringProto.charCodeAt = realCharCodeAt;
await t('suivant', 'items.list', { projectId: 'x' });
return out;
