/**
 * MANDAT-AUTONOMIE, tranche l3-5 (D-288 ; D-291 Q26 ; V3-l3-4b, L3.8-e, L3.7-b, S31) — une édition diffusée d'un point ne compte
 * dans l'avancement que si son document est prévu par la méthode (élément porteur d'un document attendu, `isCarrier`).
 *
 * - Règle unique `editionsOutOfProgress` (`core/reports/edition-progress.ts`) : édition non porteuse exclue, porteuse gardée.
 * - `typeProgress`, `computeCockpit` (avancement seul), `computeProgressMeasures` : exclusion facultative ; sans elle, réponses
 *   identiques à celles d'avant (essai d'équivalence, portefeuille compris).
 * - Valeurs figées d'un point : `progressExcluded` gardé, retiré des recomptes (cliché réduit et cliché entier) ; un point plus
 *   ancien, sans ce membre, garde ses comptes (S31).
 * - Garde : l'avancement des autres documents ne change pas.
 */
import { describe, expect, it } from 'vitest';
import { reportFrozenSchema, type ProgressReportSummary, type ReportSnapshotItem } from '../../src/core/contracts/api/reports';
import type { Item } from '../../src/core/contracts/entities';
import { computeCockpit, computeProgressMeasures, typeProgress } from '../../src/core/domain/cockpit';
import { etapes_2_2_0 as def } from '../../src/core/methods/library/etapes-2.2.0';
import { buildReportFrozen, frozenCockpit, readableFrozen } from '../../src/core/reports';
import { editionIdsOf, editionsOutOfProgress } from '../../src/core/reports/edition-progress';

const item = (id: string, typeKey: string, state: string, extra: Partial<Item> = {}): Item =>
  ({ id, projectId: 'p', typeKey, ref: id.toUpperCase(), title: `Titre ${id}`, state, fields: {}, phase: null, origin: { kind: 'manual' }, createdAt: '', createdBy: 'Claire', updatedAt: '', updatedBy: 'Claire', rev: 1, deletedAt: null, ...extra }) as Item;

/** Plan de projet (porteur, validé), cahier ordinaire (non porteur, en rédaction), une action terminée et une à faire. */
const base = (): Item[] => [
  item('plan', 'document', 'valide', { methodElement: 'doc_plan_projet' }),
  item('cahier', 'document', 'en_redaction'),
  item('a1', 'action', 'terminee'),
  item('a2', 'action', 'a_faire'),
];
/** Édition diffusée rangée comme nouveau document (aucun document attendu porté). */
const edition = item('ed', 'document', 'en_redaction');
/** Édition rangée dans un élément porteur d'un document attendu (suite possible l3-5b) : elle compte. */
const porteuse = item('edp', 'document', 'en_redaction', { methodElement: 'doc_lettre_mission' });
const docs = (p: ReturnType<typeof typeProgress>) => p.find((x) => x.typeKey === 'document');

describe('mandat-l3-5 — règle unique : édition hors de l’avancement si elle ne porte aucun document attendu (Q26)', () => {
  it('édition non porteuse exclue ; édition porteuse gardée ; identifiant inconnu sans effet', () => {
    const items = [...base(), edition, porteuse];
    expect([...editionsOutOfProgress(def, items, ['ed', 'edp'])]).toEqual(['ed']);
    expect(editionsOutOfProgress(def, items, []).size).toBe(0);
    // Identifiant inconnu des éléments : rien n'est retiré, rien n'est dit.
    expect(editionsOutOfProgress(def, items, ['inconnu']).size).toBe(0);
    // Même type exigé : un porteur annoncé sur un autre type ne porte rien.
    const mauvaisType = item('mt', 'action', 'a_faire', { methodElement: 'doc_plan_projet' });
    expect([...editionsOutOfProgress(def, [...items, mauvaisType], ['mt'])]).toEqual(['mt']);
  });

  it('document attendu qui ne s’applique pas d’office (ajouté par une règle du projet) : son porteur compte (relecture, constat 4)', () => {
    const regle = { ...def, deliverables: def.deliverables!.map((d) => (d.id === 'doc_lettre_mission' ? { ...d, appliesByDefault: false } : d)) };
    expect([...editionsOutOfProgress(regle, [...base(), edition, porteuse], ['ed', 'edp'])]).toEqual(['ed']);
  });

  it('relance 1 (B1) : édition dont le document a été supprimé — rien n’est retiré, comptes inchangés', () => {
    const supprimee = { ...edition, deletedAt: '2027-01-20T10:00:00Z' } as Item;
    const items = [...base(), supprimee];
    expect(editionsOutOfProgress(def, items, ['ed']).size).toBe(0);
    expect(computeCockpit(def, items, '2027-01-20', editionsOutOfProgress(def, items, ['ed'])).progress).toEqual(computeCockpit(def, base(), '2027-01-20').progress);
  });

  it('`editionIdsOf` : documents des éditions de tous les points, sans doublon ; point sans éditions : rien', () => {
    const s = (ids?: string[]) => ({ id: 'r', editionDocumentIds: ids }) as unknown as ProgressReportSummary;
    expect([...editionIdsOf([s(['ed', 'x']), s(), s(['ed'])])].sort()).toEqual(['ed', 'x']);
    expect(editionIdsOf([]).size).toBe(0);
  });

  it('tableau de bord : l’édition ne fait pas baisser « Documents » ; les autres documents et les listes ne changent pas', () => {
    const before = computeCockpit(def, base(), '2027-01-20');
    const items = [...base(), edition];
    const excluded = editionsOutOfProgress(def, items, ['ed']);
    const after = computeCockpit(def, items, '2027-01-20', excluded);
    expect(docs(before.progress)).toMatchObject({ total: 2, done: 1, open: 1 });
    expect(after.progress).toEqual(before.progress);
    // Sans exclusion (chemin d'avant) : l'édition compte, le pourcentage baisse.
    expect(docs(computeCockpit(def, items, '2027-01-20').progress)).toMatchObject({ total: 3, done: 1, open: 2 });
    // Exclusion seulement sur l'avancement : les autres parties restent celles sans exclusion.
    const sans = computeCockpit(def, items, '2027-01-20');
    expect({ ...after, progress: null }).toEqual({ ...sans, progress: null });
  });

  it('garde : exclure l’édition ne retire aucun autre document ; une édition porteuse compte', () => {
    const items = [...base(), edition, porteuse];
    const p = typeProgress(def, items, editionsOutOfProgress(def, items, ['ed', 'edp']));
    expect(docs(p)).toMatchObject({ total: 3, done: 1, open: 2 });
  });

  it('équivalence : sans exclusion, `typeProgress` et `computeProgressMeasures` rendent exactement la réponse d’avant', () => {
    const items = [...base(), edition];
    expect(typeProgress(def, items, new Set())).toEqual(typeProgress(def, items));
    expect(computeProgressMeasures(def, items, null, new Set())).toEqual(computeProgressMeasures(def, items, null));
  });

  it('mesures de l’encart « Avancement » (indicateurs) : l’édition est retirée du nombre de documents terminés', () => {
    const items = [...base(), edition];
    const m = computeProgressMeasures(def, items, null, editionsOutOfProgress(def, items, ['ed']));
    expect(m.done).toEqual(computeProgressMeasures(def, base(), null).done);
  });
});

describe('mandat-l3-5 — valeurs figées d’un point : `progressExcluded` (S31)', () => {
  const items = [...base(), edition];
  const snapshot: ReportSnapshotItem[] = [
    { id: 'plan', ref: 'PLAN', title: 'Titre plan', typeKey: 'document', category: 'done', due: null },
    { id: 'cahier', ref: 'CAHIER', title: 'Titre cahier', typeKey: 'document', category: 'todo', due: null },
    { id: 'ed', ref: 'ED', title: 'Titre ed', typeKey: 'document', category: 'todo', due: null },
    { id: 'a1', ref: 'A1', title: 'Titre a1', typeKey: 'action', category: 'done', due: null },
    { id: 'a2', ref: 'A2', title: 'Titre a2', typeKey: 'action', category: 'todo', due: null },
  ];
  const frozen = buildReportFrozen(def, items, {
    reportDate: '2027-02-11',
    phase: null,
    risks: null,
    baselineGaps: null,
    author: { scope: null, everyItem: true },
    progressExcluded: editionsOutOfProgress(def, items, ['ed']),
  });

  it('gardées avec le point, valides au schéma ; recompte sur le cliché réduit sans l’édition', () => {
    expect(frozen.progressExcluded).toEqual(['ed']);
    expect(reportFrozenSchema.safeParse(frozen).success).toBe(true);
    expect(docs(frozenCockpit(frozen, snapshot).progress)).toMatchObject({ total: 2, done: 1 });
  });

  it('cliché entier (lecteur de tout le projet, un élément supprimé depuis) : l’édition reste hors du compte', () => {
    const r = readableFrozen(frozen, new Set(['plan', 'cahier', 'ed', 'a1']), { risks: false, baseline: false, whole: { snapshot } });
    expect(docs(r.wholeProgress!)).toMatchObject({ total: 2, done: 1 });
  });

  it('point plus ancien, sans ce membre : ses comptes ne changent pas (photographie historique)', () => {
    const { progressExcluded: _ignored, ...ancien } = frozen;
    expect(docs(frozenCockpit(ancien, snapshot).progress)).toMatchObject({ total: 3, done: 1 });
  });

  it('lecteur partiel : seules les exclusions des éléments qu’il lit lui sont rendues', () => {
    expect(readableFrozen(frozen, new Set(['a1']), { risks: false, baseline: false }).progressExcluded).toEqual([]);
  });
});
