/**
 * MANDAT-AUTONOMIE, tranche l3-4b (D-288 ; L3.8-e, L3.8-d, S31) — application réelle.
 * - L3.8-e : l'export d'un point est rangé comme version d'un document du projet, puis rattaché au point (`report.update` avec
 *   `edition`) ; le serveur relit la version (numéro, fichier, empreinte, taille, date) ; une seconde diffusion est la version 2 du
 *   même document ; la même version rattachée deux fois ne change rien (même avec une révision périmée : reprise) ; l'annexe est à part
 *   du cliché (colonne `snapshot` identique à l'octet).
 * - L3.8-d : pièces ajoutées après le point, distinctes des pièces figées ; rappelées dans le Word, le PDF et le diaporama ; une pièce
 *   figée n'est pas réacceptée ; total borné.
 * - Pannes : version inconnue, document d'un autre projet, document supprimé, compte sans lecture des documents → refus clair, rien
 *   d'écrit ; conflit de révision au rattachement.
 * - Météo seule : comportement d'avant (aucune annexe, aucune clé `annex`).
 * - Situation 31 : point de janvier diffusé ; données corrigées en mars ; l'édition reste la même (empreinte), la photographie aussi.
 * - Relecture B1 : diffusion en PDF puis en Word puis de nouveau en PDF, par les étapes de l'écran (`storeExport`, `editionDocument`) sur
 *   l'application réelle : le Word est un nouveau document (jamais une version refusée après l'écriture du fichier), le second PDF la
 *   version 2 du document PDF ; document archivé → nouveau document.
 * - Relecture B2 : effet mesuré d'une diffusion sur l'avancement (`computeCockpit`, `frozenCockpit` du point suivant) : un document
 *   « En rédaction » de plus ; une nouvelle version ne change rien ; une édition validée puis rediffusée est « à examiner ».
 * - Relecture R1 : fichier de la version altéré ou disparu avant le rattachement → refus, rien d'écrit. R2 : 51e édition refusée.
 * - Accès limité : Bob (actions seulement) — éditions et pièces ajoutées vides, aucun refus inscrit ; Véra (chaque élément vivant) —
 *   aucune mention de suppression ; lecteur de tout le projet — « 1 édition supprimée », sans titre.
 */
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { docxAdapter } from '../../src/backend/modules/documents/docx';
import { pptxAdapter } from '../../src/backend/modules/documents/pptx';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { REPORT_EDITIONS_MAX } from '../../src/core/contracts/api/reports';
import { documentReviewSignal } from '../../src/core/documents/columns';
import { withRecommendedDocuments } from '../../src/core/documents/recommended';
import { computeCockpit } from '../../src/core/domain/cockpit';
import { frozenCockpit } from '../../src/core/reports';
import { editionIdsOf, editionsOutOfProgress } from '../../src/core/reports/edition-progress';
import { attachEdition, editionDocument, storeExport, type Caller, type ExportKind } from '../../src/renderer/features/reports/diffuse-steps';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { makePdf } from '../fixtures/visionneuse/pdf-builder';
import { testEnv, type TestEnv } from '../helpers/backend';
import { fakePrinter, type FakePrinter } from '../helpers/print';

let env: TestEnv;
afterEach(() => env?.cleanup());

const JAN = '2027-01-14';
const ALL = ['risks', 'budget', 'baseline'] as const;

async function world() {
  env = testEnv();
  const printer: FakePrinter = fakePrinter();
  const app: BackendApp = env.makeApp({ printer });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Comité' });
  const def = { ...withRecommendedDocuments(pilotageSimpleMethod()), key: 'essai.l34b', name: 'Méthode du comité (diffusion)' };
  await app.call('methods.importDefinition', { definition: def });
  const p = await app.call('projects.create', { name: 'Tablettes', methodKey: 'essai.l34b' });
  const other = await app.call('projects.create', { name: 'Autre projet', methodKey: 'essai.l34b' });
  const a1 = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Cadrer', fields: { responsable: 'Claire', charge: 1 } });
  const a2 = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Réaliser', fields: { responsable: 'Claire', charge: 9 } });
  await app.call('items.transition', { id: a1.id, rev: (await app.call('items.get', { id: a1.id })).rev, to: 'terminee' });
  const src = join(env.root, 'sources');
  mkdirSync(src, { recursive: true });
  const pdf = (name: string, pages: number) => {
    const f = join(src, name);
    writeFileSync(f, makePdf(pages));
    return f;
  };
  const plan = await app.call('documents.importFile', { projectId: p.id, typeKey: 'document', sourcePath: pdf('plan.pdf', 1), title: 'Plan de déploiement' });
  const recette = await app.call('documents.importFile', { projectId: p.id, typeKey: 'document', sourcePath: pdf('recette.pdf', 1), title: 'Cahier de recette' });
  const ailleurs = await app.call('documents.importFile', { projectId: other.id, typeKey: 'document', sourcePath: pdf('ailleurs.pdf', 1), title: 'Document d’un autre projet' });
  const out = mkdtempSync(join(tmpdir(), 'l3-4b-edition-'));
  const point = await app.call('report.create', { projectId: p.id, reportDate: JAN, weather: 'watch', weatherNote: 'Comité de janvier', pieces: [plan.item.id] });
  return { app, printer, def, p, other, a1, a2, plan, recette, ailleurs, out, point };
}
type W = Awaited<ReturnType<typeof world>>;

const db = (w: W) => w.app.requireSession().db;
const rowOf = (w: W, id: string) => db(w).get<{ snapshot: string; annex: string | null; rev: number; weather: string; weather_note: string }>('SELECT snapshot, annex, rev, weather, weather_note FROM progress_reports WHERE id = ?', id)!;
const denials = (w: W) => db(w).get<{ n: number }>(`SELECT COUNT(*) AS n FROM events WHERE action = 'access.denied'`)!.n;
const word = async (w: W, name: string) => docxAdapter.read((await w.app.call('report.exportWord', { projectId: w.p.id, reportId: w.point.id, targetPath: join(w.out, name), sections: [...ALL] })).written.path).text;
const deck = async (w: W, name: string) => pptxAdapter.read((await w.app.call('report.exportDeck', { projectId: w.p.id, reportId: w.point.id, targetPath: join(w.out, name), sections: [...ALL] })).written.path).text;

/** « Diffuser… » tel que l'écran l'enchaîne : export Word, rangement (nouveau document ou version), puis rattachement. */
async function diffuse(w: W, name: string, documentId: string | null = null) {
  const written = await w.app.call('report.exportWord', { projectId: w.p.id, reportId: w.point.id, targetPath: join(w.out, name), sections: [...ALL] });
  const detail = documentId
    ? await w.app.call('documents.importVersion', { documentId, sourcePath: written.written.path })
    : await w.app.call('documents.importFile', { projectId: w.p.id, typeKey: 'document', sourcePath: written.written.path, title: 'Édition diffusée — point du 14/01/2027' });
  const v = [...detail.versions].sort((a, b) => b.version - a.version)[0]!;
  expect(v.sha256).toBe(written.written.sha256);
  const cur = await w.app.call('report.get', { id: w.point.id });
  const summary = await w.app.call('report.update', { id: w.point.id, weather: cur.weather, weatherNote: cur.weatherNote, rev: cur.rev, edition: { documentId: detail.item.id, versionId: v.id } });
  return { written, detail, version: v, summary };
}

describe('mandat-l3-4b — édition diffusée et pièces ajoutées après le point', () => {
  it('L3.8-e : édition rangée et rattachée ; cliché identique à l’octet ; seconde diffusion = version 2 ; idempotent', async () => {
    const w = await world();
    const snapshot = rowOf(w, w.point.id).snapshot;
    const first = await diffuse(w, 'v1.docx');
    expect(first.summary.rev).toBe(w.point.rev + 1);
    expect(first.summary.weather).toBe('watch');
    expect(first.summary.weatherNote).toBe('Comité de janvier');
    const got = await w.app.call('report.get', { id: w.point.id });
    expect(got.annex?.editions).toEqual([
      { documentId: first.detail.item.id, versionId: first.version.id, version: 1, fileName: first.version.fileName, sha256: first.written.written.sha256, size: first.written.written.size, at: first.version.createdAt },
    ]);
    expect(got.annex?.addedPieces).toEqual([]);
    // L'annexe est à part : la colonne du cliché ne change pas d'un octet, ni les valeurs figées rendues.
    expect(rowOf(w, w.point.id).snapshot).toBe(snapshot);
    expect(got.frozen).toEqual(w.point.frozen);
    // Aucune transition d'état du document rangé, aucun nom gardé dans l'annexe.
    expect((await w.app.call('documents.get', { documentId: first.detail.item.id })).item.state).toBe(first.detail.item.state);
    expect(rowOf(w, w.point.id).annex).not.toContain('Camille');
    // Le contenu de l'édition est celui du fichier diffusé (empreinte de la version = empreinte du fichier écrit).
    const bytes = readFileSync(first.written.written.path);
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(got.annex!.editions[0]!.sha256);

    // Seconde diffusion : nouvelle version du même document, ajoutée (rien n'est retiré).
    const second = await diffuse(w, 'v2.docx', first.detail.item.id);
    expect(second.version.version).toBe(2);
    const again = await w.app.call('report.get', { id: w.point.id });
    expect(again.annex!.editions.map((e) => [e.documentId, e.version])).toEqual([
      [first.detail.item.id, 1],
      [first.detail.item.id, 2],
    ]);

    // Idempotent : la même version, avec une révision périmée (réponse perdue puis reprise), ne change rien et ne refuse pas.
    const before = rowOf(w, w.point.id);
    const same = await w.app.call('report.update', { id: w.point.id, weather: 'watch', weatherNote: 'Comité de janvier', rev: w.point.rev, edition: { documentId: second.detail.item.id, versionId: second.version.id } });
    expect(same.rev).toBe(before.rev);
    expect(rowOf(w, w.point.id)).toEqual(before);
    expect(rowOf(w, w.point.id).snapshot).toBe(snapshot);
  }, 90_000);

  it('pannes : version inconnue, document d’un autre projet, document supprimé, révision périmée → refus clair, rien d’écrit', async () => {
    const w = await world();
    const before = rowOf(w, w.point.id);
    const upd = (edition: { documentId: string; versionId: string }, rev = w.point.rev) => w.app.call('report.update', { id: w.point.id, weather: 'watch', weatherNote: 'Comité de janvier', rev, edition });
    await expect(upd({ documentId: w.plan.item.id, versionId: w.recette.versions[0]!.id })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('Cette version n’existe pas') });
    await expect(upd({ documentId: w.ailleurs.item.id, versionId: w.ailleurs.versions[0]!.id })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('n’est plus un document lisible de ce projet') });
    await expect(upd({ documentId: w.a2.id, versionId: w.plan.versions[0]!.id })).rejects.toMatchObject({ code: 'VALIDATION' });
    // Contrat : aucun chemin local, aucun champ inconnu (schéma strict).
    await expect(w.app.call('report.update', { id: w.point.id, weather: 'watch', weatherNote: '', rev: w.point.rev, edition: { documentId: w.plan.item.id, versionId: w.plan.versions[0]!.id, path: 'C:\\x.pdf' } } as never)).rejects.toMatchObject({ code: 'VALIDATION' });
    // Point modifié entre-temps : la version rangée n'est pas rattachée, la reprise relit le point.
    await w.app.call('report.update', { id: w.point.id, weather: 'bad', weatherNote: 'Changé ailleurs', rev: w.point.rev });
    const changed = rowOf(w, w.point.id);
    await expect(upd({ documentId: w.recette.item.id, versionId: w.recette.versions[0]!.id })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(rowOf(w, w.point.id)).toEqual(changed);
    expect(changed.annex).toBeNull();
    // Document supprimé avant le rattachement.
    await w.app.call('items.delete', { id: w.recette.item.id, rev: (await w.app.call('items.get', { id: w.recette.item.id })).rev });
    await expect(upd({ documentId: w.recette.item.id, versionId: w.recette.versions[0]!.id }, changed.rev)).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(rowOf(w, w.point.id)).toEqual(changed);
    // Point supprimé : introuvable.
    await w.app.call('report.remove', { id: w.point.id });
    await expect(upd({ documentId: w.plan.item.id, versionId: w.plan.versions[0]!.id }, changed.rev)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(before.annex).toBeNull();
  }, 90_000);

  it('météo seule : comportement d’avant (aucune annexe, aucune clé `annex`, conflit inchangé)', async () => {
    const w = await world();
    const s = await w.app.call('report.update', { id: w.point.id, weather: 'good', weatherNote: 'Mieux', rev: w.point.rev });
    expect(s.rev).toBe(w.point.rev + 1);
    expect(rowOf(w, w.point.id).annex).toBeNull();
    expect('annex' in (await w.app.call('report.get', { id: w.point.id }))).toBe(false);
    await expect(w.app.call('report.update', { id: w.point.id, weather: 'good', weatherNote: 'Mieux', rev: w.point.rev })).rejects.toMatchObject({ code: 'CONFLICT' });
  }, 90_000);

  it('L3.8-d : pièces ajoutées après le point, distinctes des pièces figées ; Word, PDF, diaporama ; pièce figée refusée ; total borné', async () => {
    const w = await world();
    const snapshot = rowOf(w, w.point.id).snapshot;
    // Pièce figée réacceptée : refus, rien d'écrit.
    await expect(w.app.call('report.update', { id: w.point.id, weather: 'watch', weatherNote: 'Comité de janvier', rev: w.point.rev, addedPieces: [w.plan.item.id] })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: expect.stringContaining('déjà une pièce du point'),
    });
    expect(rowOf(w, w.point.id).annex).toBeNull();
    // Pièce qui n'est pas un document, ou d'un autre projet : refus.
    for (const id of [w.a2.id, w.ailleurs.item.id]) {
      await expect(w.app.call('report.update', { id: w.point.id, weather: 'watch', weatherNote: 'Comité de janvier', rev: w.point.rev, addedPieces: [id] })).rejects.toMatchObject({ code: 'VALIDATION' });
    }
    const s = await w.app.call('report.update', { id: w.point.id, weather: 'watch', weatherNote: 'Comité de janvier', rev: w.point.rev, addedPieces: [w.recette.item.id] });
    expect(s.rev).toBe(w.point.rev + 1);
    const got = await w.app.call('report.get', { id: w.point.id });
    expect(got.frozen?.pieces).toEqual([{ id: w.plan.item.id, ref: w.plan.item.ref, title: 'Plan de déploiement', version: 1 }]);
    expect(got.annex?.addedPieces).toEqual([{ id: w.recette.item.id, ref: w.recette.item.ref, title: 'Cahier de recette', version: 1 }]);
    expect(rowOf(w, w.point.id).snapshot).toBe(snapshot);
    // Déjà ajoutée : sans effet.
    const same = await w.app.call('report.update', { id: w.point.id, weather: 'watch', weatherNote: 'Comité de janvier', rev: w.point.rev, addedPieces: [w.recette.item.id] });
    expect(same.rev).toBe(s.rev);
    const text = await word(w, 'pieces.docx');
    const slides = await deck(w, 'pieces.pptx');
    for (const t of [text, slides]) {
      expect(t).toContain('Pièces du point');
      expect(t).toContain('Pièces ajoutées après le point');
      expect(t).toContain(`${w.recette.item.ref} — Cahier de recette (version 1)`);
    }
    expect(text.indexOf('Pièces ajoutées après le point')).toBeGreaterThan(text.indexOf('Pièces du point'));
    await w.app.call('report.exportPdf', { projectId: w.p.id, reportId: w.point.id, targetPath: join(w.out, 'pieces.pdf'), sections: [...ALL] });
    expect(w.printer.calls.at(-1)!.html).toContain('Pièces ajoutées après le point');
    // Total des pièces (figées et ajoutées) borné à 50 : un lot qui le dépasse est refusé, rien d'écrit.
    const many: string[] = [];
    for (let i = 0; i < 49; i++) {
      const f = join(env.root, 'sources', `n${i}.pdf`);
      writeFileSync(f, makePdf(1));
      many.push((await w.app.call('documents.importFile', { projectId: w.p.id, typeKey: 'document', sourcePath: f, title: `Annexe ${i}` })).item.id);
    }
    const kept = rowOf(w, w.point.id);
    await expect(w.app.call('report.update', { id: w.point.id, weather: 'watch', weatherNote: 'Comité de janvier', rev: kept.rev, addedPieces: many })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('50 pièces au plus') });
    expect(rowOf(w, w.point.id)).toEqual(kept);
  }, 120_000);

  it('situation 31 : point de janvier diffusé puis données corrigées en mars ; l’édition et la photographie restent celles de janvier', async () => {
    const w = await world();
    const ed = await diffuse(w, 'janvier.docx');
    const janvier = await w.app.call('report.get', { id: w.point.id });
    const janText = docxAdapter.read(ed.written.written.path).text;
    expect(janText).toContain('10 % (1 j sur 10 j prévus)');
    // Mars : temps saisis, l'autre action terminée, nouvelle version de la pièce.
    const claire = (await w.app.call('people.add', { name: 'Claire' })).people.find((x) => x.name === 'Claire')!.id;
    await w.app.call('timesheets.setFor', { projectId: w.p.id, personId: claire, entries: [{ itemId: w.a2.id, day: '2027-03-01', quantity: 3 }] });
    await w.app.call('items.transition', { id: w.a2.id, rev: (await w.app.call('items.get', { id: w.a2.id })).rev, to: 'terminee' });
    writeFileSync(join(env.root, 'sources', 'plan-v2.pdf'), makePdf(2));
    await w.app.call('documents.importVersion', { documentId: w.plan.item.id, sourcePath: join(env.root, 'sources', 'plan-v2.pdf') });
    const mars = await w.app.call('report.get', { id: w.point.id });
    expect(mars.indicators).toEqual(janvier.indicators);
    expect(mars.frozen).toEqual(janvier.frozen);
    expect(mars.annex).toEqual(janvier.annex);
    // L'édition diffusée se relit telle quelle : même version, même empreinte, même texte que le fichier diffusé en janvier.
    const detail = await w.app.call('documents.get', { documentId: ed.detail.item.id });
    const v = detail.versions.find((x) => x.id === mars.annex!.editions[0]!.versionId)!;
    expect(v.sha256).toBe(janvier.annex!.editions[0]!.sha256);
    expect(docxAdapter.read(v.absolutePath).text).toBe(janText);
    // Le rapport relu en mars garde les valeurs de janvier (seule l'annexe peut s'y ajouter).
    expect(await word(w, 'mars.docx')).toBe(janText);
  }, 90_000);

  it('accès limité : Bob — éditions et pièces ajoutées vides, aucun refus inscrit ; Basile ne rattache rien (refus clair) ; lecteur de tout le projet : « 1 édition supprimée », sans titre ; Véra : rien dit', async () => {
    const w = await world();
    const ed = await diffuse(w, 'diffusee.docx');
    await w.app.call('report.update', { id: w.point.id, weather: 'watch', weatherNote: 'Comité de janvier', rev: ed.summary.rev, addedPieces: [w.recette.item.id] });
    const camille = (await w.app.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
    const scope = { kind: 'project', projectId: w.p.id } as const;
    const actions: AccessPermission[] = [
      { grant: { kind: 'group', group: 'projects', nature: 'read' }, scope },
      { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey: 'action', projectId: w.p.id } },
    ];
    const bob = await w.app.call('access.createAccount', { name: 'Bob' });
    await w.app.call('access.assign', { accountId: bob.id, roleId: (await w.app.call('access.createRole', { name: 'Actions seulement', permissions: actions })).id, scope });
    const basile = await w.app.call('access.createAccount', { name: 'Basile' });
    const withUpdate = await w.app.call('access.createRole', { name: 'Actions et points', permissions: [...actions, { grant: { kind: 'capability', method: 'report.update' }, scope }] });
    await w.app.call('access.assign', { accountId: basile.id, roleId: withUpdate.id, scope });

    await w.app.call('access.selectAccount', { accountId: bob.id });
    const n = denials(w);
    const got = await w.app.call('report.get', { id: w.point.id });
    expect(got.annex).toEqual({ editions: [], addedPieces: [] });
    const all = JSON.stringify(got);
    for (const t of ['Cahier de recette', 'Édition diffusée', ed.version.sha256, ed.detail.item.id]) expect(all, t).not.toContain(t);
    const text = await word(w, 'bob.docx');
    expect(text).not.toContain('Pièces ajoutées après le point');
    expect(text).not.toContain('Cahier de recette');
    expect(denials(w)).toBe(n);

    // Basile peut changer le point mais ne lit pas les documents : refus clair, rien d'écrit, aucun refus inscrit.
    await w.app.call('access.selectAccount', { accountId: basile.id });
    const kept = rowOf(w, w.point.id);
    await expect(w.app.call('report.update', { id: w.point.id, weather: 'watch', weatherNote: 'Comité de janvier', rev: kept.rev, edition: { documentId: ed.detail.item.id, versionId: ed.version.id } })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: expect.stringContaining('ne lit pas les documents'),
    });
    expect(rowOf(w, w.point.id)).toEqual(kept);
    expect(denials(w)).toBe(n);

    // Le document de l'édition et la pièce ajoutée sont supprimés.
    await w.app.call('access.selectAccount', { accountId: camille.id });
    for (const id of [ed.detail.item.id, w.recette.item.id]) await w.app.call('items.delete', { id, rev: (await w.app.call('items.get', { id })).rev });
    const whole = await w.app.call('report.get', { id: w.point.id });
    expect(whole.annex).toEqual({ editions: [], addedPieces: [], editionsRemoved: 1, addedPiecesRemoved: 1 });
    const wholeText = await word(w, 'camille.docx');
    expect(wholeText).toContain('Pièces ajoutées après le point');
    expect(wholeText).toContain('1 pièce supprimée depuis le point');
    expect(wholeText).not.toContain('Cahier de recette');

    // Véra lit chaque élément vivant, pas les supprimés : rien ne lui est dit des suppressions.
    const vivants = (await w.app.call('items.list', { projectId: w.p.id })).map((i) => i.id);
    const vera = await w.app.call('access.createAccount', { name: 'Véra' });
    const veraRole = await w.app.call('access.createRole', {
      name: 'Chaque élément vivant',
      permissions: [
        { grant: { kind: 'group', group: 'projects', nature: 'read' }, scope },
        { grant: { kind: 'capability', method: 'items.list' }, scope },
        ...vivants.map((objectId): AccessPermission => ({ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'object', objectId } })),
      ],
    });
    await w.app.call('access.assign', { accountId: vera.id, roleId: veraRole.id, scope });
    await w.app.call('access.selectAccount', { accountId: vera.id });
    const m = denials(w);
    const veraGot = await w.app.call('report.get', { id: w.point.id });
    expect(veraGot.annex).toEqual({ editions: [], addedPieces: [] });
    expect(JSON.stringify(veraGot)).not.toContain('supprimée');
    expect(denials(w)).toBe(m);
    await w.app.call('access.selectAccount', { accountId: camille.id });
  }, 120_000);

  /** « Diffuser » par les étapes de l'écran, sur l'application réelle : document choisi comme l'écran le choisit (relecture B1). */
  async function diffuseAs(w: W, kind: ExportKind, name: string) {
    const call = ((m: never, prm: never) => w.app.call(m, prm)) as unknown as Caller;
    const annex = (await w.app.call('report.get', { id: w.point.id })).annex;
    const versionable = new Set((await w.app.call('documents.list', { projectId: w.p.id })).filter((d) => !d.archived && !d.item.deletedAt).map((d) => d.item.id));
    const documentId = editionDocument(annex, kind, versionable);
    const stored = await storeExport(call, { projectId: w.p.id, report: w.point, kind, typeKey: 'document', documentId, target: { path: join(w.out, name), replaceConfirmed: false }, sections: [] });
    await attachEdition(call, w.point.id, stored);
    return { documentId, stored };
  }

  it('relecture B1 : PDF puis Word puis PDF — le Word est un nouveau document, le second PDF la version 2 ; document archivé → nouveau document', async () => {
    const w = await world();
    const pdf1 = await diffuseAs(w, 'pdf', 'a.pdf');
    expect(pdf1.documentId).toBeNull();
    const word1 = await diffuseAs(w, 'word', 'b.docx');
    expect(word1.documentId).toBeNull();
    expect(word1.stored.documentId).not.toBe(pdf1.stored.documentId);
    const pdf2 = await diffuseAs(w, 'pdf', 'c.pdf');
    expect(pdf2.documentId).toBe(pdf1.stored.documentId);
    expect(pdf2.stored.version).toBe(2);
    const word2 = await diffuseAs(w, 'word', 'd.docx');
    expect(word2.documentId).toBe(word1.stored.documentId);
    expect(word2.stored.version).toBe(2);
    const got = await w.app.call('report.get', { id: w.point.id });
    expect(got.annex!.editions.map((e) => [e.documentId, e.version, e.fileName.slice(-4)])).toEqual([
      [pdf1.stored.documentId, 1, '.pdf'],
      [word1.stored.documentId, 1, 'docx'],
      [pdf1.stored.documentId, 2, '.pdf'],
      [word1.stored.documentId, 2, 'docx'],
    ]);
    // Document PDF archivé : il n'accepte plus de version ; la diffusion suivante en PDF range un nouveau document.
    await w.app.call('documents.setArchived', { documentId: pdf1.stored.documentId, archived: true });
    const pdf3 = await diffuseAs(w, 'pdf', 'e.pdf');
    expect(pdf3.documentId).toBeNull();
    expect(pdf3.stored.documentId).not.toBe(pdf1.stored.documentId);
    expect((await w.app.call('report.get', { id: w.point.id })).annex!.editions).toHaveLength(5);
  }, 120_000);

  it('relecture B2, puis tranche l3-5 (Q26) : une diffusion ne change pas l’avancement (édition hors de la méthode) ; une nouvelle version non plus ; validée puis rediffusée → « à examiner »', async () => {
    const w = await world();
    // Avancement tel que l'écran le calcule depuis la tranche l3-5 : éditions des points (`report.list`) hors de la méthode retirées.
    const documents = async () => {
      const items = await w.app.call('items.list', { projectId: w.p.id });
      const excluded = editionsOutOfProgress(w.def as never, items, editionIdsOf(await w.app.call('report.list', { projectId: w.p.id })));
      return computeCockpit(w.def as never, items, '2027-01-20', excluded).progress.find((x) => x.typeKey === 'document')!;
    };
    const before = await documents();
    expect(before).toMatchObject({ total: 2, open: 2, done: 0 });
    const first = await diffuseAs(w, 'pdf', 'a.pdf');
    const after = await documents();
    // Tranche l3-5 : l'édition n'est pas un document prévu par la méthode, elle n'est pas comptée (avant : 3/3 ouverts).
    expect(after).toMatchObject({ total: 2, open: 2, done: 0 });
    const doc = await w.app.call('documents.get', { documentId: first.stored.documentId });
    expect(doc.item.state).toBe('en_redaction');
    expect(doc.stateLabel).toBe('En rédaction');
    expect(documentReviewSignal(doc)).toBeNull();
    // Point suivant : ses valeurs figées ne comptent pas l'édition (`progressExcluded`).
    const next = await w.app.call('report.create', { projectId: w.p.id, reportDate: '2027-02-11', weather: 'good', weatherNote: '' });
    const nextGot = await w.app.call('report.get', { id: next.id });
    expect(frozenCockpit(nextGot.frozen!, nextGot.snapshot).progress.find((x) => x.typeKey === 'document')).toMatchObject({ total: 2, open: 2 });
    // Nouvelle version du même document : l'avancement ne change pas.
    await diffuseAs(w, 'pdf', 'b.pdf');
    expect(await documents()).toEqual(after);
    // Une personne valide l'édition (sa décision), puis le point est rediffusé : la nouvelle version la signale « à examiner ».
    await w.app.call('items.transition', { id: doc.item.id, rev: (await w.app.call('items.get', { id: doc.item.id })).rev, to: 'valide' });
    await diffuseAs(w, 'pdf', 'c.pdf');
    const listed = (await w.app.call('documents.list', { projectId: w.p.id })).find((d) => d.item.id === doc.item.id)!;
    expect(listed.awaitingReview).toBe(true);
    expect(documentReviewSignal(listed)).not.toBeNull();
  }, 120_000);

  it('relecture R1 : fichier de la version altéré puis disparu avant le rattachement → refus, rien d’écrit', async () => {
    const w = await world();
    const before = rowOf(w, w.point.id);
    const v = (await w.app.call('documents.get', { documentId: w.recette.item.id })).versions[0]!;
    chmodSync(v.absolutePath, 0o644);
    writeFileSync(v.absolutePath, Buffer.concat([readFileSync(v.absolutePath), Buffer.from('%altere\n')]));
    const upd = () => w.app.call('report.update', { id: w.point.id, weather: 'watch', weatherNote: 'Comité de janvier', rev: w.point.rev, edition: { documentId: w.recette.item.id, versionId: v.id } });
    await expect(upd()).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('a disparu ou a été altéré') });
    expect(rowOf(w, w.point.id)).toEqual(before);
    rmSync(v.absolutePath, { force: true });
    await expect(upd()).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('a disparu ou a été altéré') });
    expect(rowOf(w, w.point.id)).toEqual(before);
  }, 90_000);

  it(`relecture R2 : ${REPORT_EDITIONS_MAX} éditions au plus — la suivante est refusée, rien d’écrit`, async () => {
    const w = await world();
    const src = join(env.root, 'sources');
    const versions: string[] = [w.recette.versions[0]!.id];
    for (let i = 2; i <= REPORT_EDITIONS_MAX + 1; i++) {
      const f = join(src, `recette-${i}.pdf`);
      writeFileSync(f, Buffer.concat([makePdf(1), Buffer.from(`%${i}\n`)]));
      const d = await w.app.call('documents.importVersion', { documentId: w.recette.item.id, sourcePath: f });
      versions.push(d.versions.find((x) => x.version === i)!.id);
    }
    let rev = w.point.rev;
    for (const versionId of versions.slice(0, REPORT_EDITIONS_MAX)) {
      rev = (await w.app.call('report.update', { id: w.point.id, weather: 'watch', weatherNote: 'Comité de janvier', rev, edition: { documentId: w.recette.item.id, versionId } })).rev;
    }
    expect((await w.app.call('report.get', { id: w.point.id })).annex!.editions).toHaveLength(REPORT_EDITIONS_MAX);
    const kept = rowOf(w, w.point.id);
    await expect(w.app.call('report.update', { id: w.point.id, weather: 'watch', weatherNote: 'Comité de janvier', rev, edition: { documentId: w.recette.item.id, versionId: versions[REPORT_EDITIONS_MAX]! } })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: expect.stringContaining(`${REPORT_EDITIONS_MAX} éditions diffusées au plus`),
    });
    expect(rowOf(w, w.point.id)).toEqual(kept);
  }, 240_000);
});
