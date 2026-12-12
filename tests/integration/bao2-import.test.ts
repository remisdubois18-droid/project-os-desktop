/**
 * BAO-2 (D-259), étape 4 — import d'un planning qui garde la hiérarchie (UC-06, UC-16, UC-42). XML de projet et MPX réels
 * (`tests/fixtures/bao2/`) : aperçu (« sous la ligne N » avant toute écriture), exécution, saut de niveau, ligne ignorée,
 * parent rapproché d'un élément existant, réglage absent = import à plat comme avant, annulation du lot. (Les essais du
 * rejeu sur un autre poste ont été retirés avec le mode équipe, D-313.)
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ImportService } from '../../src/backend/modules/imports/service';
import type { ImportSettings } from '../../src/core/contracts/api/imports';
import type { Item } from '../../src/core/contracts/entities';
import { testEnv, type TestEnv } from '../helpers/backend';

const FIXTURES = join(__dirname, '..', 'fixtures', 'bao2');
let env: TestEnv;
afterEach(() => env?.cleanup());

async function single() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  const projectId = (await app.call('projects.create', { name: 'Reprise', methodKey: 'builtin.simple' })).id;
  return { app, projectId };
}
const copy = (name: string): string => {
  const path = join(env.root, name);
  writeFileSync(path, readFileSync(join(FIXTURES, name)));
  return path;
};
const mappingOf = (headers: string[]) => headers.map((h) => ({ Nom: 'title', Début: 'field:debut', Fin: 'field:echeance' })[h] ?? '');
/** Parent de chaque élément, par titres. */
const tree = (list: Item[]) => {
  const byId = new Map(list.map((i) => [i.id, i]));
  return Object.fromEntries(list.filter((i) => !i.deletedAt).map((i) => [i.title, i.parentId ? (byId.get(i.parentId)?.title ?? '?') : null]));
};

describe('BAO-2 — import qui garde la hiérarchie (un poste)', () => {
  it('XML de projet : aperçu « sous la ligne N », saut de niveau averti, exécution, arbre gardé', async () => {
    const { app, projectId } = await single();
    const path = copy('decoupage.xml');
    const p0 = await app.call('imports.preview', { target: { projectId }, sourcePath: path, typeKey: 'action' });
    expect(p0.source.format).toBe('mspdi');
    const settings: ImportSettings = { mapping: mappingOf(p0.columns.map((c) => c.header)), keepHierarchy: true };
    const p = await app.call('imports.preview', { target: { projectId }, sourcePath: path, typeKey: 'action', settings });
    expect(p.problems).toEqual([]);
    const line = (title: string) => p.rows.find((r) => r.title === title)!.line;
    const under = Object.fromEntries(p.rows.map((r) => [r.title, r.parentLine ?? null]));
    expect(under).toEqual({
      'Lot conception': null,
      Cadrer: line('Lot conception'),
      Maquetter: line('Lot conception'),
      'Atelier utilisateurs': line('Maquetter'),
      'Lot réalisation': null,
      Développer: line('Lot réalisation'),
      Recetter: line('Lot réalisation'),
    });
    expect(p.rows.find((r) => r.title === 'Développer')!.warnings).toContain(`Niveau 3 après un niveau 1 : rattachée à la ligne ${line('Lot réalisation')}.`);
    expect(await app.call('items.list', { projectId })).toEqual([]); // rien d'écrit avant l'exécution
    const batch = await app.call('imports.execute', { target: { projectId }, sourcePath: path, typeKey: 'action', settings, fingerprint: p.fingerprint });
    expect(batch.counts).toMatchObject({ created: 7, error: 0 });
    expect(tree(await app.call('items.list', { projectId }))).toEqual({
      'Lot conception': null,
      Cadrer: 'Lot conception',
      Maquetter: 'Lot conception',
      'Atelier utilisateurs': 'Maquetter',
      'Lot réalisation': null,
      Développer: 'Lot réalisation',
      Recetter: 'Lot réalisation',
    });
    // « Annuler le lot » retire aussi les sous-éléments créés.
    await app.call('imports.revert', { id: batch.id, reason: 'Essai BAO-2' });
    expect(await app.call('items.list', { projectId })).toEqual([]);
  });

  it('réglage absent ou faux : à plat, comme avant ; l’empreinte de l’aperçu ne change qu’avec le réglage', async () => {
    const { app, projectId } = await single();
    const path = copy('decoupage.xml');
    const p0 = await app.call('imports.preview', { target: { projectId }, sourcePath: path, typeKey: 'action' });
    const mapping = mappingOf(p0.columns.map((c) => c.header));
    const flat = await app.call('imports.preview', { target: { projectId }, sourcePath: path, typeKey: 'action', settings: { mapping } });
    const off = await app.call('imports.preview', { target: { projectId }, sourcePath: path, typeKey: 'action', settings: { mapping, keepHierarchy: false } });
    const on = await app.call('imports.preview', { target: { projectId }, sourcePath: path, typeKey: 'action', settings: { mapping, keepHierarchy: true } });
    expect(flat.rows.every((r) => !('parentLine' in r))).toBe(true);
    expect(off.rows).toEqual(flat.rows);
    expect(on.fingerprint).not.toBe(flat.fingerprint);
    await app.call('imports.execute', { target: { projectId }, sourcePath: path, typeKey: 'action', settings: { mapping }, fingerprint: flat.fingerprint });
    const list = await app.call('items.list', { projectId });
    expect(list).toHaveLength(7);
    expect(list.some((i) => 'parentId' in i)).toBe(false);
  });

  it('ligne ignorée : son enfant est rattaché à l’ancêtre importé le plus proche, avec un avertissement', async () => {
    const { app, projectId } = await single();
    const path = copy('decoupage.xml');
    const p0 = await app.call('imports.preview', { target: { projectId }, sourcePath: path, typeKey: 'action' });
    const maquetter = p0.rows.find((r) => r.cells.some((c) => c.raw === 'Maquetter'))!.index;
    const settings: ImportSettings = { mapping: mappingOf(p0.columns.map((c) => c.header)), keepHierarchy: true, decisions: { [String(maquetter)]: 'skip' } };
    const p = await app.call('imports.preview', { target: { projectId }, sourcePath: path, typeKey: 'action', settings });
    const atelier = p.rows.find((r) => r.title === 'Atelier utilisateurs')!;
    const lot = p.rows.find((r) => r.title === 'Lot conception')!;
    const skipped = p.rows.find((r) => r.index === maquetter)!;
    expect(atelier.parentLine).toBe(lot.line);
    expect(atelier.warnings).toContain(`La ligne ${skipped.line} (parent) n’est pas importée : rattachée à la ligne ${lot.line}.`);
    await app.call('imports.execute', { target: { projectId }, sourcePath: path, typeKey: 'action', settings, fingerprint: p.fingerprint });
    expect(tree(await app.call('items.list', { projectId }))['Atelier utilisateurs']).toBe('Lot conception');
  });

  it('parent rapproché d’un élément existant : l’élément existant devient le parent ; il garde son propre parent (limite écrite)', async () => {
    const { app, projectId } = await single();
    const racine = await app.call('items.create', { projectId, typeKey: 'action', title: 'Programme' });
    const lot = await app.call('items.create', { projectId, typeKey: 'action', title: 'Lot conception', parentId: racine.id });
    const path = copy('decoupage.xml');
    const p0 = await app.call('imports.preview', { target: { projectId }, sourcePath: path, typeKey: 'action' });
    const settings: ImportSettings = { mapping: mappingOf(p0.columns.map((c) => c.header)), keepHierarchy: true };
    const p = await app.call('imports.preview', { target: { projectId }, sourcePath: path, typeKey: 'action', settings });
    expect(p.rows.find((r) => r.title === 'Lot conception')).toMatchObject({ match: { itemId: lot.id } });
    await app.call('imports.execute', { target: { projectId }, sourcePath: path, typeKey: 'action', settings, fingerprint: p.fingerprint });
    const after = await app.call('items.list', { projectId });
    expect(after.filter((i) => i.title === 'Lot conception')).toHaveLength(1);
    expect(tree(after)).toMatchObject({ 'Lot conception': 'Programme', Cadrer: 'Lot conception', Maquetter: 'Lot conception' });
  });

  it('relance 1 — parent en erreur à la simulation : l’enfant ne garde pas « sous la ligne N » ; jamais créé à la racine en silence', async () => {
    const { app, projectId } = await single();
    // Chaîne existante de 10 niveaux : L10 est au 10ᵉ niveau.
    let parentId: string | undefined;
    for (let k = 1; k <= 10; k++) parentId = (await app.call('items.create', { projectId, typeKey: 'action', title: `L${k}`, ...(parentId ? { parentId } : {}) })).id;
    const csvPath = join(env.root, 'profond.csv');
    writeFileSync(csvPath, 'Titre;Niveau hiérarchique\nL10;1\nP;2\nC;3\n', 'utf8');
    const settings: ImportSettings = { mapping: ['title', ''], keepHierarchy: true };
    const p = await app.call('imports.preview', { target: { projectId }, sourcePath: csvPath, typeKey: 'action', settings });
    const byTitle = Object.fromEntries(p.rows.map((r) => [r.title, r]));
    // P (11ᵉ niveau) est refusé par le noyau à la simulation ; C est rattaché à L10 (avertissement), donc refusé lui aussi.
    expect(byTitle.P!.status).toBe('error');
    expect(byTitle.C!.status).toBe('error');
    expect(byTitle.C!.parentLine).toBeUndefined();
    expect(byTitle.C!.warnings).toContain(`La ligne ${byTitle.P!.line} (parent) n’est pas importée : rattachée à la ligne ${byTitle.L10!.line}.`);
    // Plus rien à créer : l'exécution est refusée entière, rien n'est écrit (avant la relance : C créé à la racine).
    await expect(app.call('imports.execute', { target: { projectId }, sourcePath: csvPath, typeKey: 'action', settings, fingerprint: p.fingerprint })).rejects.toThrow('Aucune ligne à importer');
    expect((await app.call('items.list', { projectId })).map((i) => i.title)).not.toContain('C');
  });

  it('relance 2 — avertissements du noyau : ceux du dernier tour de simulation, pas du premier', async () => {
    const { app, projectId } = await single();
    let parentId: string | undefined;
    for (let k = 1; k <= 10; k++) parentId = (await app.call('items.create', { projectId, typeKey: 'action', title: `L${k}`, ...(parentId ? { parentId } : {}) })).id;
    const csvPath = join(env.root, 'profond-etat.csv');
    // C est « en cours » sans responsable : alerte de la méthode au 1er tour (C créé à la racine, P refusé), refus au 2e (sous L10).
    writeFileSync(csvPath, 'Titre;Niveau hiérarchique;État\nL10;1;\nP;2;\nC;3;En cours\nD;1;En cours\n', 'utf8');
    const settings: ImportSettings = { mapping: ['title', '', 'state'], keepHierarchy: true };
    const p = await app.call('imports.preview', { target: { projectId }, sourcePath: csvPath, typeKey: 'action', settings });
    const byTitle = Object.fromEntries(p.rows.map((r) => [r.title, r]));
    const alert = 'Alerte de la méthode : Une action en cours ou bloquée devrait avoir un responsable.';
    expect(byTitle.D!.warnings).toEqual([alert]); // ligne saine : l'alerte reste, une seule fois
    expect(byTitle.C!.status).toBe('error');
    expect(byTitle.C!.warnings).not.toContain(alert);
  });

  it('relance 2 — parent rapproché supprimé entre l’aperçu et l’exécution locale : refus clair, rien écrit', async () => {
    const { app, projectId } = await single();
    // « Lot conception » existe déjà avec les dates du fichier : la ligne est « inchangée » et l'enfant est rangé sous lui.
    const lot = await app.call('items.create', { projectId, typeKey: 'action', title: 'Lot conception', fields: { debut: '2031-10-13', echeance: '2031-10-24' } });
    const path = copy('decoupage.xml');
    const p0 = await app.call('imports.preview', { target: { projectId }, sourcePath: path, typeKey: 'action' });
    const settings: ImportSettings = { mapping: mappingOf(p0.columns.map((c) => c.header)), keepHierarchy: true };
    const p = await app.call('imports.preview', { target: { projectId }, sourcePath: path, typeKey: 'action', settings });
    const lotRow = p.rows.find((r) => r.title === 'Lot conception')!;
    const cadrer = p.rows.find((r) => r.title === 'Cadrer')!;
    expect(lotRow.status).toBe('unchanged');
    expect(cadrer.parentLine).toBe(lotRow.line);
    // Suppression glissée juste après l'analyse de l'exécution (seule fenêtre où l'empreinte ne la voit plus).
    const original = (ImportService.prototype as unknown as { analyse: (...a: unknown[]) => unknown }).analyse;
    const spy = vi.spyOn(ImportService.prototype as unknown as { analyse: (...a: unknown[]) => unknown }, 'analyse').mockImplementation(function (this: { s: { db: { run(sql: string, ...a: unknown[]): unknown } } }, ...args: unknown[]) {
      const out = original.apply(this, args);
      this.s.db.run('UPDATE items SET deleted_at = ? WHERE id = ?', '2031-01-01T00:00:00.000Z', lot.id);
      return out;
    });
    try {
      await expect(app.call('imports.execute', { target: { projectId }, sourcePath: path, typeKey: 'action', settings, fingerprint: p.fingerprint })).rejects.toThrow(
        `La ligne ${cadrer.line} ne peut plus être importée : son parent ${lot.ref} (ligne ${lotRow.line}) a été supprimé depuis l’aperçu. Rien n’a été importé : relancez l’aperçu.`,
      );
    } finally {
      spy.mockRestore();
    }
    expect((await app.call('items.list', { projectId })).map((i) => i.title)).not.toContain('Cadrer');
  });

  it('MPX : même hiérarchie par la colonne « Niveau hiérarchique »', async () => {
    const { app, projectId } = await single();
    const path = copy('decoupage.mpx');
    const p0 = await app.call('imports.preview', { target: { projectId }, sourcePath: path, typeKey: 'action' });
    expect(p0.source.format).toBe('mpx');
    expect(p0.columns.map((c) => c.header)).toContain('Niveau hiérarchique');
    const settings: ImportSettings = { mapping: mappingOf(p0.columns.map((c) => c.header)), keepHierarchy: true };
    const p = await app.call('imports.preview', { target: { projectId }, sourcePath: path, typeKey: 'action', settings });
    await app.call('imports.execute', { target: { projectId }, sourcePath: path, typeKey: 'action', settings, fingerprint: p.fingerprint });
    expect(tree(await app.call('items.list', { projectId }))).toEqual({
      'Lot conception': null,
      Cadrer: 'Lot conception',
      Maquetter: 'Lot conception',
      'Atelier utilisateurs': 'Maquetter',
      'Lot realisation': null,
      Recetter: 'Lot realisation',
    });
  });
});
