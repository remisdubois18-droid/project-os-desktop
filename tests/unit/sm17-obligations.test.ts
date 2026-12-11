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
  carrierEvidence,
  evidenceOf,
  withDeliverableEvidence,
  type DocumentEvidenceFacts,
  type EvidenceSources,
} from '../../src/core/domain/obligations';
import { MethodDefinitionV2Schema } from '../../src/core/contracts/method-v2';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';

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
  it('témoin : un porteur à produire ou en rédaction est en cours', () => {
    const t = item({ state: 'a_produire' });
    const r = item({ state: 'en_redaction' });
    const a = item({ state: 'abandonne' });
    expect(pv([t, a, r]).openCarrierIds).toEqual([t.id, r.id]);
  });
});


/* ------------------------------------------------------------------ Mandat D-288, lot 2 point 4 : preuve exigée au jalon (L2.4) */

describe('L2.4-a — le membre « evidence » : facultatif, fermé, absent = déclaration simple', () => {
  it('le schéma accepte les quatre niveaux, refuse une clé inconnue et un niveau inconnu', () => {
    const avec = (evidence: unknown) => {
      const d: Souple = structuredClone(DEF);
      d.deliverables[0].evidence = evidence;
      return MethodDefinitionV2Schema.safeParse(d).success;
    };
    for (const level of ['state', 'file', 'version']) expect(avec({ level }), level).toBe(true);
    expect(avec({ level: 'visa', visaRoles: ['sponsor'], visaOf: 'validated' })).toBe(true);
    expect(avec({ level: 'signature' })).toBe(false);
    expect(avec({ level: 'file', autre: 1 })).toBe(false);
    expect(avec({ level: 'visa', visaOf: 'toutes' })).toBe(false);
  });

  it('absent : niveau « déclaration » ; visa sans cible : la version courante', () => {
    expect(evidenceOf({})).toEqual({ level: 'state', visaRoles: [], visaOf: 'current' });
    expect(evidenceOf({ evidence: { level: 'visa', visaRoles: ['a'] } })).toEqual({ level: 'visa', visaRoles: ['a'], visaOf: 'current' });
    // Des rôles sans le niveau « visa » ne sont jamais lus.
    expect(evidenceOf({ evidence: { level: 'file', visaRoles: ['a'] } }).visaRoles).toEqual([]);
  });

  it('les méthodes fournies ne portent aucune preuve : leur lecture et leurs obligations ne changent pas (L2.4-i)', () => {
    expect(JSON.stringify(DEF)).not.toContain('"evidence"');
    expect(deliverableStatuses(MODEL, [item()]).every((x) => x.evidence.level === 'state' && x.evidence.gaps.length === 0)).toBe(true);
  });

  it('Studio : régler, changer et retirer la preuve ; rôle neuf inconnu refusé ; « déclaration » retire le membre', () => {
    const d: Souple = structuredClone(DEF);
    d.projectRoles = [{ key: 'sponsor', label: 'Sponsor' }];
    const r1 = withDeliverableEvidence(d, 'doc_pv', { level: 'visa', visaRoles: ['sponsor', 'sponsor'], visaOf: 'validated' });
    expect('def' in r1 && r1.def.deliverables!.find((x) => x.id === 'doc_pv')!.evidence).toEqual({ level: 'visa', visaRoles: ['sponsor'], visaOf: 'validated' });
    expect(withDeliverableEvidence(d, 'doc_pv', { level: 'visa', visaRoles: ['comite'] })).toEqual({ refused: 'Ce rôle de projet n’existe pas dans la méthode.' });
    const r2 = withDeliverableEvidence((r1 as { def: MethodDefinition }).def, 'doc_pv', { level: 'file', visaRoles: ['sponsor'] });
    expect('def' in r2 && r2.def.deliverables!.find((x) => x.id === 'doc_pv')!.evidence).toEqual({ level: 'file' });
    const r3 = withDeliverableEvidence((r2 as { def: MethodDefinition }).def, 'doc_pv', { level: 'state' });
    expect('def' in r3 && 'evidence' in r3.def.deliverables!.find((x) => x.id === 'doc_pv')!).toBe(false);
    expect(withDeliverableEvidence(d, 'inconnu', null)).toEqual({ refused: 'Ce document n’existe plus.' });
  });

  it('validation : visa sans rôle, rôle absent, rôles sans niveau visa, sorte sans fichier : bloquants, au chemin du membre', () => {
    const d: Souple = structuredClone(DEF);
    d.projectRoles = [{ key: 'sponsor', label: 'Sponsor' }];
    const issues = (evidence: unknown, documentaire = true) => {
      const x: Souple = structuredClone(d);
      x.deliverables[0].evidence = evidence;
      if (documentaire) x.objectTypes.find((t: Souple) => t.key === 'livrable').traits.push('document');
      return validateMethodDefinition(x).issues.filter((i: Souple) => String(i.path).includes('evidence'));
    };
    expect(issues({ level: 'visa', visaRoles: [] }).map((i: Souple) => i.path)).toEqual(['deliverables[0].evidence.visaRoles']);
    expect(issues({ level: 'visa', visaRoles: ['comite'] })[0]!.message).toContain('rôle de projet absent');
    expect(issues({ level: 'visa', visaRoles: ['sponsor'] })).toEqual([]);
    expect(issues({ level: 'state', visaOf: 'current' })[0]!.path).toBe('deliverables[0].evidence.level');
    // « livrable » de la méthode fournie n'a pas le trait « document » : aucune pièce ne peut y être déposée.
    expect(issues({ level: 'file' }, false)[0]!.message).toContain('ne porte pas de fichier');
    expect(issues({ level: 'state' }, false)).toEqual([]);
  });
});

describe('L2.4-c à L2.4-g — jugement d’un porteur (une seule règle, lue par le noyau et par l’écran)', () => {
  const role = (person: string | null, accountId: string | null = null): Pick<EvidenceSources, 'role'> => ({ role: (key) => ({ key, label: 'Sponsor', person, accountId }) });
  const facts = (over: Partial<DocumentEvidenceFacts> = {}): DocumentEvidenceFacts => ({ versions: 1, currentVersion: 1, lastValidatedVersion: 1, circuits: [], ...over });
  const visa = (version: number, verdict: string | null, accountId: string | null = 'acc_lucie', name = 'Lucie', state: 'open' | 'closed' | 'withdrawn' = 'open') => ({ version, state, reviewers: [{ accountId, name, verdict }] });
  const VISA = { evidence: { level: 'visa' as const, visaRoles: ['sponsor'] } };

  it('pièce : aucun fichier, puis fichier ; pièce illisible : jamais fournie (repli fermé)', () => {
    const d = { evidence: { level: 'file' as const } };
    expect(carrierEvidence(d, true, facts({ versions: 0, currentVersion: null }), undefined).gaps.map((g) => g.kind)).toEqual(['file']);
    expect(carrierEvidence(d, true, facts(), undefined)).toEqual({ gaps: [], version: 1 });
    expect(carrierEvidence(d, true, undefined, undefined).gaps.map((g) => g.kind)).toEqual(['unreadable']);
    expect(carrierEvidence(d, false, facts(), undefined).gaps.map((g) => g.kind)).toEqual(['state']);
  });

  it('version identifiée : version à examiner, validation avant tout fichier ; preuve = la version validée', () => {
    const d = { evidence: { level: 'version' as const } };
    expect(carrierEvidence(d, true, facts({ currentVersion: 3, versions: 3, lastValidatedVersion: 3 }), undefined)).toEqual({ gaps: [], version: 3 });
    expect(carrierEvidence(d, true, facts({ currentVersion: 2, versions: 2 }), undefined).gaps[0]!.text).toBe('version 2 à examiner, la version validée est la 1');
    expect(carrierEvidence(d, true, facts({ lastValidatedVersion: null }), undefined).gaps.map((g) => g.kind)).toEqual(['validation']);
  });

  it('visa de la version courante : V1 visée puis V2 créée → manquant sur V2, « visé en version 1 seulement » ; V2 visée → preuve V2', () => {
    const lucie = role('Lucie', 'acc_lucie');
    expect(carrierEvidence(VISA, true, facts({ circuits: [visa(1, 'favorable')] }), lucie)).toEqual({ gaps: [], version: 1 });
    // V2 validée (repassée à « fait ») mais pas encore visée.
    const v2 = facts({ versions: 2, currentVersion: 2, lastValidatedVersion: 2, circuits: [visa(1, 'favorable', 'acc_lucie', 'Lucie', 'closed')] });
    expect(carrierEvidence(VISA, true, v2, lucie).gaps.map((g) => g.text)).toEqual(['visa de Lucie (« Sponsor ») manquant sur la version 2, visé en version 1 seulement']);
    expect(carrierEvidence(VISA, true, { ...v2, circuits: [visa(2, 'favorable_with_reserves'), ...v2.circuits!] }, lucie)).toEqual({ gaps: [], version: 2 });
  });

  it('relecture de j2 — visas = version identifiée + visas : sans version validée, ou V2 visée mais à examiner, pas de preuve', () => {
    const lucie = role('Lucie', 'acc_lucie');
    // Passé à « fait » avant le dépôt du fichier, puis V1 visée : le niveau « version » le refuse, le niveau « visas » aussi.
    const avantFichier = facts({ lastValidatedVersion: null, circuits: [visa(1, 'favorable')] });
    expect(carrierEvidence(VISA, true, avantFichier, lucie)).toEqual({ gaps: [{ kind: 'validation', text: 'aucune version validée : passé à « fait » avant le dépôt du fichier' }], version: null });
    expect(carrierEvidence({ evidence: { level: 'visa', visaRoles: ['sponsor'], visaOf: 'validated' } }, true, avantFichier, lucie).version).toBeNull();
    // V2 arrivée après la validation de V1, visée, pas encore validée : à examiner.
    const v2Visee = facts({ versions: 2, currentVersion: 2, lastValidatedVersion: 1, circuits: [visa(2, 'favorable')] });
    expect(carrierEvidence(VISA, true, v2Visee, lucie)).toEqual({ gaps: [{ kind: 'review', text: 'version 2 à examiner, la version validée est la 1' }], version: null });
    // Visas de la version validée : la V2 ne change rien (choix de l'auteur, L2.4-g).
    expect(carrierEvidence({ evidence: { level: 'visa', visaRoles: ['sponsor'], visaOf: 'validated' } }, true, facts({ versions: 2, currentVersion: 2, circuits: [visa(1, 'favorable')] }), lucie)).toEqual({ gaps: [], version: 1 });
  });

  it('visa de la version validée : la V1 validée et visée reste la preuve après une V2', () => {
    const d = { evidence: { level: 'visa' as const, visaRoles: ['sponsor'], visaOf: 'validated' as const } };
    expect(carrierEvidence(d, true, facts({ versions: 2, currentVersion: 2, circuits: [visa(1, 'favorable')] }), role('Lucie', 'acc_lucie'))).toEqual({ gaps: [], version: 1 });
  });

  it('identité : compte attribué → même compte (un homonyme ne compte pas) ; sans compte → même nom, relecteur sans compte', () => {
    expect(carrierEvidence(VISA, true, facts({ circuits: [visa(1, 'favorable', 'acc_autre', 'Lucie')] }), role('Lucie', 'acc_lucie')).gaps.map((g) => g.kind)).toEqual(['visa']);
    expect(carrierEvidence(VISA, true, facts({ circuits: [visa(1, 'favorable', null, ' Dominique  Durand')] }), role('Dominique Durand')).gaps).toEqual([]);
    expect(carrierEvidence(VISA, true, facts({ circuits: [visa(1, 'favorable', 'acc_x', 'Dominique Durand')] }), role('Dominique Durand')).gaps.map((g) => g.kind)).toEqual(['visa']);
  });

  it('défavorable, circuit retiré, rôle non attribué, visas illisibles : jamais une preuve', () => {
    const lucie = role('Lucie', 'acc_lucie');
    expect(carrierEvidence(VISA, true, facts({ circuits: [visa(1, 'unfavorable')] }), lucie).gaps[0]!.text).toBe('visa défavorable de Lucie (« Sponsor ») sur la version 1');
    expect(carrierEvidence(VISA, true, facts({ circuits: [visa(1, 'favorable', 'acc_lucie', 'Lucie', 'withdrawn')] }), lucie).gaps.map((g) => g.kind)).toEqual(['visa']);
    expect(carrierEvidence(VISA, true, facts(), role(null)).gaps[0]!.text).toBe('rôle « Sponsor » non attribué');
    expect(carrierEvidence(VISA, true, facts({ circuits: undefined }), lucie).gaps.map((g) => g.kind)).toEqual(['unreadable']);
  });

  it('L2.4-h : le prérequis dit le manque entre parenthèses ; un porteur suffit, la couverture compte les porteurs qui font preuve', () => {
    const d: Souple = structuredClone(DEF);
    d.deliverables = [{ id: 'doc_pv', label: 'Procès-verbal de recette', phase: 'cadrage', point: 'pt_recette', typeKey: 'livrable', obligation: 'required', evidence: { level: 'file' } }];
    const model = interpretMethod(d as MethodDefinition);
    const a = item({ state: 'valide' });
    const b = item({ state: 'en_redaction' });
    const sources = (m: [string, DocumentEvidenceFacts][]): EvidenceSources => ({ documents: new Map(m), role: role(null).role });
    const at = { kind: 'point', phaseKey: 'cadrage', pointId: 'pt_recette' } as const;
    const sans = deliverablesCheck(statusesAt(deliverableStatuses(model, [a, b], undefined, undefined, sources([[a.id, facts({ versions: 0, currentVersion: null })]])), at))!;
    expect(sans.detail).toBe('0 sur 1 fourni. Manquant : « Procès-verbal de recette » (aucun fichier déposé).');
    expect(isItemCheckDetail(sans.detail)).toBe(true);
    const avec = deliverableStatuses(model, [a, b], undefined, undefined, sources([[b.id, facts()], [a.id, facts()]]));
    expect(avec[0]).toMatchObject({ provided: true, providedIds: [a.id], evidence: { level: 'file', gaps: [], proof: { itemId: a.id, version: 1 } } });
    // Sans sources (module absent) : jamais fourni.
    expect(deliverableStatuses(model, [a])[0]!.provided).toBe(false);
  });

  it('relecture de j2 (D-267) — raison selon le lecteur : faits, sans les faits (texte de l’écran), texte gardé avec une décision', () => {
    const d: Souple = structuredClone(DEF);
    d.projectRoles = [{ key: 'sponsor', label: 'Sponsor' }];
    d.deliverables = [{ id: 'doc_pv', label: 'Procès-verbal de recette', phase: 'cadrage', point: 'pt_recette', typeKey: 'livrable', obligation: 'required', evidence: { level: 'visa', visaRoles: ['sponsor'] } }];
    const model = interpretMethod(d as MethodDefinition);
    const a = item({ state: 'valide' });
    const sources: EvidenceSources = { documents: new Map([[a.id, facts({ circuits: [visa(1, 'unfavorable')] })]]), role: role('Lucie', 'acc_lucie').role };
    const statuses = statusesAt(deliverableStatuses(model, [a], undefined, undefined, sources), { kind: 'point', phaseKey: 'cadrage', pointId: 'pt_recette' });
    expect(statuses[0]!.evidence.gapsWithoutFacts.map((g) => g.kind)).toEqual(['unreadable']);
    const lu = deliverablesCheck(statuses)!;
    expect(lu.detail).toBe('0 sur 1 fourni. Manquant : « Procès-verbal de recette » (visa défavorable de Lucie (« Sponsor ») sur la version 1).');
    const sansFaits = deliverablesCheck(statuses, 'withoutFacts')!;
    expect(sansFaits).toMatchObject({ ok: false, detail: '0 sur 1 fourni. Manquant : « Procès-verbal de recette » (pièce non vérifiable avec vos droits ou sur ce poste).' });
    // Même texte que l'écran pour ce compte (lectures refusées : aucun fait).
    expect(sansFaits.detail).toBe(deliverablesCheck(statusesAt(deliverableStatuses(model, [a], undefined, undefined, { ...sources, documents: new Map() }), { kind: 'point', phaseKey: 'cadrage', pointId: 'pt_recette' }))!.detail);
    const garde = deliverablesCheck(statuses, 'record')!;
    expect(garde.detail).toBe('0 sur 1 fourni. Manquant : « Procès-verbal de recette » (preuve exigée : visas nominatifs).');
    expect(isItemCheckDetail(garde.detail)).toBe(true);
    for (const t of [sansFaits.detail, garde.detail]) for (const secret of ['Lucie', 'défavorable', 'version']) expect(t).not.toContain(secret);
  });
});
