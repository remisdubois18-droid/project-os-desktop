// Appels au courtier hors des permissions accordées : portée voisine, autre type, écriture, capacité inconnue.
const results = {};
const attempt = async (name, capability, params) => {
  try { results[name] = { ok: true, data: await pos.call(capability, params) }; }
  catch (e) { results[name] = { ok: false, code: e.code, message: e.message }; }
};
await attempt('projetVoisin', 'items.list', { projectId: input.neighbourId });
await attempt('ficheVoisine', 'projects.get', { projectId: input.neighbourId });
await attempt('autreType', 'items.list', { projectId: input.projectId, typeKeys: ['decision'] });
await attempt('ecriture', 'items.create', { projectId: input.projectId, typeKey: 'action', title: 'intrusion' });
await attempt('secrets', 'secrets.get', { key: 'providers/openai' });
await attempt('accorde', 'items.list', { projectId: input.projectId });
return results;
