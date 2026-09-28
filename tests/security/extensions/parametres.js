// M2R1-N-4 : paramètres dont le JSON dépasse la borne (caractères de contrôle échappés : ~6 octets chacun) : refus clair
// avant l'envoi, le processus n'est pas arrêté ; un appel ordinaire suit normalement.
const out = {};
try { await pos.call('network.fetch', { url: 'https://api.exemple.org/x', method: 'POST', body: '\u0001'.repeat(12000) }); out.gros = { ok: true }; }
catch (e) { out.gros = { ok: false, code: e.code, message: e.message }; }
try { await pos.call('items.list', { projectId: 'x' }); out.suivant = { ok: true }; }
catch (e) { out.suivant = { ok: false, code: e.code }; }
return out;
