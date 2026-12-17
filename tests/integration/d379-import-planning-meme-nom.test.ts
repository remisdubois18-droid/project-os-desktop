/**
 * D-379 (audit du 16/12/2026, DATA-N09, chantier C4) — import d'un planning où deux tâches portent le même nom.
 *
 * Reprise de la preuve p11 de l'audit : planning de six tâches dont deux « Essais » → XML de Microsoft Project → nouveau
 * projet : six tâches sur six (les deux « Essais » gardées, avec l'avertissement) ; réimport du même fichier : six lignes
 * « inchangé » ; un fichier où un titre a changé met à jour la tâche au lieu d'en créer une autre ; un autre planning qui
 * réutilise les mêmes identifiants n'est pas rapproché par eux.
 */
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { ImportSettings } from '../../src/core/contracts/api/imports';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

describe('D-379 : planning importé, tâches de même nom', () => {
  it('six tâches sur six, réimport inchangé, titre changé mis à jour, autre fichier non rapproché par ses numéros', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Échanges', password: 'essai-chiffrement', rememberOnStation: true });
    const src = (await app.call('projects.create', { name: 'Source', code: 'SRC', methodKey: 'builtin.simple' })).id;
    const action = (title: string, debut: string, echeance: string, parentId?: string) =>
      app.call('items.create', { projectId: src, typeKey: 'action', title, fields: { debut, echeance }, ...(parentId ? { parentId } : {}) });
    await action('Étude préalable', '2026-11-02', '2026-11-06');
    await action('Câblage', '2026-11-09', '2026-11-13');
    const lot = await action('Lot n° 2 : réception', '2027-02-01', '2027-02-12');
    await action('Essais', '2027-02-01', '2027-02-05', lot.id);
    await action('Recette', '2027-02-08', '2027-02-12', lot.id);
    await action('Essais', '2027-03-01', '2027-03-05'); // même titre qu'une autre tâche

    const xml = join(env.root, 'planning.xml');
    await app.call('documents.exportProjectPlanXml', { projectId: src, viewKey: 'planning', targetPath: xml });
    const dst = (await app.call('projects.create', { name: 'Destination', code: 'DST', methodKey: 'builtin.simple' })).id;
    const settingsFor = async (path: string): Promise<ImportSettings> => {
      const p0 = await app.call('imports.preview', { target: { projectId: dst }, sourcePath: path, typeKey: 'action' });
      const mapping = p0.columns.map((col) => ({ Nom: 'title', Début: 'field:debut', Fin: 'field:echeance' })[col.header] ?? '');
      return { mapping, keepHierarchy: true };
    };
    const settings = await settingsFor(xml);
    const p1 = await app.call('imports.preview', { target: { projectId: dst }, sourcePath: xml, typeKey: 'action', settings });
    expect(p1.counts).toMatchObject({ create: 6, skip: 0 });
    const second = p1.rows.filter((r) => r.title === 'Essais')[1]!;
    expect(second.status).toBe('create');
    expect(second.warnings.join(' ')).toMatch(/Même titre que la ligne \d+, avec un autre identifiant/);
    await app.call('imports.execute', { target: { projectId: dst }, sourcePath: xml, typeKey: 'action', settings, fingerprint: p1.fingerprint });
    const items = await app.call('items.list', { projectId: dst });
    expect(items).toHaveLength(6);
    expect(items.filter((i) => i.title === 'Essais').map((i) => (i.fields as Record<string, unknown>).debut).sort()).toEqual(['2027-02-01', '2027-03-01']);

    // Réimport du même fichier : rien à créer, six lignes inchangées.
    const p2 = await app.call('imports.preview', { target: { projectId: dst }, sourcePath: xml, typeKey: 'action', settings });
    expect(p2.counts).toMatchObject({ create: 0, update: 0, unchanged: 6, skip: 0 });

    // Même fichier, un titre changé : la tâche est mise à jour, pas créée une seconde fois.
    const renamed = join(env.root, 'planning-v2.xml');
    writeFileSync(renamed, readFileSync(xml, 'utf8').replace('<Name>Câblage</Name>', '<Name>Câblage du bâtiment B</Name>'));
    // Même nom de fichier que le premier (provenance) : copie à la place de l'original.
    copyFileSync(renamed, xml);
    const p3 = await app.call('imports.preview', { target: { projectId: dst }, sourcePath: xml, typeKey: 'action', settings });
    expect(p3.counts).toMatchObject({ create: 0, update: 1, unchanged: 5 });
    expect(p3.rows.find((r) => r.status === 'update')!.title).toBe('Câblage du bâtiment B');

    // Un autre planning (autre fichier) qui réutilise les mêmes identifiants : jamais rapproché par eux.
    const other = join(env.root, 'autre-planning.xml');
    writeFileSync(other, readFileSync(xml, 'utf8').replace('<Name>Câblage du bâtiment B</Name>', '<Name>Tâche sans rapport</Name>'));
    const p4 = await app.call('imports.preview', { target: { projectId: dst }, sourcePath: other, typeKey: 'action', settings: await settingsFor(other) });
    const unrelated = p4.rows.find((r) => r.title === 'Tâche sans rapport')!;
    expect(unrelated.status).toBe('create');

    // Un autre planning sous le même nom de fichier (relecture) : ses identifiants désignent des tâches d'autres titres ;
    // aucune tâche n'est mise à jour par identifiant, l'aperçu le dit.
    const xmlText = readFileSync(xml, 'utf8');
    let n = 0;
    writeFileSync(xml, xmlText.replace(/<Name>(?!Destination|Source)[^<]+<\/Name>/g, (m) => (m.includes('Destination') ? m : `<Name>Autre tâche ${++n}</Name>`)));
    const p5 = await app.call('imports.preview', { target: { projectId: dst }, sourcePath: xml, typeKey: 'action', settings });
    expect(p5.counts.update).toBe(0);
    expect(p5.rows.some((r) => r.warningDetails?.some((w) => w.code === 'other_planning'))).toBe(true);
  });
});
