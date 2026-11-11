/**
 * SM-17 — documents attendus : fonctions pures de `domain/obligations.ts` (UC-20, UC-22 ; critères (2), (3), (4), (7) du plan ;
 * D-139 Q-FOURNI, ARB-I-09). Aucun module d'écran, aucun accès réseau : définitions et éléments construits ici.
 */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod } from '../../src/core/methods/builtin';
import { interpretMethod } from '../../src/core/domain/method-reader';
import { checkCoverage, INCOMPLETE_CHECK, isItemCheckDetail, partialCheckDetail } from '../../src/core/domain/phases';
import {
  DELIVERABLES_CHECK_MESSAGE,
  deliverableObligations,
  deliverablesCheck,
  deliverableStatuses,
  providesDeliverable,
  statusesAt,
} from '../../src/core/domain/obligations';

type Souple = any; // eslint-disable-line @typescript-eslint/no-explicit-any

/** Méthode v2 : trois étapes ; « cadrage » a un point (et sa sortie), « realisation » n'a que sa sortie, « cloture » ni sortie ni point. */
function methode(): MethodDefinition {
  const d: Souple = structuredClone(phasesMethod);
  d.key = 'user.sm17_unit';
  d.formatVersion = 2;
  d.phases = [
    { key: 'cadrage', label: 'Cadrage', exit: { id: 'sortie_cadrage', label: 'Validation du cadrage', checks: [] }, points: [{ id: 'pt_recette', label: 'Recette prononcée', level: 'required', checks: [] }] },
    { key: 'realisation', label: 'Réalisation', exit: { id: 'sortie_real', label: 'Fin de réalisation', checks: [] } },
    { key: 'cloture', label: 'Clôture' },
  ];
  d.deliverableCategories = [{ id: 'cat_pilotage', label: 'Pilotage' }];
  d.deliverables = [
    { id: 'doc_pv', label: 'Procès-verbal de recette', phase: 'cadrage', point: 'pt_recette', category: 'cat_pilotage', typeKey: 'livrable', obligation: 'required' },
    { id: 'doc_note', label: 'Note de cadrage', phase: 'cadrage', typeKey: 'livrable', obligation: 'required' },
    { id: 'doc_plan', label: 'Planning', phase: 'cadrage', typeKey: 'livrable', obligation: 'optional' },
    { id: 'doc_sortie', label: 'Dossier de sortie', phase: 'realisation', point: 'sortie_real', typeKey: 'livrable', obligation: 'required' },
    { id: 'doc_fiche', label: 'Fiche de demande', phase: 'cloture', typeKey: 'livrable', obligation: 'required' },
    { id: 'doc_bilan', label: 'Bilan du projet', phase: null, typeKey: 'livrable', obligation: 'required' },
    { id: 'doc_off', label: 'Document hors application', phase: 'cadrage', typeKey: 'livrable', obligation: 'required', appliesByDefault: false },
  ];
  return d as MethodDefinition;
}
const DEF = methode();
const MODEL = interpretMethod(DEF);

let n = 0;
/** Élément « livrable » ; `state` : `valide` (done), `abandonne` (cancelled), `a_produire` (todo), `en_redaction` (active). */
const item = (over: Souple = {}): Souple => ({
  id: `it_${++n}`,
  projectId: 'p1',
  typeKey: 'livrable',
  ref: `L-${n}`,
  title: `Titre ${n}`,
  state: 'valide',
  fields: {},
  phase: 'cadrage',
  origin: { kind: 'manual' },
  deletedAt: null,
  methodElement: 'doc_pv',
  ...over,
});
const doc = (id: string) => DEF.deliverables!.find((d: Souple) => d.id === id)!;

describe('SM-17 — où chaque document est contrôlé', () => {
  const at = (id: string) => deliverableObligations(MODEL).find((o) => o.deliverable.id === id)!;

  it('point cité : ce point ; sans point : la sortie de l’étape ; fin de projet : la clôture', () => {
    expect(at('doc_pv').checkpoint).toEqual({ kind: 'point', phaseKey: 'cadrage', pointId: 'pt_recette' });
    expect(at('doc_note').checkpoint).toEqual({ kind: 'exit', phaseKey: 'cadrage', pointId: null });
    expect(at('doc_sortie').checkpoint).toEqual({ kind: 'exit', phaseKey: 'realisation', pointId: null });
    expect(at('doc_bilan').checkpoint).toEqual({ kind: 'closure', phaseKey: null, pointId: null });
  });

  it('étape sans sortie ni point : simple rappel, jamais un contrôle', () => {
    expect(at('doc_fiche').checkpoint).toEqual({ kind: 'reminder', phaseKey: 'cloture', pointId: null });
  });

  it('obligation, catégorie nommée ; un document qui ne s’applique pas d’office est écarté', () => {
    expect(at('doc_pv')).toMatchObject({ required: true, categoryLabel: 'Pilotage' });
    expect(at('doc_plan')).toMatchObject({ required: false, categoryLabel: null });
    expect(deliverableObligations(MODEL).some((o) => o.deliverable.id === 'doc_off')).toBe(false);
  });

  it('une méthode du format 1 n’a aucun document attendu (versions publiées inchangées, critère (7))', () => {
    expect(deliverableObligations(interpretMethod(structuredClone(phasesMethod)))).toEqual([]);
    expect(deliverablesCheck(deliverableStatuses(interpretMethod(structuredClone(phasesMethod)), [item()]))).toBeNull();
  });
});

describe('SM-17 (2) (3) — « fourni » : seul un document réussi compte', () => {
  it('Validé (catégorie « fait ») fournit ; Abandonné, à produire, en rédaction, sans état, supprimé, autre sorte, autre document : non', () => {
    const d = doc('doc_pv');
    expect(providesDeliverable(DEF, d, item({ state: 'valide' }))).toBe(true);
    expect(providesDeliverable(DEF, d, item({ state: 'abandonne' }))).toBe(false);
    expect(providesDeliverable(DEF, d, item({ state: 'a_produire' }))).toBe(false);
    expect(providesDeliverable(DEF, d, item({ state: 'en_redaction' }))).toBe(false);
    expect(providesDeliverable(DEF, d, item({ state: null }))).toBe(false);
    expect(providesDeliverable(DEF, d, item({ deletedAt: '2026-11-10T10:00:00Z' }))).toBe(false);
    expect(providesDeliverable(DEF, d, item({ typeKey: 'action', state: 'terminee' }))).toBe(false);
    expect(providesDeliverable(DEF, d, item({ methodElement: 'doc_note' }))).toBe(false);
    expect(providesDeliverable(DEF, d, item({ methodElement: null }))).toBe(false);
    expect(providesDeliverable(DEF, d, item({ methodElement: undefined }))).toBe(false);
  });

  it('« Terminé » du Kanban, archivage et étape de rattachement n’y changent rien : seul l’état de l’élément est lu', () => {
    const d = doc('doc_pv');
    const base = item({ state: 'a_produire' });
    expect(providesDeliverable(DEF, d, { ...base, fields: { termine: true, done: true, archived: true }, phase: 'realisation' })).toBe(false);
    expect(providesDeliverable(DEF, d, { ...item({ state: 'valide' }), phase: null })).toBe(true);
  });

  it('un même document porté par deux éléments : fourni dès que l’un est réussi ; les éléments sont rendus par état', () => {
    const a = item({ state: 'abandonne' });
    const b = item({ state: 'valide' });
    const s = deliverableStatuses(MODEL, [a, b]).find((x) => x.obligation.deliverable.id === 'doc_pv')!;
    expect(s.provided).toBe(true);
    expect(s.carrierIds).toEqual([a.id, b.id]);
    expect(s.providedIds).toEqual([b.id]);
  });
});

describe('SM-17 — un prérequis de plus, à la forme existante', () => {
  const statusesOfPoint = (items: Souple[]) => statusesAt(deliverableStatuses(MODEL, items), { kind: 'point', phaseKey: 'cadrage', pointId: 'pt_recette' });

  it('« Recette prononcée » : le procès-verbal manque → prérequis non rempli, nommé, jamais chiffré à tort', () => {
    const c = deliverablesCheck(statusesOfPoint([]))!;
    expect(c).toMatchObject({ message: DELIVERABLES_CHECK_MESSAGE, ok: false, failing: [] });
    expect(c.detail).toBe('0 sur 1 fourni. Manquant : « Procès-verbal de recette ».');
  });

  it('procès-verbal « Abandonné » : pas fourni ; « Validé » : fourni', () => {
    expect(deliverablesCheck(statusesOfPoint([item({ state: 'abandonne' })]))!.ok).toBe(false);
    const ok = deliverablesCheck(statusesOfPoint([item({ state: 'valide' })]))!;
    expect(ok).toMatchObject({ ok: true, detail: '1 sur 1 fourni.' });
  });

  it('seuls les documents obligatoires comptent ; plusieurs manquants sont tous nommés', () => {
    const at = statusesAt(deliverableStatuses(MODEL, [item({ methodElement: 'doc_note' })]), { kind: 'exit', phaseKey: 'cadrage' });
    expect(at.map((s) => s.obligation.deliverable.id)).toEqual(['doc_note', 'doc_plan']);
    expect(deliverablesCheck(at)).toMatchObject({ ok: true, detail: '1 sur 1 fourni.' });
    const sortie = deliverablesCheck(statusesAt(deliverableStatuses(MODEL, []), { kind: 'exit', phaseKey: 'realisation' }))!;
    expect(sortie.ok).toBe(false);
    const fin = deliverablesCheck(statusesAt(deliverableStatuses(MODEL, []), { kind: 'closure' }))!;
    expect(fin.detail).toBe('0 sur 1 fourni. Manquant : « Bilan du projet ».');
  });

  it('un point sans document obligatoire : aucun prérequis', () => {
    expect(deliverablesCheck(statusesAt(deliverableStatuses(MODEL, []), { kind: 'point', phaseKey: 'cadrage', pointId: 'autre' }))).toBeNull();
    expect(deliverablesCheck([])).toBeNull();
  });
});

describe('SM-17 (4) — lecture partielle : nombres des éléments lus, phrase unique', () => {
  const MODEL2 = interpretMethod({ ...structuredClone(DEF), deliverables: [
    { id: 'doc_a', label: 'Document A', phase: 'realisation', typeKey: 'livrable', obligation: 'required' },
    { id: 'doc_b', label: 'Document B', phase: 'realisation', typeKey: 'livrable', obligation: 'required' },
    { id: 'doc_c', label: 'Document C', phase: 'realisation', typeKey: 'livrable', obligation: 'required' },
  ] } as MethodDefinition);
  const a = item({ methodElement: 'doc_a', state: 'valide' });
  const b = item({ methodElement: 'doc_b', state: 'valide' });
  const c1 = item({ methodElement: 'doc_c', state: 'en_redaction' });
  const calcul = () => deliverablesCheck(statusesAt(deliverableStatuses(MODEL2, [a, b, c1]), { kind: 'exit', phaseKey: 'realisation' }))!;

  it('le prérequis déclare sa couverture : tous les éléments qui portent un document attendu', () => {
    const result = calcul();
    expect(result.detail).toBe('2 sur 3 fournis. Manquant : « Document C ».');
    expect(checkCoverage(result)).toMatchObject({ kind: 'deliverables', ids: [a.id, b.id, c1.id], matchingIds: [a.id, b.id] });
  });

  it('un compte qui ne lit qu’une partie : nombres recomptés + phrase ; qui ne lit rien : phrase seule', () => {
    const cov = checkCoverage(calcul())!;
    expect(partialCheckDetail(cov, new Set([a.id]))).toBe('1 sur 3 fournis. ' + INCOMPLETE_CHECK);
    expect(partialCheckDetail(cov, new Set())).toBe(INCOMPLETE_CHECK);
    for (const lu of [new Set([a.id]), new Set([b.id, c1.id]), new Set<string>()]) {
      const texte = partialCheckDetail(cov, lu);
      expect(texte).not.toContain('Document');
      expect(texte).not.toContain(a.title);
    }
  });

  it('texte gardé avec une décision : reconnu comme un texte d’éléments (remplacé par la phrase pour qui ne lit pas tout)', () => {
    expect(isItemCheckDetail('2 sur 3 fournis. Manquant : « Document C ».')).toBe(true);
    expect(isItemCheckDetail('0 sur 1 fourni.')).toBe(true);
    expect(isItemCheckDetail('Conforme.')).toBe(false);
    expect(isItemCheckDetail('Un texte libre sur 3 fournis.')).toBe(false);
  });
});

describe('SM-17 — mesure (bornes du plan : 1 000 documents)', () => {
  it('1 000 documents et 5 000 éléments : état de chaque document ≤ 100 ms', () => {
    const d: Souple = structuredClone(DEF);
    d.deliverables = Array.from({ length: 1000 }, (_, i) => ({ id: `doc_${i}`, label: `Document ${i}`, phase: 'cadrage', typeKey: 'livrable', obligation: 'required' }));
    const model = interpretMethod(d as MethodDefinition);
    const items = Array.from({ length: 5000 }, (_, i) => item({ methodElement: `doc_${i % 1000}`, state: i % 3 === 0 ? 'valide' : 'a_produire' }));
    const t0 = performance.now();
    const statuses = deliverableStatuses(model, items);
    const ms = performance.now() - t0;
    expect(statuses).toHaveLength(1000);
    expect(ms).toBeLessThan(100);
  });
});

describe('g33 (D-195, revue) — éléments encore en cours parmi les porteurs', () => {
  const pv = (items: Souple[]) => deliverableStatuses(MODEL, items).find((x) => x.obligation.deliverable.id === 'doc_pv')!;
  it('un porteur « Abandonné » n’est pas en cours : l’écran peut proposer de recréer le document', () => {
    const a = item({ state: 'abandonne' });
    const st = pv([a]);
    expect(st.carrierIds).toEqual([a.id]);
    expect(st.openCarrierIds).toEqual([]);
  });
  it('témoin : un porteur à produire ou en rédaction est en cours ; un porteur réussi aussi (il fournit)', () => {
    const t = item({ state: 'a_produire' });
    const r = item({ state: 'en_redaction' });
    const a = item({ state: 'abandonne' });
    expect(pv([t, a, r]).openCarrierIds).toEqual([t.id, r.id]);
  });
});

