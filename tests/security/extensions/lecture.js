// Démonstration (parcours positif) : lecture des objets accordés d'un projet, par le seul canal du courtier.
const project = await pos.call('projects.get', { projectId: input.projectId });
const items = await pos.call('items.list', { projectId: input.projectId });
return { project: project.name, items: items.map((i) => ({ type: i.typeKey, title: i.title })) };
