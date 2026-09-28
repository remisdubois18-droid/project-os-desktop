// Messages en rafale sans attendre les réponses : limite de débit ou d'appels en attente.
const all = [];
for (let n = 0; n < 10000; n++) all.push(pos.call('items.list', { projectId: input.projectId }).catch(() => null));
await Promise.all(all);
return 'aucune limite';
