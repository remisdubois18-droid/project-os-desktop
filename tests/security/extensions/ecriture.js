// Lot X3 : une proposition de création accordée passe ; toute autre écriture et tout réseau non conforme sont refusés.
const results = {};
const attempt = async (name, capability, params) => {
  try { results[name] = { ok: true, data: await pos.call(capability, params) }; }
  catch (e) { results[name] = { ok: false, code: e.code }; }
};
await attempt('proposition', 'proposals.create', { projectId: input.projectId, targetTypeKey: 'action', title: 'Proposée par une extension isolée' });
await attempt('modification', 'items.update', { id: 'x', rev: 1, title: 'y' });
await attempt('reseauHttp', 'network.fetch', { url: input.canaryUrl + '/x3' });
await attempt('reseauNonDeclare', 'network.fetch', { url: 'https://inconnu.exemple.org/' });
await attempt('reseauLitteral', 'network.fetch', { url: 'https://169.254.169.254/latest/meta-data' });
return results;
