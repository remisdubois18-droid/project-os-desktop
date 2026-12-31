/**
 * MANDAT-AUTONOMIE, tranche l3-5c (D-288 ; D-291 Q26 ; L3.7-b, passage P5 de `livraisons/l3-5.md`) — sur l'application réelle :
 * Claire diffuse un point, puis génère un bilan qui reprend les « éléments terminés » et « ouverts » (`stats.done`, `stats.open`).
 * Le document donne le même nombre que le tableau de bord, lui-même en moins (D-1494) : l'édition diffusée, qui n'est pas un document
 * prévu par la méthode, n'y est pas comptée. Point supprimé : l'édition compte de nouveau (dans les deux). Annexe illisible : rien n'est retiré.
 *
 * Méthode fournie à étapes (`pret.hybride`), bilan de la bibliothèque relié comme dans `bao13-bilan-etapes`.
 */
import { join } from 'node:path';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Binding, TemplateSlot } from '../../src/core/contracts/api/documents';
import { computeCockpit } from '../../src/core/domain/cockpit';
import { toIsoDate } from '../../src/core/domain/dates';
import { hybride_1_0_0 } from '../../src/core/methods/library';
import { editionIdsOf, editionsOutOfProgress } from '../../src/core/reports/edition-progress';
import { attachEdition, storeExport, type Caller } from '../../src/renderer/features/reports/diffuse-steps';
import { readPart } from '../fixtures/documents/docx-builder';
import { testEnv, type TestEnv } from '../helpers/backend';
import { fakePrinter } from '../helpers/print';

let env: TestEnv;
afterEach(() => env?.cleanup());

const KEY = hybride_1_0_0.key;
const DERIVED: Record<string, string> = { en_retard: 'stats.overdue', termines: 'stats.done', ouverts: 'stats.open' };

async function world() {
  env = testEnv();
  const app: BackendApp = env.makeApp({ printer: fakePrinter() });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  await app.call('methods.importDefinition', { definition: hybride_1_0_0 });
  const p = await app.call('projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: KEY, fields: {} });
  await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action en retard', fields: { echeance: '2026-01-15' } });
  const done = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action terminée' });
  await app.call('items.transition', { id: done.id, rev: done.rev, to: 'terminee' });
  await app.call('items.create', { projectId: p.id, typeKey: 'tache', title: 'Tâche ouverte' });
  const today = toIsoDate(new Date());
  const point = await app.call('report.create', { projectId: p.id, reportDate: today, weather: 'watch', weatherNote: 'Comité' });
  // Bilan de la bibliothèque : seules les trois valeurs comptées sont gardées ; les listes sont reliées à un type sans élément.
  const t = await app.call('documents.addFromLibrary', { libraryKey: 'generique.bilan_projet' });
  await app.call('documents.associateTemplate', { templateId: t.id, methodKey: KEY, typeKey: 'document' });
  const bindings = t.versions[0]!.slots.map((s: TemplateSlot): Binding => {
    if (s.kind === 'list') return { slot: s.slot, kind: 'list', typeKey: 'version_produit', label: 'Versions', filter: 'all', columns: s.columns.map((c) => ({ column: c, source: 'title', label: c })) };
    if (s.slot in DERIVED) return { slot: s.slot, kind: 'scalar', source: DERIVED[s.slot]!, label: s.slot };
    return { slot: s.slot, kind: 'scalar', source: 'generation.date', label: 'Date de génération' };
  });
  await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings });
  const templateId = (await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id })).id;
  const out = mkdtempSync(join(tmpdir(), 'l3-5c-generation-'));
  return { app, p, point, templateId, today, out };
}
type W = Awaited<ReturnType<typeof world>>;

/** Texte d'un contrôle de contenu (`pos:<emplacement>`) du fichier généré. */
function slotText(xml: string, slot: string): string {
  const m = new RegExp(`w:tag w:val="pos:${slot}"/>.*?<w:sdtContent>(.*?)</w:sdtContent>`, 's').exec(xml);
  if (!m) throw new Error(`Emplacement ${slot} introuvable dans le document.`);
  return [...m[1]!.matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>/g)].map((x) => x[1]).join('');
}

let n = 0;
async function generate(w: W) {
  const g = await w.app.call('documents.generate', { projectId: w.p.id, templateId: w.templateId, title: `Bilan ${++n}` });
  const xml = readPart(g.version.absolutePath);
  return { overdue: slotText(xml, 'en_retard'), done: slotText(xml, 'termines'), open: slotText(xml, 'ouverts') };
}

/** Tableau de bord du projet (chemin de `CockpitView`) : éditions lues par `report.list`, règle unique ; le bilan qui vient d'être produit en moins. */
async function dashboard(w: W) {
  const def = (await w.app.call('projects.get', { id: w.p.id })).method.definition;
  const items = await w.app.call('items.list', { projectId: w.p.id });
  const excluded = editionsOutOfProgress(def, items, editionIdsOf(await w.app.call('report.list', { projectId: w.p.id })));
  const c = computeCockpit(def, items, w.today, excluded);
  return { overdue: String(c.overdue.length), done: String(c.progress.reduce((a, p) => a + p.done, 0)), open: String(c.progress.reduce((a, p) => a + p.open, 0) - 1) };
}

async function diffusePdf(w: W, name: string) {
  const call = ((m: never, prm: never) => w.app.call(m, prm)) as unknown as Caller;
  const report = await w.app.call('report.get', { id: w.point.id });
  const stored = await storeExport(call, { projectId: w.p.id, report, kind: 'pdf', typeKey: 'document', documentId: null, target: { path: join(w.out, name), replaceConfirmed: false }, sections: [] });
  await attachEdition(call, w.point.id, stored);
  return stored;
}

describe('mandat-l3-5c — génération : « éléments terminés » et « ouverts » sans l’édition diffusée (Q26)', () => {
  it('après une diffusion, le document généré donne le même nombre que le tableau de bord ; point supprimé : l’édition compte de nouveau', async () => {
    const w = await world();
    // Avant la diffusion : l'action en retard et la tâche sont ouvertes ; le bilan ne se compte pas lui-même.
    const b1 = await generate(w);
    expect(b1).toEqual({ overdue: '1', done: '1', open: '2' });
    expect(b1).toEqual(await dashboard(w));

    await diffusePdf(w, 'edition.pdf');
    const b2 = await generate(w);
    // L'édition diffusée n'est pas comptée ; le premier bilan l'est.
    expect(b2).toEqual({ overdue: '1', done: '1', open: '3' });
    expect(b2).toEqual(await dashboard(w));

    // Annexe illisible : rien n'est retiré (le compte d'avant), dans le document comme au tableau de bord.
    const db = w.app.requireSession().db;
    const annex = db.get<{ annex: string }>('SELECT annex FROM progress_reports WHERE id = ?', w.point.id)!.annex;
    db.run('UPDATE progress_reports SET annex = ? WHERE id = ?', '{abîmée', w.point.id);
    const b3 = await generate(w);
    expect(b3).toEqual({ overdue: '1', done: '1', open: '5' });
    expect(b3).toEqual(await dashboard(w));
    db.run('UPDATE progress_reports SET annex = ? WHERE id = ?', annex, w.point.id);

    // Point supprimé : l'édition est de nouveau un document ordinaire du projet.
    await w.app.call('report.remove', { id: w.point.id });
    const b4 = await generate(w);
    expect(b4).toEqual({ overdue: '1', done: '1', open: '6' });
    expect(b4).toEqual(await dashboard(w));
  }, 120_000);
});
