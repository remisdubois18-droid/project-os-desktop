/**
 * MANDAT-AUTONOMIE, tranche l3-5 (D-288 ; D-290 Q13 ; V1-l3-1, L3.8-b, L3.8-a) — les valeurs figées d'un point gardent le nom de la
 * personne responsable de chaque élément en retard, tel qu'il est écrit dans le champ « personne » de l'élément (aucun compte exigé).
 *
 * - `buildReportFrozen` : `assignee` sur les retards seulement (blocages et décisions exclus, choix de la session) ; `null` : personne.
 * - Rapport du point : « responsable : Marie Martin » ; « retards du responsable » calculé sur le nom figé ; un point plus ancien
 *   (retards sans ce membre) reste « à compléter ».
 * - Diaporama du point : colonne « Responsable » revenue ; point plus ancien : sans la colonne, comme avant.
 * - Le nom vient des valeurs figées, jamais de l'élément du jour.
 */
import { describe, expect, it } from 'vitest';
import { renderCommunication, standardCommunication } from '../../src/core/communications';
import { reportFrozenSchema, reportParams, type ReportSnapshotItem } from '../../src/core/contracts/api/reports';
import type { Item } from '../../src/core/contracts/entities';
import { etapes_2_2_0 as def } from '../../src/core/methods/library/etapes-2.2.0';
import { buildReportFrozen, pointCommunicationContext, pointDeckInput, readableFrozen, reportDeckSlides } from '../../src/core/reports';

const item = (id: string, typeKey: string, state: string, fields: Record<string, unknown>, title: string): Item =>
  ({ id, projectId: 'p', typeKey, ref: id.toUpperCase(), title, state, fields, phase: null, origin: { kind: 'manual' }, createdAt: '', createdBy: 'Claire', updatedAt: '', updatedBy: 'Claire', rev: 1, deletedAt: null }) as Item;

const items = [
  item('a1', 'action', 'a_faire', { echeance: '2027-06-01', responsable: 'Marie Martin' }, 'Relancer le fournisseur'),
  item('a2', 'action', 'a_faire', { echeance: '2027-06-02' }, 'Commander les tablettes'),
  item('a3', 'action', 'bloquee', { echeance: '2027-07-30', responsable: 'Claire' }, 'Installer'),
  item('d1', 'decision', 'a_instruire', { date_decision: '2027-06-20', decideur: 'Claire' }, 'Choisir l’hébergeur'),
];
/** Liste d'une variable du contexte (`kind: 'list'`). */
const listOf = (v: unknown) => (v as { items: string[] | null }).items;
const snapshot: ReportSnapshotItem[] = items.map((i) => ({ id: i.id, ref: i.ref, title: i.title, typeKey: i.typeKey, category: 'todo', due: null }));
const frozen = buildReportFrozen(def, items, { reportDate: '2027-06-15', phase: null, risks: null, baselineGaps: null, author: { scope: null, everyItem: true } });

describe('mandat-l3-5 — gel du nom du responsable d’un retard (Q13)', () => {
  it('retards : le nom écrit dans l’élément ; aucun nom : `null` ; blocages et décisions : aucun nom', () => {
    expect(frozen.overdue.map((e) => [e.id, e.assignee])).toEqual([
      ['a1', 'Marie Martin'],
      ['a2', null],
    ]);
    expect(frozen.blocked.map((e) => e.id)).toEqual(['a3']);
    expect(frozen.blocked.every((e) => !('assignee' in e))).toBe(true);
    expect(frozen.pendingDecisions.every((e) => !('assignee' in e))).toBe(true);
    expect(JSON.stringify(frozen.pendingDecisions)).not.toContain('Claire');
    expect(reportFrozenSchema.safeParse(frozen).success).toBe(true);
  });

  it('contrat : un nom trop long est refusé au rejeu ; un point sans le membre reste accepté', () => {
    const long = { ...frozen, overdue: [{ ...frozen.overdue[0]!, assignee: 'x'.repeat(501) }] };
    expect(reportFrozenSchema.safeParse(long).success).toBe(false);
    const ancien = { ...frozen, progressExcluded: undefined, overdue: frozen.overdue.map(({ assignee: _a, ...e }) => e) };
    expect(reportFrozenSchema.safeParse(ancien).success).toBe(true);
    expect(reportParams['report.record'].shape.frozen.safeParse(frozen).success).toBe(true);
  });

  it('rapport du point : « responsable : Marie Martin » ; « retards du responsable » sur le nom figé', () => {
    const ctx = pointCommunicationContext({ base: { projectName: 'Tablettes', assignee: 'Marie Martin' }, reportDate: '2027-06-15', frozen, snapshot, report: null });
    expect(ctx.retards).toMatchObject({ kind: 'list' });
    expect(listOf(ctx.retards)!.join('\n')).toContain('responsable : Marie Martin');
    expect(ctx.retards_responsable).toMatchObject({ kind: 'list' });
    expect(listOf(ctx.retards_responsable)).toEqual([expect.stringContaining('Relancer le fournisseur')]);
    const text = renderCommunication(standardCommunication('relance')! as never, ctx, 'text' as never).body;
    expect(text).toContain('Relancer le fournisseur');
    expect(text).not.toContain('Commander les tablettes');
  });

  it('point plus ancien (retards sans le membre) : « retards du responsable » reste « à compléter »', () => {
    const ancien = { ...frozen, progressExcluded: undefined, overdue: frozen.overdue.map(({ assignee: _a, ...e }) => e) };
    const ctx = pointCommunicationContext({ base: { projectName: 'Tablettes', assignee: 'Marie Martin' }, reportDate: '2027-06-15', frozen: ancien, snapshot, report: null });
    expect(ctx.retards_responsable).toMatchObject({ kind: 'list', items: null });
  });

  it('diaporama du point : colonne « Responsable » avec « Marie Martin » ; point plus ancien : sans la colonne', () => {
    const ctx = pointCommunicationContext({ base: { projectName: 'Tablettes' }, reportDate: '2027-06-15', frozen, snapshot, report: null });
    const table = reportDeckSlides({ projectLabel: 'Tablettes', reportDate: '2027-06-15', context: ctx, ...pointDeckInput(frozen, snapshot, null) }).find((s) => s.title === 'Retards')!;
    expect(table).toMatchObject({ kind: 'table', columns: ['Réf.', 'Titre', 'Échéance', 'Responsable'] });
    expect(table.kind === 'table' && table.rows[0]).toEqual(['A1', 'Relancer le fournisseur', '01/06/2027', 'Marie Martin']);
    const ancien = { ...frozen, progressExcluded: undefined, overdue: frozen.overdue.map(({ assignee: _a, ...e }) => e) };
    expect(pointDeckInput(ancien, snapshot, null).assigneeColumn).toBe(false);
  });

  it('point plus ancien sans aucun retard, ou lecteur partiel qui n’en lit aucun : jamais « aucun retard pour Marie Martin » (relecture, constat 1)', () => {
    const { progressExcluded: _p, ...ancien } = { ...frozen, overdue: [] };
    const ctx = pointCommunicationContext({ base: { projectName: 'Tablettes', assignee: 'Marie Martin' }, reportDate: '2027-06-15', frozen: ancien, snapshot, report: null });
    expect(ctx.retards_responsable).toMatchObject({ kind: 'list', items: null });
    expect(pointDeckInput(ancien, snapshot, null).assigneeColumn).toBe(false);
    const { progressExcluded: _q, ...ancienComplet } = frozen;
    const reduit = readableFrozen({ ...ancienComplet, overdue: ancienComplet.overdue.map(({ assignee: _a, ...e }) => e) }, new Set(['a3']), { risks: false, baseline: false });
    expect(reduit.overdue).toEqual([]);
    expect(listOf(pointCommunicationContext({ base: { projectName: 'Tablettes', assignee: 'Marie Martin' }, reportDate: '2027-06-15', frozen: reduit, snapshot, report: null }).retards_responsable)).toBeNull();
  });

  it('nouveau point sans retard : « Aucun élément en retard pour Marie Martin. » (le point garde les noms)', () => {
    const sans = buildReportFrozen(def, items.filter((i) => i.typeKey !== 'action'), { reportDate: '2027-06-15', phase: null, risks: null, baselineGaps: null, author: { scope: null, everyItem: true } });
    expect(sans.progressExcluded).toEqual([]);
    const ctx = pointCommunicationContext({ base: { projectName: 'Tablettes', assignee: 'Marie Martin' }, reportDate: '2027-06-15', frozen: sans, snapshot, report: null });
    expect(ctx.retards_responsable).toMatchObject({ kind: 'list', items: [], empty: 'Aucun élément en retard pour Marie Martin.' });
  });

  it('lecteur partiel : il n’a que le nom des éléments qu’il lit', () => {
    const r = readableFrozen(frozen, new Set(['a2']), { risks: false, baseline: false });
    expect(JSON.stringify(r)).not.toContain('Marie Martin');
    expect(r.overdue.map((e) => e.id)).toEqual(['a2']);
  });
});
