// Démonstration (parcours positif) : lecture des objets accordés d'un projet, par le seul canal du courtier.
// L'accord porte sur un type d'objet (modèle de portée de K) : la fiche du projet n'est pas couverte, sa lecture est refusée.
let project;
try { project = (await pos.call('projects.get', { projectId: input.projectId })).name; }
catch (e) { project = { refused: e.code }; }
const items = await pos.call('items.list', { projectId: input.projectId });
return { project, items: items.map((i) => ({ type: i.typeKey, title: i.title })) };
