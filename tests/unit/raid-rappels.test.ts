/**
 * BAO-11, étape 4 — point d'extension « échéances des modules » du centre « Rappels » : groupe `modules` placé après les
 * groupes existants, alimenté par la liste fermée `MODULE_DEADLINES` de `compute.ts` (première aide : revues de risques de
 * `src/core/raid/review.ts`). Un élément déjà placé dans un groupe précédent n'y revient pas ; projet en copie et élément
 * copié exclus ; les nombres (`counts`, `total`) sont ceux du même calcul. Sans aide ni bloc : résultat identique.
 * Aujourd'hui : jeudi 2026-11-19 ; calendrier de départ (lundi à vendredi, fériés). Valeurs écrites à la main.
 */
import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import { riskReviewDeadlines } from '../../src/core/raid/review';
import { computeReminders, departureCalendarOf, MODULE_DEADLINES, REMINDER_GROUP_ORDER, type ReminderProject } from '../../src/core/reminders/compute';
import { item, raidItems, raidMethod } from '../fixtures/raid/projet';

const TODAY = '2026-11-19';
const REVIEW = { typeKey: 'risque', nextReviewField: 'prochaine_revue', lastReviewField: 'derniere_revue' };

/** Les quinze éléments du projet d'essai, avec des dates de revue sur les risques, et deux risques de plus. */
function items(): Item[] {
  const list = raidItems().map((i) => {
    const review: Record<string, string> = { 'RQ-1': '2026-11-18', 'RQ-2': '2026-11-24', 'RQ-3': '2026-11-01', 'RQ-4': '2026-12-15' };
    return review[i.ref] ? { ...i, fields: { ...i.fields, prochaine_revue: review[i.ref]! } } : i;
  });
  return [
    ...list,
    // Échéance de traitement demain (« Échéances proches ») et revue en retard : reste dans le premier groupe.
    item('risque', 'RQ-5', 'Sous-traitant fragile', 'identifie', { echeance_traitement: '2026-11-20', prochaine_revue: '2026-11-10' }),
    // Revue à planifier (pas de date) : aucune échéance, donc aucun rappel.
    item('risque', 'RQ-6', 'Hausse des prix', 'identifie', {}),
    // Élément copié (copie partielle reçue) : jamais de rappel.
    item('risque', 'RQ-7', 'Risque copié', 'identifie', { prochaine_revue: '2026-11-02' }, { copy: true } as Partial<Item>),
  ];
}

const project = (over: Partial<ReminderProject> = {}): ReminderProject => ({ id: 'p1', name: 'Chantier école', definition: raidMethod({ riskReviews: [REVIEW] }), items: items(), ...over });
const refs = (r: ReturnType<typeof computeReminders>, key: string) => r.groups.find((g) => g.key === key)!.lines.map((l) => l.ref);

describe('groupe « Échéances des modules »', () => {
  it('est placé après les groupes existants', () => {
    expect(REMINDER_GROUP_ORDER).toEqual(['overdue', 'milestones', 'meetings', 'soon', 'decisions', 'modules']);
    expect(computeReminders([project()], TODAY).groups.map((g) => g.key)).toEqual(['overdue', 'milestones', 'meetings', 'soon', 'decisions', 'modules']);
  });

  it('liste fermée : l’aide des revues de risques y est, avec le droit qu’elle exige', () => {
    // Pas de longueur figée : un autre module (BAO-10) y ajoutera son aide.
    const entry = MODULE_DEADLINES.find((e) => e.helper === riskReviewDeadlines);
    expect(entry).toEqual({ needs: 'risks.register', helper: riskReviewDeadlines });
    for (const e of MODULE_DEADLINES) expect([typeof e.needs, e.needs !== '', typeof e.helper]).toEqual(['string', true, 'function']);
    const def = raidMethod({ riskReviews: [REVIEW] });
    const list = items();
    expect(riskReviewDeadlines(def, list, TODAY, departureCalendarOf).map((d) => d.item.ref)).toEqual(['RQ-5', 'RQ-1', 'RQ-2']); // en retard (10/11, 18/11), puis à faire
  });

  it('revues en retard et à faire seulement ; ni la close, ni la lointaine, ni celle à planifier, ni la copie', () => {
    const r = computeReminders([project()], TODAY);
    // RQ-1 : 18/11, en retard d'un jour. RQ-2 : mardi 24/11 = 3 jours de travail après aujourd'hui (ven 20, lun 23, mar 24) → à faire.
    // RQ-3 close ; RQ-4 au 15/12 (au-delà de l'horizon) ; RQ-6 sans date ; RQ-7 copié.
    expect(refs(r, 'modules')).toEqual(['RQ-1', 'RQ-2']);
    const [late, due] = r.groups.find((g) => g.key === 'modules')!.lines;
    expect(late).toMatchObject({ group: 'modules', projectId: 'p1', projectName: 'Chantier école', itemId: 'id-RQ-1', title: 'Revue du risque : Retard de livraison', date: '2026-11-18', days: -1, phaseKey: null });
    expect(late!.work).toMatchObject({ late: true, count: 1 });
    expect(due).toMatchObject({ itemId: 'id-RQ-2', title: 'Revue du risque : Départ d’un expert', date: '2026-11-24', days: 5 });
    expect(due!.work).toMatchObject({ late: false, after: 3, count: 4 });
  });

  it('un élément déjà dans un groupe précédent n’y revient pas', () => {
    const r = computeReminders([project()], TODAY);
    expect(refs(r, 'soon')).toContain('RQ-5');
    expect(refs(r, 'modules')).not.toContain('RQ-5');
    const ids = r.groups.flatMap((g) => g.lines.map((l) => l.itemId));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('les nombres suivent : `counts.modules` et `total` (une seule fonction)', () => {
    const r = computeReminders([project()], TODAY);
    expect(r.counts.modules).toBe(2);
    expect(r.total).toBe(r.groups.reduce((n, g) => n + g.lines.length, 0));
    expect(r.total).toBe(r.counts.overdue + r.counts.milestones + r.counts.meetings + r.counts.soon + r.counts.decisions + 2);
  });

  it('projet en copie : aucune ligne', () => {
    const r = computeReminders([project({ copy: true })], TODAY);
    expect(r.total).toBe(0);
    expect(r.counts.modules).toBe(0);
  });

  it('jours de travail non lus (`null`) : écart en jours du calendrier, comme « Échéances proches »', () => {
    const r = computeReminders([project()], TODAY, null);
    // RQ-2 : 24/11 = 5 jours du calendrier > SOON_DAYS (3) → hors de l'horizon ; RQ-1 reste en retard.
    expect(refs(r, 'modules')).toEqual(['RQ-1']);
    expect(r.groups.find((g) => g.key === 'modules')!.lines.map((l) => [l.days, l.work])).toEqual([[-1, undefined]]);
  });

  it('calendrier du projet (`calendarOf: null` du projet) respecté comme pour les autres groupes', () => {
    const r = computeReminders([project({ calendarOf: null })], TODAY);
    expect(r.groups.find((g) => g.key === 'modules')!.lines.map((l) => [l.ref, l.work])).toEqual([['RQ-1', undefined]]);
  });
});

describe('sans aide de module ou sans bloc : résultat identique à aujourd’hui', () => {
  // Groupes existants du projet d'essai, écrits à la main (inchangés par l'étape 4).
  const SAME = { overdue: [], milestones: [], meetings: [], soon: ['RQ-5'], decisions: ['D-1'] } as Record<string, (string | null)[]>;

  it('sans bloc `modules.raid` : groupe vide, les cinq autres groupes inchangés', () => {
    const r = computeReminders([project({ definition: raidMethod(false) })], TODAY);
    for (const k of ['overdue', 'milestones', 'meetings', 'soon', 'decisions']) expect([k, refs(r, k)]).toEqual([k, SAME[k]]);
    expect(refs(r, 'modules')).toEqual([]);
    expect(r.counts.modules).toBe(0);
  });

  it('égalité : avec le bloc mais sans revue réglée, même résultat que sans bloc', () => {
    const without = computeReminders([project({ definition: raidMethod(false) })], TODAY);
    const noReview = computeReminders([project({ definition: raidMethod({ problems: [{ typeKey: 'probleme' }] }) })], TODAY);
    expect(noReview).toEqual(without);
  });

  it('égalité : bloc invalide → aucune ligne de module (jamais d’erreur dans les rappels)', () => {
    const bad = computeReminders([project({ definition: raidMethod({ riskReviews: [{ typeKey: 'inconnu', nextReviewField: 'x' }] }) })], TODAY);
    expect(bad).toEqual(computeReminders([project({ definition: raidMethod(false) })], TODAY));
  });

  it('aucun projet : groupes vides, nombres nuls, `modules` compris', () => {
    expect(computeReminders([], TODAY)).toEqual({
      groups: REMINDER_GROUP_ORDER.map((key) => ({ key, lines: [] })),
      counts: { overdue: 0, milestones: 0, meetings: 0, soon: 0, decisions: 0, modules: 0 },
      total: 0,
    });
  });
});

describe('droit exigé par une aide (relance 1 de l’étape 4) : sans `risks.register`, aucune revue', () => {
  const others = ['overdue', 'milestones', 'meetings', 'soon', 'decisions'];

  it('droit absent : groupe `modules` vide, les autres groupes et leur total inchangés', () => {
    const asked: string[] = [];
    const denied = computeReminders([project({ canRead: (m) => (asked.push(m), m !== 'risks.register') })], TODAY);
    const without = computeReminders([project({ definition: raidMethod(false) })], TODAY);
    expect(refs(denied, 'modules')).toEqual([]);
    expect(denied.counts.modules).toBe(0);
    // Même résultat qu'un projet sans bloc : ni ligne, ni nombre, ni total ne trahit une revue.
    expect(denied).toEqual(without);
    expect(denied.total).toBe(2); // RQ-5 (échéance proche) et D-1 (décision attendue), écrits à la main
    for (const k of others) expect([k, refs(denied, k)]).toEqual([k, refs(without, k)]);
    // Seuls les droits des aides de la liste fermée sont demandés (un par aide : `risks.register`, puis ceux qu'un module
    // y ajoute, comme `procurement.summary` de BAO-10 étape 5) : aucune autre question posée au lecteur des droits.
    expect([...new Set(asked)]).toEqual([...new Set(MODULE_DEADLINES.map((e) => e.needs))]);
    expect(asked).toContain('risks.register');
  });

  it('droit présent : les revues sortent ; `canRead` absent (calcul pur, hors équipe) : aucune restriction', () => {
    expect(refs(computeReminders([project({ canRead: () => true })], TODAY), 'modules')).toEqual(['RQ-1', 'RQ-2']);
    expect(refs(computeReminders([project()], TODAY), 'modules')).toEqual(['RQ-1', 'RQ-2']);
  });

  it('le droit se lit projet par projet', () => {
    const r = computeReminders([project({ id: 'p1', canRead: () => false }), project({ id: 'p2', name: 'Autre', canRead: () => true })], TODAY);
    expect(r.groups.find((g) => g.key === 'modules')!.lines.map((l) => [l.projectId, l.ref])).toEqual([
      ['p2', 'RQ-1'],
      ['p2', 'RQ-2'],
    ]);
  });

  it('un risque dont la revue est cachée ne devient pas « déjà placé » : son échéance proche reste dans son groupe', () => {
    const r = computeReminders([project({ canRead: () => false })], TODAY);
    expect(refs(r, 'soon')).toContain('RQ-5');
    expect(r.groups.flatMap((g) => g.lines).some((l) => l.title.startsWith('Revue du risque'))).toBe(false);
  });
});

describe('cycle d’import rompu (relance 1, M2)', () => {
  it('`src/core/raid/review.ts` n’importe plus `reminders/compute` ; les types des aides sont dans un fichier sans dépendance sur le calcul', async () => {
    const { readFileSync } = await import('node:fs');
    const imports = (f: string) => [...readFileSync(f, 'utf8').matchAll(/from '([^']+)'/g)].map((m) => m[1]);
    expect(imports('src/core/raid/review.ts').filter((i) => i!.includes('reminders/compute'))).toEqual([]);
    for (const f of ['src/core/reminders/module-deadlines.ts', 'src/core/reminders/work.ts']) {
      expect([f, imports(f).filter((i) => i!.includes('compute') || i!.includes('raid'))]).toEqual([f, []]);
    }
    // La liste reste fermée dans `compute.ts`.
    expect(readFileSync('src/core/reminders/compute.ts', 'utf8')).toMatch(/export const MODULE_DEADLINES\b/);
  });

  it('les aides du compte restent une seule règle : `compute.ts` rend celles de `work.ts`', async () => {
    const compute = await import('../../src/core/reminders/compute');
    const work = await import('../../src/core/reminders/work');
    expect(compute.reminderWork).toBe(work.reminderWork);
    expect(compute.assigneeOf).toBe(work.assigneeOf);
    expect(compute.SOON_DAYS).toBe(work.SOON_DAYS);
  });
});
