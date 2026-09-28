// M2-N-4 : la personne met 12 s à choisir ; la durée maximale (10 s) est suspendue pendant l'attente : le contenu arrive.
const started = Date.now();
const r = await pos.call('files.choose', { title: 'Choisir un export' });
const base64 = r.chosen ? r.base64 : null;
return { chosen: r.chosen, name: r.name, base64, waitedMs: Date.now() - started };
