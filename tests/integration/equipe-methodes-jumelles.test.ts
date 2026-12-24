/** Deux membres ont une méthode de même nom court et de même version, au contenu différent (D-532) : aucun champ ne disparaît, chez personne. */
import { cpSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { simpleMethod } from '../../src/core/methods/builtin';
import { writeDocx } from '../fixtures/documents/docx-builder';
import { admet, ana, env, equipeAssemblee, membre, ordinateur, profil, renomme, tour, type Ordinateur } from '../helpers/equipe-assemblee';

equipeAssemblee();

const CLE = 'user.atelier';
type Champ = MethodDefinition['objectTypes'][number]['fields'][number];
function atelier(...champs: Champ[]): MethodDefinition {
  const d = structuredClone(simpleMethod);
  d.objectTypes.find((t) => t.key === 'action')!.fields.push(...champs);
  return { ...d, key: CLE, version: '1.0.0', name: 'Atelier' };
}
const deAna = atelier({ key: 'lieu', label: 'Lieu', type: 'text' }, { key: 'salle', label: 'Salle', type: 'text' });
const deBo = atelier(
  {
    key: 'lieu',
    label: 'Lieu',
    type: 'enum',
    options: [
      { key: 'nord', label: 'Nord' },
      { key: 'sud', label: 'Sud' },
    ],
  },
  { key: 'quai', label: 'Quai', type: 'text' },
);
const ANA = { lieu: 'Rez-de-chaussée', salle: 'Salle 12' };
const BO = { lieu: 'nord', quai: 'Quai 7' };

const importe = (o: Ordinateur, definition: MethodDefinition) => o.call('methods.importDefinition', { definition });
async function projet(o: Ordinateur, code: string, fields: Record<string, string>): Promise<{ id: string; fiche: string }> {
  const { id } = await o.call('projects.create', { name: `Projet ${code}`, code, methodKey: CLE });
  return { id, fiche: (await o.call('items.create', { projectId: id, typeKey: 'action', title: 'À faire', fields })).id };
}
async function partage(de: Ordinateur, a: Ordinateur, projectId: string): Promise<void> {
  const memberId = (await membre(a)).id;
  await de.call('team.shareProject', { projectId, access: [{ memberId, access: { kind: 'profile', profileId: (await profil('Modification')).id } }] });
}
const champs = async (o: Ordinateur, id: string) => (await o.call('items.get', { id })).fields;
const methode = (o: Ordinateur, id: string) =>
  o.s.db.get<{ cle: string; nom: string }>(
    'SELECT m.method_key AS cle, m.name AS nom FROM projects p JOIN method_versions m ON m.method_key = p.method_key AND m.version = p.method_version WHERE p.id = ?',
    id,
  )!;
const deCote = (o: Ordinateur) => o.s.db.all('SELECT tbl, reason FROM team_aside');

it('la méthode de la personne qui entre garde son contenu et ses projets, sous un autre nom court', async () => {
  const bo = await ordinateur('Bo');
  await importe(bo, deBo);
  const prive = await projet(bo, 'PRIVE', BO);
  await importe(ana, deAna);
  await admet(ana, bo);
  const sien = await projet(ana, 'ANA', ANA);
  await partage(ana, bo, sien.id);
  await tour(ana, bo, ana, bo);

  expect(await champs(bo, prive.fiche)).toMatchObject(BO);
  expect(await champs(bo, sien.fiche)).toMatchObject(ANA);
  expect(methode(bo, sien.id)).toEqual({ cle: CLE, nom: 'Atelier' });
  expect(methode(bo, prive.id)).toEqual({ cle: expect.stringMatching(/^user\.atelier_[0-9a-f]{8}$/), nom: 'Atelier (autre contenu)' });
  expect(deCote(bo)).toEqual([]);
  // Privée, elle ne part pas ; partagée avec son projet, elle arrive entière.
  expect(ana.s.db.all("SELECT 1 FROM method_versions WHERE method_key LIKE 'user.atelier_%'")).toEqual([]);
  await partage(bo, ana, prive.id);
  await tour(bo, ana, bo);
  expect(await champs(ana, prive.fiche)).toMatchObject(BO);
  await renomme(ana, prive.fiche, 'Renommée');
  await renomme(bo, sien.fiche, 'Renommée');
  await tour(ana, bo, ana, bo);
  for (const o of [ana, bo]) {
    expect(await champs(o, prive.fiche)).toMatchObject(BO);
    expect(await champs(o, sien.fiche)).toMatchObject(ANA);
    expect((await o.call('team.review', {})).entries).toEqual([]);
  }
});

it.each(['ana', 'bo'])('publiées et partagées chacune de son côté, sans s’être vues : rien ne manque, quel que soit le premier (%s)', async (premier) => {
  const bo = await ordinateur('Bo');
  await admet(ana, bo, true);
  const faire = {
    ana: async () => (await importe(ana, deAna), projet(ana, 'ANA', ANA)),
    bo: async () => (await importe(bo, deBo), projet(bo, 'BO', BO)),
  };
  const sien = premier === 'ana' ? await faire.ana() : null;
  const autre = await faire.bo();
  const projetAna = sien ?? (await faire.ana());
  await partage(ana, bo, projetAna.id);
  await partage(bo, ana, autre.id);
  await tour(ana, bo, ana, bo, ana);
  for (const o of [ana, bo]) {
    expect(await champs(o, projetAna.fiche)).toMatchObject(ANA);
    expect(await champs(o, autre.fiche)).toMatchObject(BO);
    expect(deCote(o)).toEqual([]);
  }
  expect(methode(ana, projetAna.id)).toEqual(methode(bo, projetAna.id));
  expect(methode(ana, autre.id)).toEqual(methode(bo, autre.id));
  expect([methode(ana, projetAna.id).cle, methode(ana, autre.id).cle].filter((c) => c === CLE)).toHaveLength(1);
  // Seule la personne dont la méthode a changé de nom l'apprend, une fois.
  const second = methode(ana, projetAna.id).cle === CLE ? bo : ana;
  for (const o of [ana, bo]) {
    const messages = (await o.call('team.review', {})).entries.map((e) => e.message);
    expect(messages).toEqual(o === second ? [expect.stringContaining('La vôtre s’appelle maintenant « Atelier (autre contenu) »')] : []);
  }
});

it('un champ que la méthode du projet n’a plus est nommé avec sa valeur dans « À vérifier »', async () => {
  const bo = await ordinateur('Bo');
  await admet(ana, bo);
  await importe(ana, deAna);
  const p = await projet(ana, 'ANA', { lieu: 'Accueil' });
  await partage(ana, bo, p.id);
  await tour(ana, bo);
  const suite = structuredClone(deAna);
  const action = suite.objectTypes.find((t) => t.key === 'action')!;
  action.fields = action.fields.filter((f) => f.key !== 'salle');
  await importe(ana, { ...suite, version: '1.1.0' });
  await ana.call('projects.migrate', { id: p.id, rev: (await ana.call('projects.get', { id: p.id })).project.rev, toVersion: '1.1.0' });
  const fiche = await bo.call('items.get', { id: p.fiche });
  await bo.call('items.update', { id: p.fiche, rev: fiche.rev, fields: { salle: 'Salle 9' } });
  await tour(ana, bo, ana, bo);
  expect((await bo.call('team.review', {})).entries.map((e) => e.message)).toEqual([expect.stringContaining('Salle (« Salle 9 »)')]);
});

const rev = async (o: Ordinateur, id: string) => (await o.call('projects.get', { id })).project.rev;

it('le projet qui change de nom de méthode garde ses autres versions, le retour en arrière et les modèles de document', async () => {
  const bo = await ordinateur('Bo');
  await importe(bo, deBo);
  const [reste, monte] = [await projet(bo, 'RESTE', BO), await projet(bo, 'MONTE', BO)];
  await importe(bo, { ...deBo, version: '1.1.0' });
  await bo.call('projects.migrate', { id: monte.id, rev: await rev(bo, monte.id), toVersion: '1.1.0' });
  await bo.call('documents.importTemplate', {
    sourcePath: writeDocx(join(env.root, 'Note.docx')),
    name: 'Note',
    methodKey: CLE,
    typeKey: deBo.objectTypes.find((t) => t.traits?.includes('document'))!.key,
  });
  const modeles = async (projectId: string) => (await bo.call('documents.listTemplates', { projectId })).map((t) => t.name);
  const avant = await modeles(reste.id);
  expect(avant).toContain('Note');
  await importe(ana, deAna);
  await admet(ana, bo);

  expect(methode(bo, reste.id).nom).toBe('Atelier (autre contenu)');
  expect(await modeles(reste.id)).toEqual(avant);
  await bo.call('projects.migrate', { id: reste.id, rev: await rev(bo, reste.id), toVersion: '1.1.0' });
  const [montee] = await bo.call('projects.migrations', { id: monte.id });
  await bo.call('projects.revertMigration', { id: monte.id, migrationId: montee!.id, rev: await rev(bo, monte.id) });
  expect(methode(bo, monte.id).nom).toBe('Atelier (autre contenu)');
  for (const p of [reste, monte]) expect(await champs(bo, p.fiche)).toMatchObject(BO);
});

it.each([true, false])('le retour en arrière retrouve la méthode d’avant, même si l’autre sait tout lire (instantané ancien : %s)', async (ancien) => {
  const bo = await ordinateur('Bo');
  await importe(bo, deBo);
  const p = await projet(bo, 'BO', {});
  await importe(bo, { ...deBo, version: '1.1.0' });
  await bo.call('projects.migrate', { id: p.id, rev: await rev(bo, p.id), toVersion: '1.1.0' });
  if (ancien) bo.s.db.run("UPDATE project_migrations SET snapshot = json_remove(snapshot, '$.project.method_checksum')");
  await importe(ana, deAna);
  await admet(ana, bo);
  const [montee] = await bo.call('projects.migrations', { id: p.id });
  await bo.call('projects.revertMigration', { id: p.id, migrationId: montee!.id, rev: await rev(bo, p.id) });
  expect(methode(bo, p.id).nom).toBe('Atelier (autre contenu)');
});

it('une base restaurée avant l’arrivée de l’autre méthode ne perd aucun champ', async () => {
  const bo = await ordinateur('Bo');
  await admet(ana, bo, true);
  await importe(ana, deAna);
  await importe(bo, deBo);
  const p = await projet(bo, 'BO', BO);
  await partage(bo, ana, p.id);
  await bo.call('workspace.close');
  const copie = join(env.root, 'copie');
  cpSync(bo.espace, copie, { recursive: true });
  await bo.demarre(false);
  await renomme(bo, p.fiche, 'Après la copie');
  await bo.echange();
  await bo.call('workspace.close');
  rmSync(bo.espace, { recursive: true });
  cpSync(copie, bo.espace, { recursive: true });
  await bo.demarre(false);
  for (let i = 0; i < 4; i++) await tour(bo, ana);
  for (const o of [ana, bo]) expect(await champs(o, p.fiche)).toMatchObject(BO);
});

it('la personne qui dirige maintenant le projet le garde sur la bonne méthode', async () => {
  const [bo, cy] = [await ordinateur('Bo'), await ordinateur('Cy')];
  await admet(ana, bo, true);
  await admet(ana, cy, true);
  await tour(bo, cy, ana);
  await importe(ana, deAna);
  await importe(bo, deBo);
  const p = await projet(bo, 'BO', BO);
  await bo.call('team.shareProject', { projectId: p.id, access: [{ memberId: (await membre(cy)).id, access: { kind: 'owner' } }] });
  await tour(bo, cy);
  await cy.call('team.setAccess', { projectId: p.id, memberId: (await membre(bo)).id, access: { kind: 'profile', profileId: (await profil('Modification')).id } });
  await tour(cy, bo, cy, bo);
  for (let i = 0; i < 3; i++) await tour(ana, bo, cy);
  for (const o of [bo, cy]) expect(await champs(o, p.fiche)).toMatchObject(BO);
});
