/**
 * MANDAT-AUTONOMIE, tranche l3-5c (D-288 ; D-291 Q26 : une édition diffusée « n'entre pas dans l'avancement ni dans les indicateurs » ;
 * L3.7-b, S31, passages P4 et P5 de `livraisons/l3-5.md`) — noyau pur.
 *
 * - `computeProjectRow` : `progressExcluded` (éditions hors de la méthode) n'est retiré que des compartiments d'avancement ; le défaut
 *   (absent ou vide) rend exactement la réponse d'avant ; avec une exclusion, l'avancement est celui de `typeProgress(def, items, excluded)`
 *   (règle du tableau de bord, une seule implémentation).
 * - La règle de « Avancement global » dit l'exclusion.
 * - Port de session `provideReportEditions` / `reportEditionsOf` : absent → `null` (rien n'est retiré) ; l'ordre d'inscription et de
 *   lecture est sans effet.
 */
import { describe, expect, it } from 'vitest';
import type { Item, Project } from '../../src/core/contracts/entities';
import { computeCockpit, typeProgress } from '../../src/core/domain/cockpit';
import { etapes_2_2_0 as def } from '../../src/core/methods/library/etapes-2.2.0';
import { computeProjectRow, computeTotals, type ProjectInput } from '../../src/core/portfolio';
import { editionsOutOfProgress } from '../../src/core/reports/edition-progress';
import { provideReportEditions, reportEditionsOf } from '../../src/core/reports/edition-port';

const TODAY = '2027-01-20';
const item = (id: string, typeKey: string, state: string, extra: Partial<Item> = {}): Item =>
  ({ id, projectId: 'p', typeKey, ref: id.toUpperCase(), title: `Titre ${id}`, state, fields: {}, phase: null, origin: { kind: 'manual' }, createdAt: '', createdBy: 'Claire', updatedAt: '', updatedBy: 'Claire', rev: 1, deletedAt: null, ...extra }) as Item;

/** Plan (porteur, validé), cahier ordinaire, une action terminée, une à faire en retard ; une édition diffusée ; une édition porteuse. */
const items = (): Item[] => [
  item('plan', 'document', 'valide', { methodElement: 'doc_plan_projet' }),
  item('cahier', 'document', 'en_redaction'),
  item('a1', 'action', 'terminee'),
  item('a2', 'action', 'a_faire', { fields: { echeance: '2027-01-02' } }),
  item('ed', 'document', 'en_redaction', { fields: { echeance: '2027-01-02' } }),
  item('edp', 'document', 'en_redaction', { methodElement: 'doc_lettre_mission' }),
];
const project = { id: 'p', code: 'TAB', name: 'Tablettes', status: 'active', methodKey: def.key, methodVersion: def.version, fields: {}, description: '', currentPhase: null } as unknown as Project;
const input = (extra: Partial<ProjectInput> = {}): ProjectInput => ({ project, methodName: def.name, def, items: items(), phases: null, lastEvent: null, dependencyConflicts: 0, ...extra });
const progressOf = (r: ReturnType<typeof computeProjectRow>) => (r.progress.applicable ? r.progress.value : null);

describe('mandat-l3-5c — portefeuille : une édition diffusée hors de la méthode n’entre pas dans l’« Avancement global » (Q26)', () => {
  it('défaut : sans `progressExcluded`, ou avec un ensemble vide, la ligne est exactement celle d’avant', () => {
    const avant = computeProjectRow(input(), TODAY);
    expect(computeProjectRow(input({ progressExcluded: new Set() }), TODAY)).toEqual(avant);
    // Équivalence de la ligne d'avant avec le tableau de bord sans exclusion.
    const docs = progressOf(avant)!.byType.find((t) => t.typeKey === 'document');
    expect(docs).toMatchObject({ done: 1, counted: 4 });
  });

  it('exclusion : seuls les compartiments d’avancement changent, égaux à `typeProgress(def, items, excluded)`', () => {
    const excluded = editionsOutOfProgress(def, items(), ['ed', 'edp']);
    expect([...excluded]).toEqual(['ed']);
    const avec = computeProjectRow(input({ progressExcluded: excluded }), TODAY);
    const ref = typeProgress(def, items(), excluded).map((p) => ({ typeKey: p.typeKey, label: p.label, done: p.done, counted: p.total - p.cancelled }));
    expect(progressOf(avec)!.byType).toEqual(ref);
    expect(progressOf(avec)!.byType.find((t) => t.typeKey === 'document')).toMatchObject({ done: 1, counted: 3 });
    const done = ref.reduce((a, t) => a + t.done, 0);
    const counted = ref.reduce((a, t) => a + t.counted, 0);
    expect(progressOf(avec)).toMatchObject({ done, counted, ratio: done / counted });
    // Même avancement que le tableau de bord du projet avec la même exclusion.
    expect(computeCockpit(def, items(), TODAY, excluded).progress.map((p) => [p.typeKey, p.done, p.total - p.cancelled])).toEqual(ref.map((t) => [t.typeKey, t.done, t.counted]));
    // Le reste de la ligne (retards compris : l'édition en retard y reste) ne change pas.
    const sans = computeProjectRow(input(), TODAY);
    expect({ ...avec, progress: null }).toEqual({ ...sans, progress: null });
    expect(avec.overdue.applicable && avec.overdue.value.map((r) => r.id)).toContain('ed');
  });

  it('un identifiant qui n’est pas un élément du projet (ou lu) ne retire rien', () => {
    const r = computeProjectRow(input({ progressExcluded: new Set(['inconnu']) }), TODAY);
    expect(r).toEqual(computeProjectRow(input(), TODAY));
  });

  it('la règle de « Avancement global » dit l’exclusion des éditions diffusées', () => {
    const total = computeTotals([computeProjectRow(input({ progressExcluded: new Set(['ed']) }), TODAY)]).find((t) => t.key === 'progress')!;
    expect(total.rule).toContain('Les éditions diffusées des points ne sont pas comptées quand ce ne sont pas des documents prévus par la méthode.');
    expect(total.rule).not.toContain('(s)');
  });
});

describe('mandat-l3-5c — port de session des éditions des points', () => {
  const session = () => {
    const m = new Map<string, unknown>();
    return { service: <T,>(k: string, f: () => T): T => (m.has(k) ? (m.get(k) as T) : (m.set(k, f()), m.get(k) as T)) };
  };
  it('absent : `null` (rien n’est retiré) ; inscrit : relu à chaque appel, quel que soit l’ordre', () => {
    const s = session();
    expect(reportEditionsOf(s)).toBeNull();
    provideReportEditions(s, { editionIdsOf: (id) => (id === 'p' ? ['ed'] : []) });
    expect(reportEditionsOf(s)!.editionIdsOf('p')).toEqual(['ed']);
    expect(reportEditionsOf(s)!.editionIdsOf('q')).toEqual([]);
  });
});
