/**
 * EC-45 (lot R6 du chantier R) : import de contacts vCard, de planification MPX et de XML de projet MSPDI par l'import
 * de projets (`imports.preview`, `imports.execute`), avec les mêmes correspondances, contrôles et traces que le CSV.
 * Les titres portent les marques de preuve de la matrice (`formats:vcf:*`, `formats:mpp:*`).
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { ImportSettings } from '../../src/core/contracts/api/imports';
import { encodeWindows1252 } from '../../src/core/imports';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
  projectId = (await app.call('projects.create', { name: 'Reprise', methodKey: 'exemple.simple_pilotage' })).id;
});
afterEach(() => env.cleanup());

const preview = (sourcePath: string, settings?: ImportSettings, typeKey = 'action') =>
  app.call('imports.preview', { target: { projectId }, sourcePath, typeKey, ...(settings ? { settings } : {}) });
const actions = async () => (await app.call('items.list', { projectId })).filter((i) => i.typeKey === 'action');

const VCF = [
  'BEGIN:VCARD',
  'VERSION:3.0',
  'FN:Gaëlle Çelik',
  'N:Çelik;Gaëlle;;;',
  'ORG:Société d’exemple',
  'EMAIL;TYPE=work:gaelle@example.org',
  'END:VCARD',
  'BEGIN:VCARD',
  'VERSION:2.1',
  'N;CHARSET=ISO-8859-1;ENCODING=QUOTED-PRINTABLE:Dupr=E9;Zo=EB',
  'EMAIL;INTERNET:zoe@example.org',
  'END:VCARD',
  '',
].join('\r\n');

const MPX = [
  'MPX,Microsoft Project for Windows,4.0,ANSI',
  '12,1,0,8:00,/,:,am,pm,0,0',
  '30,Refonte',
  '40,Nom,Initiales',
  '41,1,2',
  '50,Camille Martin,CM',
  '60,Nom,Début,Fin,Noms des ressources',
  '61,1,50,51,72',
  '70,Étude préalable,16/10/26 08:00,22/10/26 17:00,Camille Martin',
  '70,Recette,02/11/26,06/11/26,',
  '',
].join('\r\n');

const MSPDI = `<?xml version="1.0" encoding="UTF-8"?>
<Project xmlns="http://schemas.microsoft.com/project"><Name>refonte.xml</Name>
<Tasks><Task><UID>0</UID><ID>0</ID><Name>Refonte</Name></Task>
<Task><UID>1</UID><ID>1</ID><Name>Étude préalable</Name><Start>2026-10-16T08:00:00</Start><Finish>2026-10-22T17:00:00</Finish></Task>
<Task><UID>2</UID><ID>2</ID><Name>Recette</Name><Start>2026-11-02T08:00:00</Start><Finish>2026-11-06T17:00:00</Finish>
<PredecessorLink><PredecessorUID>1</PredecessorUID><Type>1</Type></PredecessorLink></Task></Tasks>
<Resources><Resource><UID>1</UID><ID>1</ID><Name>Camille Martin</Name></Resource></Resources>
<Assignments><Assignment><TaskUID>1</TaskUID><ResourceUID>1</ResourceUID></Assignment></Assignments></Project>`;

describe('formats d’import du lot R6 (EC-45)', () => {
  it('contacts vCard : aperçu sans écriture (formats:vcf:preview), import des fiches choisies (formats:vcf:import)', async () => {
    const path = join(env.root, 'contacts.vcf');
    writeFileSync(path, VCF);
    const before = (await actions()).length;
    const p = await preview(path);
    expect(p.source).toMatchObject({ format: 'vcf', encoding: 'utf-8', delimiter: null, sheets: [], dataRows: 2 });
    expect(p.columns.map((c) => c.header).slice(0, 4)).toEqual(['Nom complet', 'Nom', 'Prénom', 'Organisation']);
    expect((await actions()).length).toBe(before);
    // Correspondances choisies par l'humain : nom complet → titre, nom complet → responsable.
    const mapping = p.columns.map((c) => (c.header === 'Nom complet' ? 'title' : ''));
    const p2 = await preview(path, { mapping });
    expect(p2.rows.map((r) => r.title)).toEqual(['Gaëlle Çelik', 'Zoë Dupré']);
    expect(p2.problems).toEqual([]);
    const batch = await app.call('imports.execute', { target: { projectId }, sourcePath: path, typeKey: 'action', fingerprint: p2.fingerprint, settings: { mapping } });
    expect(batch.counts).toMatchObject({ created: 2, error: 0 });
    expect((await actions()).map((i) => i.title).sort()).toEqual(['Gaëlle Çelik', 'Zoë Dupré']);
  });

  it('planification MPX : tâches et ressources lues (formats:mpp:preview), tâches importées avec leurs dates (formats:mpp:import)', async () => {
    const path = join(env.root, 'planning.mpx');
    writeFileSync(path, encodeWindows1252(MPX));
    const p = await preview(path);
    expect(p.source).toMatchObject({ format: 'mpx', encoding: 'windows-1252', sheets: ['Tâches', 'Ressources'], sheet: 'Tâches', dataRows: 2 });
    const mapping = p.columns.map((c) => ({ Nom: 'title', Début: 'field:debut', Fin: 'field:echeance', 'Noms des ressources': 'field:responsable' })[c.header] ?? '');
    const p2 = await preview(path, { mapping });
    expect(p2.problems).toEqual([]);
    const batch = await app.call('imports.execute', { target: { projectId }, sourcePath: path, typeKey: 'action', fingerprint: p2.fingerprint, settings: { mapping } });
    expect(batch.counts).toMatchObject({ created: 2, error: 0 });
    const etude = (await actions()).find((i) => i.title === 'Étude préalable')!;
    expect(etude.fields).toMatchObject({ debut: '2026-10-16', echeance: '2026-10-22', responsable: 'Camille Martin' });
    // Table des ressources choisie comme une feuille.
    const r = await preview(path, { sheet: 'Ressources' });
    expect(r.source.sheet).toBe('Ressources');
    expect(r.rows.map((x) => x.cells[0]?.raw)).toEqual(['Camille Martin']);
    // Table inconnue : problème bloquant.
    expect((await preview(path, { sheet: 'Autre' })).problems).toContainEqual(expect.stringContaining('Table inconnue'));
  });

  it('XML de projet MSPDI reconnu à son contenu (formats:mpp:preview) et importé (formats:mpp:import)', async () => {
    const path = join(env.root, 'projet.xml');
    writeFileSync(path, MSPDI);
    const p = await preview(path);
    expect(p.source).toMatchObject({ format: 'mspdi', sheets: ['Tâches', 'Ressources'], sheet: 'Tâches', dataRows: 2 });
    const mapping = p.columns.map((c) => ({ Nom: 'title', Début: 'field:debut', Fin: 'field:echeance' })[c.header] ?? '');
    const p2 = await preview(path, { mapping });
    const batch = await app.call('imports.execute', { target: { projectId }, sourcePath: path, typeKey: 'action', fingerprint: p2.fingerprint, settings: { mapping } });
    expect(batch.counts).toMatchObject({ created: 2, error: 0 });
    expect((await actions()).find((i) => i.title === 'Recette')!.fields).toMatchObject({ debut: '2026-11-02', echeance: '2026-11-06' });
  });

  it('fichier illisible ou vide : problème bloquant, rien n’est écrit', async () => {
    const cut = join(env.root, 'tronque.xml');
    writeFileSync(cut, MSPDI.slice(0, 200));
    const pc = await preview(cut);
    // Message fatal une seule fois (MC11-R-5).
    expect(pc.problems.filter((m) => m.startsWith('XML de projet illisible'))).toHaveLength(1);
    const bad = join(env.root, 'faux.mpx');
    writeFileSync(bad, 'pas un fichier MPX');
    expect((await preview(bad)).problems).toContainEqual(expect.stringContaining('en-tête MPX'));
    const empty = join(env.root, 'vide.vcf');
    writeFileSync(empty, 'rien');
    expect((await preview(empty)).problems).toContainEqual(expect.stringContaining('Aucune fiche'));
  });

  it('MC14-R-1 : planning de 20 000 tâches refusé vite, sans construire toute la table ; table trop large signalée', async () => {
    const many = join(env.root, 'gros.mpx');
    writeFileSync(many, ['MPX,Outil,4.0,ANSI', '61,1,2', ...Array.from({ length: 20_000 }, (_, i) => `70,Tâche ${i},x`), ''].join('\r\n'));
    const t0 = performance.now();
    const p = await preview(many);
    expect(performance.now() - t0).toBeLessThan(3_000);
    expect(p.problems).toEqual([expect.stringContaining('plus de 5\u202f000 lignes')]);
    expect(p.rows).toEqual([]);
    const wide = join(env.root, 'large.mpx');
    writeFileSync(wide, ['MPX,Outil,4.0,ANSI', `61,${Array.from({ length: 2_000 }, (_, i) => i + 1).join(',')}`, '70,Tâche', ''].join('\r\n'));
    expect((await preview(wide)).problems).toContainEqual(expect.stringContaining('seuls les 500 premiers'));
  });

  it('MC15-R-3 : note de 12 000 caractères importée (limite d’un texte long : 100 000) ; au-delà, refus au message exact', async () => {
    const lines = ['MPX,Outil,4.0,ANSI', '61,1,2', ...Array.from({ length: 400 }, (_, i) => `70,Tâche ${i},x`), ''];
    lines.splice(4, 0, '71,' + 'n'.repeat(12_000));
    const ok = join(env.root, 'note-longue.mpx');
    writeFileSync(ok, lines.join('\r\n'));
    const mapping = ['title', '', '']; // Nom, WBS, Notes
    const p = await preview(ok, { mapping });
    expect(p.problems).toEqual([]);
    const batch = await app.call('imports.execute', { target: { projectId }, sourcePath: ok, typeKey: 'action', fingerprint: p.fingerprint, settings: { mapping } });
    expect(batch.counts).toMatchObject({ created: 400, error: 0 });
    const tooLong = join(env.root, 'note-trop-longue.mpx');
    lines[4] = '71,' + 'n'.repeat(120_000);
    writeFileSync(tooLong, lines.join('\r\n'));
    expect((await preview(tooLong, { mapping })).problems).toContainEqual(
      expect.stringContaining('valeur de 120000 caractères, au-delà de la limite de 100000 caractères d’un texte'),
    );
  });

  it('MC15-R-6 : aperçu d’un MPX de 20 000 lignes × 100 champs remplis refusé « plus de 5000 lignes » (lecture arrêtée à 5 001)', async () => {
    const fields = Array.from({ length: 100 }, (_, i) => i + 1).join(',');
    const row = Array.from({ length: 100 }, () => 'v').join(',');
    const big = join(env.root, 'large-et-long.mpx');
    writeFileSync(big, ['MPX,Outil,4.0,ANSI', `61,${fields}`, ...Array.from({ length: 20_000 }, () => `70,${row}`), ''].join('\r\n'));
    const p = await preview(big);
    expect(p.problems).toEqual([expect.stringContaining('plus de 5\u202f000 lignes')]);
    // La lecture s'arrête une ligne après la limite (mutation RM8 : lecture jusqu'à 20 000 lignes).
    expect(p.problems[0]).toContain('lecture arrêtée après 5\u202f001 lignes');
  });
});
