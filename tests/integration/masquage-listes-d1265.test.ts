/** D-1265 : une personne nommée seulement dans un titre ou une liste de participants est masquée partout, vers une IA en ligne comme vers Claude et ChatGPT. */
import { afterAll, afterEach, beforeAll, expect, it } from 'vitest';
import { appelLecture, messageOf, startIaStation, type IaStation } from '../helpers/ia-en-ligne';

let st: IaStation;
beforeAll(async () => {
  st = await startIaStation();
});
afterEach(() => st.close());
afterAll(() => st.stop());

const NOMS = ['Solène', 'Kerguelen', 'Anatole', 'Brémond', 'Ouldkaci', 'Pennec', 'Vauquelin', 'Tarrasque', 'Zimmerlé'];

async function projet() {
  const app = await st.open();
  const projectId = (await app.call('projects.create', { name: 'Refonte', methodKey: 'builtin.phases' })).id;
  const creer = (typeKey: string, title: string, fields: Record<string, string> = {}) => app.call('items.create', { projectId, typeKey, title, fields });
  const { definition } = (await app.call('projects.get', { id: projectId })).method;
  const typeDe = (label: string) => definition.objectTypes.find((t) => t.label === label)!;
  const champDe = (type: string, label: string) => typeDe(type).fields.find((f) => f.label === label)!.key;
  await creer(typeDe('Partie prenante').key, 'Solène Kerguelen');
  await creer(typeDe('Partie prenante').key, 'Riverains');
  // Deux libellés de la méthode, écrits comme un prénom et un nom : le nom entier part masqué, « Risque » et « Livrable » restent des mots.
  await creer(typeDe('Partie prenante').key, 'Risque Livrable');
  await creer(typeDe('Fournisseur').key, 'Anatole Brémond');
  await creer(typeDe('Fournisseur').key, 'Petit Atelier du Bois');
  await creer(typeDe('Document').key, 'Compte rendu', { [champDe('Document', 'Participants')]: '- Yasmine Ouldkaci (achats)\n- PENNEC Gwenaël : 3e étage\n- J. Vauquelin\n- Loïc Tarrasque <l.t@exemple.fr>\nExcusé : Ugo Zimmerlé 06 99 01 23 45' });
  await creer('action', 'Appeler Solène Kerguelen', { description: 'Voir avec skerguelen, Ouldkaci et Gwenaël Pennec ; Vauquelin suit. Anatole Brémond livre le bois du petit atelier. Prévenir les riverains.' });
  return { app, projectId, types: ['Partie prenante', 'Fournisseur', 'Document', 'Action'].map((l) => typeDe(l).key) };
}

it('vers une IA en ligne : aucun nom ne part, les groupes et les entreprises restent lisibles', async () => {
  const { app, projectId, types } = await projet();
  const configId = await st.connect({ online: true, classes: ['project.long-text'] });
  const q = { configId, assistant: 'project' as const, task: 'project.question' as const, projectId, perimeter: { typeKeys: types }, question: 'Résume' };
  const { fingerprint } = await app.call('providers.askPreview', q);
  await app.call('providers.ask', { ...q, fingerprint });
  const recu = messageOf(st.bodies().at(-1)!);
  for (const nom of NOMS) expect(recu.toLowerCase(), nom).not.toContain(nom.toLowerCase());
  expect(recu).toMatch(/Appeler Personne \d+/);
  expect(recu).toMatch(/Risque/);
  expect(recu).not.toContain('Risque Livrable');
  for (const mot of ['Riverains', 'Petit Atelier du Bois', 'le bois du petit atelier', 'Prévenir les riverains']) expect(recu, mot).toContain(mot);
});

it('vers Claude et ChatGPT : la même règle', async () => {
  const { app, projectId } = await projet();
  await app.call('assistantReading.open', { app: 'claude', projectIds: [projectId], classes: ['project.long-text'], consent: true });
  const lu = await appelLecture(app, 'elements', { projet: projectId });
  expect(lu).toContain('Riverains');
  expect(lu).toMatch(/Appeler Personne \d+/);
  for (const nom of NOMS) expect(lu.toLowerCase(), nom).not.toContain(nom.toLowerCase());
});
