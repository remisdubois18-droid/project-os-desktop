/** Modèle de document choisi pour un livrable d'une méthode : le même chez toute l'équipe (D-618). */
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { writeDocx } from '../fixtures/documents/docx-builder';
import { admet, ana, env, equipeAssemblee, membre, ordinateur, profil, projetPartage, tour, type Ordinateur } from '../helpers/equipe-assemblee';
import { methodeV2, modelePublie, NOTE_METHOD_KEY } from '../helpers/sm19-modeles';

equipeAssemblee();

const choisit = (o: Ordinateur, templateId: string | null) => o.call('documents.setDeliverableTemplate', { methodKey: NOTE_METHOD_KEY, deliverableId: 'doc_note', templateId });
const choix = (o: Ordinateur) => o.s.db.get<{ id: string }>('SELECT template_id AS id FROM document_template_links WHERE method_key = ? AND deliverable_id = ?', NOTE_METHOD_KEY, 'doc_note')?.id ?? null;
const modele = async (o: Ordinateur, name: string): Promise<string> =>
  (await o.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, `${name}.docx`)), name, methodKey: NOTE_METHOD_KEY, typeKey: 'note' })).id;

it('le modèle choisi par Ana arrive chez Bo ; Bo en choisit un autre, le retire et le remet ; en Lecture, le choix est refusé', async () => {
  await ana.call('methods.importDefinition', { definition: methodeV2() });
  const { bo, projet } = await projetPartage();
  const cy = await ordinateur('Cy');
  await admet(ana, cy);
  await ana.call('team.setAccess', { projectId: projet, memberId: (await membre(cy)).id, access: { kind: 'profile', profileId: (await profil('Lecture')).id } });

  const premier = await modele(ana, 'Note courte');
  await choisit(ana, premier);
  await tour(ana, bo, cy);
  expect([choix(bo), choix(cy)]).toEqual([premier, premier]);

  // Le choix se change, se retire, puis se remet : la même ligne revient, écrite par une personne qui n'est pas administratrice.
  const second = await modele(bo, 'Note longue');
  for (const voulu of [second, null, second]) {
    await choisit(bo, voulu);
    await tour(bo, ana, cy);
    expect([choix(ana), choix(cy)]).toEqual([voulu, voulu]);
  }

  await expect(choisit(cy, premier)).rejects.toMatchObject({ code: 'FORBIDDEN' });
  expect(choix(cy)).toBe(second);
}, 120_000);

it('deux choix faits en même temps : le même chez les deux, et « À vérifier » le montre', async () => {
  await ana.call('methods.importDefinition', { definition: methodeV2() });
  const { bo } = await projetPartage();
  const [court, long] = [(await modelePublie(ana.app, env.root, { name: 'Note courte', file: 'courte.docx' })).id, (await modelePublie(ana.app, env.root, { name: 'Note longue', file: 'longue.docx' })).id];
  await tour(ana, bo);
  await choisit(ana, court);
  await choisit(bo, long);
  await tour(ana, bo, ana, bo);
  expect(choix(ana)).toBe(choix(bo));
  expect([court, long]).toContain(choix(ana));
  const [vue] = (await bo.call('team.review', {})).entries;
  // L'écran nomme le livrable et les deux modèles, jamais un identifiant.
  expect(vue).toMatchObject({ kind: 'value', subject: 'Modèle choisi pour un livrable « Note de lancement »', field: 'Modèle' });
  expect([vue!.shown!.text, vue!.others[0]!.text].sort()).toEqual(['Note courte', 'Note longue']);
  const autre = vue!.others[0]!;
  await bo.call('team.settleReview', { id: vue!.id, mark: vue!.mark, choice: { kind: 'other', key: autre.key } });
  await tour(bo, ana, bo);
  expect([choix(ana), choix(bo)]).toEqual([vue!.shown!.text === 'Note courte' ? long : court, choix(ana)]);
  expect((await ana.call('team.review', {})).entries).toEqual([]);
}, 120_000);

it('un modèle abandonné par Ana pendant que Bo le choisit : il part partout, avec ce choix', async () => {
  await ana.call('methods.importDefinition', { definition: methodeV2() });
  const { bo } = await projetPartage();
  const cy = await ordinateur('Cy');
  await admet(ana, cy);
  const id = await modele(ana, 'Note courte');
  // Un brouillon ne part qu'avec ce qui le cite (D-660).
  await choisit(ana, id);
  await tour(ana, bo, cy);
  await choisit(bo, null);
  const version = ana.s.db.get<{ id: string }>('SELECT id FROM document_template_versions WHERE template_id = ?', id)!.id;
  await ana.call('documents.discardTemplateDraft', { versionId: version });
  await choisit(bo, id);
  for (let n = 0; n < 3; n++) await tour(ana, bo, cy);
  const etat = (o: Ordinateur) => ({ choix: choix(o), modeles: o.s.db.all('SELECT id FROM document_templates WHERE id = ?', id) });
  for (const o of [ana, bo, cy]) expect(etat(o)).toEqual({ choix: null, modeles: [] });
}, 120_000);
