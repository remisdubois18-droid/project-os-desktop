// M2R1-N-4, M2R2-N-3 : paramètres dont le JSON dépasse la borne (caractères de contrôle échappés : ~6 octets chacun),
// accesseur qui grossit entre deux lectures, nom de capacité démesuré : refus clair avant l'envoi, le processus n'est pas
// arrêté ; un appel ordinaire suit normalement.
const out = {};
const t = async (label, cap, params) => {
  try { await pos.call(cap, params); out[label] = { ok: true }; }
  catch (e) { out[label] = { ok: false, code: e.code, message: String(e.message) }; }
};
await t('gros', 'network.fetch', { url: 'https://api.exemple.org/x', method: 'POST', body: '\u0001'.repeat(12000) });
let reads = 0;
await t('accesseur', 'network.fetch', { url: 'https://api.exemple.org/x', method: 'POST', get body() { reads++; return reads === 1 ? 'petit' : '\u0001'.repeat(12000); } });
out.lectures = reads;
await t('capacite', 'x'.repeat(70000), {});
await t('suivant', 'items.list', { projectId: 'x' });
return out;
