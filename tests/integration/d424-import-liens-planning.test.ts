/**
 * Import d'un planning avec ses liens entre tâches (D-424, constat DATA-N08 ; UC-06, UC-16), API réelle :
 * - aller-retour export XML de projet → import dans un projet neuf : les deux liens reviennent, type et décalage identiques ; réimport sans doublon ;
 * - planning de référence (`05-deux-types-de-lien.xml`) : huit liens de quatre types, dates du fichier cohérentes avec eux (aucun retard calculé) ;
 * - lien vers une tâche écartée, dépendance circulaire, type non géré, tâche absente : écartés et comptés, dans l'aperçu et dans le lot ;
 * - MPX : prédécesseurs lus du champ 70 (« 2SS+2d ») ;
 * - « Annuler le lot » retire les liens créés ; sans le réglage, aucun lien (comme avant).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { ImportSettings, ImportTarget } from '../../src/core/contracts/api/imports';
import type { Link } from '../../src/core/contracts/entities';
import { criticalPath } from '../../src/core/domain/critical-path';
import { MPX_NO_PREDECESSORS } from '../../src/core/imports/planning-links';
import { createWorkCalendar } from '../../src/core/domain/workdays';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Projet source', code: 'PS', methodKey: 'builtin.simple' })).id;
});
afterEach(() => env.cleanup());

const FIXTURES = join(__dirname, '..', 'fixtures', 'planning-ms-project');

/** Aperçu avec les correspondances d'un planning (nom, début, fin) et les liens demandés. */
async function previewOf(target: ImportTarget, path: string, extra: ImportSettings = {}) {
  const p0 = await app.call('imports.preview', { target, sourcePath: path, typeKey: 'action' });
  const mapping = p0.columns.map((c) => ({ Nom: 'title', Début: 'field:debut', Fin: 'field:echeance' })[c.header] ?? '');
  const settings: ImportSettings = { mapping, keepLinks: true, ...extra };
  const preview = await app.call('imports.preview', { target, sourcePath: path, typeKey: 'action', settings });
  return { preview, settings };
}

async function linksByTitle(pid: string): Promise<string[]> {
  const items = await app.call('items.list', { projectId: pid });
  const title = new Map(items.map((i) => [i.id, i.title]));
  const links: Link[] = await app.call('links.list', { projectId: pid, kind: 'depends_on' });
  return links.map((l) => `${title.get(l.fromId)} dépend de ${title.get(l.toId)} ${l.dependencyType ?? 'fs'} ${l.lagDays ?? 0}`).sort();
}

describe('aller-retour export → import (constat DATA-N08, essai p11)', () => {
  it('les liens reviennent avec leur type et leur décalage ; un second import ne crée aucun doublon', async () => {
    const action = (title: string, debut: string, echeance: string) => app.call('items.create', { projectId, typeKey: 'action', title, fields: { debut, echeance } });
    const a = await action('Cadrage été « spécial »', '2027-01-04', '2027-01-08');
    const b = await action('Conception', '2027-01-06', '2027-01-15');
    const c = await action('Réalisation', '2027-01-18', '2027-01-29');
    await action('Recette', '2027-02-01', '2027-02-05');
    await action('Formation', '2027-02-01', '2027-02-03');
    await action('Bilan', '2027-02-08', '2027-02-09');
    await app.call('links.create', { projectId, fromId: b.id, toId: a.id, kind: 'depends_on', dependencyType: 'ss', lagDays: 2 });
    await app.call('links.create', { projectId, fromId: c.id, toId: b.id, kind: 'depends_on' });
    const path = join(env.root, 'aller-retour.xml');
    const exported = await app.call('documents.exportProjectPlanXml', { projectId, viewKey: 'planning', targetPath: path });
    expect(exported.links).toBe(2);

    const target: ImportTarget = { newProject: { name: 'Projet repris', methodKey: 'builtin.simple' } };
    const { preview, settings } = await previewOf(target, path);
    expect(preview.problems).toEqual([]);
    expect(preview.links).toEqual({ created: 2, existing: 0, ignored: 0, adjusted: 0, details: [] });
    const batch = await app.call('imports.execute', { target, sourcePath: path, typeKey: 'action', settings, fingerprint: preview.fingerprint });
    expect(batch.links).toEqual({ created: 2, existing: 0, ignored: 0, adjusted: 0, details: [] });
    const newId = batch.projectId;
    expect(await linksByTitle(newId)).toEqual(['Conception dépend de Cadrage été « spécial » ss 2', 'Réalisation dépend de Conception fs 0']);
    expect(await linksByTitle(newId)).toEqual(await linksByTitle(projectId));
    // Historique du lot : le bilan des liens est dit.
    const events = await app.call('history.list', { projectId: newId });
    expect(JSON.stringify(events)).toContain('2 liens créés, 0 lien ignoré');

    // Second import du même fichier dans le projet repris : les tâches sont retrouvées, les liens déjà là ne sont pas recréés.
    const again = await previewOf({ projectId: newId }, path);
    expect(again.preview.rows.every((r) => r.status === 'unchanged')).toBe(true);
    expect(again.preview.links).toEqual({ created: 0, existing: 2, ignored: 0, adjusted: 0, details: [] });
    expect(await linksByTitle(newId)).toHaveLength(2);
  });
});

describe('planning de référence de Microsoft Project', () => {
  it('huit liens de quatre types recréés ; les dates du fichier les respectent (aucun retard au recalcul)', async () => {
    const path = join(FIXTURES, '05-deux-types-de-lien.xml');
    const { preview, settings } = await previewOf({ projectId }, path);
    expect(preview.links).toMatchObject({ created: 8, ignored: 0, adjusted: 0 });
    const batch = await app.call('imports.execute', { target: { projectId }, sourcePath: path, typeKey: 'action', settings, fingerprint: preview.fingerprint });
    expect(batch.links?.created).toBe(8);
    expect(await linksByTitle(projectId)).toEqual([
      'B dépend de A fs 0',
      'C dépend de B ss 1',
      'C dépend de F ff 0',
      'D dépend de B fs 0',
      'D dépend de C fs 0',
      'F dépend de A fs 1',
      'G (jalon) dépend de D fs 0',
      'G (jalon) dépend de F fs 0',
    ]);
    // Recalcul : chemin critique sur les dates et les liens importés ; Microsoft Project a placé les tâches, aucun lien n'est en retard.
    const items = await app.call('items.list', { projectId });
    const links: Link[] = await app.call('links.list', { projectId, kind: 'depends_on' });
    const r = criticalPath({
      calendar: createWorkCalendar({ weekdays: [1, 2, 3, 4, 5] }),
      tasks: items.map((i) => ({ id: i.id, start: String(i.fields['debut']), end: String(i.fields['echeance']), milestone: i.title.includes('jalon') })),
      links: links.map((l) => ({ pred: l.toId, succ: l.fromId, ...(l.dependencyType ? { type: l.dependencyType } : {}), ...(l.lagDays ? { lag: l.lagDays } : {}) })),
    });
    expect(r.status).toBe('ok');
    expect(r.lateLinks).toEqual([]);
    expect(r.excludedTasks).toEqual([]);
    expect(r.finish).toBe('2027-01-14');
    const title = new Map(items.map((i) => [i.id, i.title]));
    expect(r.tasks.filter((t) => t.critical).map((t) => title.get(t.id)).sort()).toEqual(['A', 'B', 'D', 'G (jalon)']); // C finit le mardi 12, D commence le jeudi 14 : un jour de marge.
  });

  it('« Annuler le lot » retire les liens créés', async () => {
    const path = join(FIXTURES, '05-deux-types-de-lien.xml');
    const { preview, settings } = await previewOf({ projectId }, path);
    const batch = await app.call('imports.execute', { target: { projectId }, sourcePath: path, typeKey: 'action', settings, fingerprint: preview.fingerprint });
    expect(await app.call('links.list', { projectId, kind: 'depends_on' })).toHaveLength(8);
    await app.call('imports.revert', { id: batch.id, reason: 'Essai' });
    expect(await app.call('links.list', { projectId, kind: 'depends_on' })).toEqual([]);
  });

  it('sans le réglage : aucun lien, aucun bilan (comme avant)', async () => {
    const path = join(FIXTURES, '05-deux-types-de-lien.xml');
    const { preview, settings } = await previewOf({ projectId }, path, { keepLinks: false });
    expect(preview.links).toBeUndefined();
    const batch = await app.call('imports.execute', { target: { projectId }, sourcePath: path, typeKey: 'action', settings, fingerprint: preview.fingerprint });
    expect(batch.links).toBeUndefined();
    expect(await app.call('links.list', { projectId, kind: 'depends_on' })).toEqual([]);
  });
});

const NS = 'http://schemas.microsoft.com/project';
const link = (uid: number, type = 1, lag = 0, format = 7) => `<PredecessorLink><PredecessorUID>${uid}</PredecessorUID><Type>${type}</Type><LinkLag>${lag}</LinkLag><LagFormat>${format}</LagFormat></PredecessorLink>`;
const task = (uid: number, name: string, links = '') =>
  `<Task><UID>${uid}</UID><ID>${uid}</ID><Name>${name}</Name><OutlineLevel>1</OutlineLevel><Start>2027-01-04T08:00:00</Start><Finish>2027-01-08T17:00:00</Finish>${links}</Task>`;

describe('liens écartés et comptés', () => {
  it('tâche écartée, tâche absente, dépendance circulaire, type non géré, décalage non lu ou arrondi', async () => {
    const xml =
      `<?xml version="1.0" encoding="UTF-8"?><Project xmlns="${NS}"><Name>cas.xml</Name><Tasks>` +
      task(1, 'Un') +
      task(2, 'Deux', link(1)) +
      task(3, 'Trois', link(2) + link(99)) + // 99 : absente du fichier
      task(4, 'Quatre', link(3, 7)) + // type 7 : non géré
      task(5, 'Cinq', link(4) + link(6)) + // 6 dépend de 5 : boucle
      task(6, 'Six', link(5) + link(1, 1, 2400)) + // 0,5 j arrondi à 1 j
      task(7, 'Sept', link(1, 1, 500, 20)) + // décalage en pourcentage : non lu
      task(8, 'Écartée') +
      task(9, 'Neuf', link(8)) +
      '</Tasks></Project>';
    const path = join(env.root, 'cas.xml');
    writeFileSync(path, xml);
    const first = await previewOf({ projectId }, path);
    const skip = first.preview.rows.find((r) => r.title === 'Écartée')!.index;
    const { preview, settings } = await previewOf({ projectId }, path, { decisions: { [String(skip)]: 'skip' } });
    expect(preview.problems).toEqual([]);
    // Créés : 2→1, 3→2, 5→4, 5→6 (ou 6→5 : le premier posé), 6→1, 7→1 ; écartés : 99, type 7, boucle, tâche écartée.
    expect(preview.links).toMatchObject({ created: 6, existing: 0, ignored: 4, adjusted: 2 });
    const details = preview.links!.details.join('\n');
    expect(details).toContain('la tâche 99 est absente du fichier lu');
    expect(details).toContain('type de lien non géré');
    expect(details).toContain('Dépendance circulaire');
    expect(details).toContain('la tâche 8 (ligne 8) n’est pas importée');
    expect(details).toContain('décalage de 0,5 j arrondi à 1 j');
    expect(details).toContain('décalage non repris');
    const batch = await app.call('imports.execute', { target: { projectId }, sourcePath: path, typeKey: 'action', settings, fingerprint: preview.fingerprint });
    // Même bilan après l'import.
    expect(batch.links).toEqual(preview.links);
    const titles = await linksByTitle(projectId);
    expect(titles).toHaveLength(6);
    expect(titles).toContain('Six dépend de Un fs 1');
    expect(titles).toContain('Sept dépend de Un fs 0');
  });

  it('MPX : prédécesseurs du champ 70, cités par le champ 90 « N° »', async () => {
    const mpx = [
      'MPX,Microsoft Project for Windows,4.0,ANSI',
      '12,1,0,8:00,/,:,am,pm,0,0',
      '30,Liens',
      '61,90,1,50,51,70',
      '70,1,Cadrer,04/01/27,08/01/27,',
      '70,2,Concevoir,06/01/27,15/01/27,1SS+2d',
      '70,3,Réaliser,18/01/27,29/01/27,"2,9"',
      '70,4,Recetter,01/02/27,05/02/27,3FD-1j',
      '',
    ].join('\r\n');
    const path = join(env.root, 'liens.mpx');
    writeFileSync(path, mpx, 'latin1');
    const { preview, settings } = await previewOf({ projectId }, path);
    expect(preview.problems).toEqual([]);
    expect(preview.links).toMatchObject({ created: 3, ignored: 1 });
    expect(preview.links!.details.join(' ')).toContain('la tâche 9 est absente du fichier lu');
    await app.call('imports.execute', { target: { projectId }, sourcePath: path, typeKey: 'action', settings, fingerprint: preview.fingerprint });
    expect(await linksByTitle(projectId)).toEqual(['Concevoir dépend de Cadrer ss 2', 'Recetter dépend de Réaliser fs -1', 'Réaliser dépend de Concevoir fs 0']);
  });
});

describe('relecture D-424', () => {
  const mpxOf = (fields: string, rows: string[]) => ['MPX,Microsoft Project for Windows,4.0,ANSI', '12,1,0,8:00,/,:,am,pm,0,0', `61,${fields}`, ...rows, ''].join('\r\n');

  it('MPX sans colonne de prédécesseurs : bilan « 0 lien » qui le dit', async () => {
    const path = join(env.root, 'sans-liens.mpx');
    writeFileSync(path, mpxOf('90,1,50,51', ['70,1,Cadrer,04/01/27,08/01/27', '70,2,Concevoir,06/01/27,15/01/27']), 'latin1');
    const { preview, settings } = await previewOf({ projectId }, path);
    expect(preview.problems).toEqual([]);
    expect(preview.links).toEqual({ created: 0, existing: 0, ignored: 0, adjusted: 0, details: [MPX_NO_PREDECESSORS] });
    const batch = await app.call('imports.execute', { target: { projectId }, sourcePath: path, typeKey: 'action', settings, fingerprint: preview.fingerprint });
    expect(batch.links).toEqual(preview.links);
  });

  it('boucle fermée par un lien déjà dans le projet : écartée par le contrôle en mémoire ; lien retiré à la main : recréé au réimport', async () => {
    // Une date change à chaque réimport (écrit avant D-461 : un réimport sans ligne à écrire était alors refusé ; voir d461-reimport-liens-seuls).
    const rows = (lastPred: string, end: string) => [`70,1,Cadrer,04/01/27,${end}/01/27,${lastPred}`, '70,2,Concevoir,06/01/27,15/01/27,1', '70,3,Réaliser,18/01/27,29/01/27,2'];
    const path = join(env.root, 'boucle.mpx');
    writeFileSync(path, mpxOf('90,1,50,51,70', rows('', '08')), 'latin1');
    const one = await previewOf({ projectId }, path);
    await app.call('imports.execute', { target: { projectId }, sourcePath: path, typeKey: 'action', settings: one.settings, fingerprint: one.preview.fingerprint });
    expect(await linksByTitle(projectId)).toEqual(['Concevoir dépend de Cadrer fs 0', 'Réaliser dépend de Concevoir fs 0']);

    // « Cadrer dépend de Réaliser » fermerait la boucle avec les deux liens du projet.
    writeFileSync(path, mpxOf('90,1,50,51,70', rows('3', '07')), 'latin1');
    const two = await previewOf({ projectId }, path);
    expect(two.preview.links).toMatchObject({ created: 0, existing: 2, ignored: 1 });
    expect(two.preview.links!.details.join(' ')).toContain('Dépendance circulaire');
    const batch = await app.call('imports.execute', { target: { projectId }, sourcePath: path, typeKey: 'action', settings: two.settings, fingerprint: two.preview.fingerprint });
    expect(batch.links).toEqual(two.preview.links);
    expect(await linksByTitle(projectId)).toHaveLength(2);

    // Un lien retiré à la main est recréé par le réimport suivant (le fichier le porte toujours).
    const [first] = (await app.call('links.list', { projectId, kind: 'depends_on' })) as Link[];
    await app.call('links.delete', { id: first!.id });
    await new Promise((r) => setTimeout(r, 5));
    writeFileSync(path, mpxOf('90,1,50,51,70', rows('', '06')), 'latin1');
    const three = await previewOf({ projectId }, path);
    expect(three.preview.links).toMatchObject({ created: 1, existing: 1, ignored: 0 });
    await app.call('imports.execute', { target: { projectId }, sourcePath: path, typeKey: 'action', settings: three.settings, fingerprint: three.preview.fingerprint });
    expect(await linksByTitle(projectId)).toEqual(['Concevoir dépend de Cadrer fs 0', 'Réaliser dépend de Concevoir fs 0']);
  });
});

it('fichiers de référence lisibles (garde de l’essai)', () => {
  expect(readFileSync(join(FIXTURES, '05-deux-types-de-lien.xml'), 'utf8')).toContain('PredecessorLink');
});
