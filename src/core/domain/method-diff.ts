/**
 * « Ce qui change » entre deux versions d'une méthode (SM-16, §25-§26) — fonction pure : aucun écran, aucun appel au serveur,
 * aucun import de React ni de zod ; elle ne lit que deux définitions déjà lisibles et ne les modifie pas.
 *
 * Identité des éléments :
 * - par identifiant (format 2) : documents et réunions attendus, règles de la méthode, catégories, points de validation ;
 * - par clé (formats 1 et 2) : étapes, types d'éléments, champs, statuts, vues, rôles de projet ;
 * - la sortie d'une étape et la clôture sont rattachées à leur étape (ou au projet) ; leurs prérequis n'ont pas d'identifiant
 *   en format 1 : comparés PAR POSITION ET PAR CONTENU (limite écrite, dite à l'écran : `checksByPosition`).
 * Un élément dont l'identifiant change est retiré puis ajouté : aucune fausse continuité (ARB-I-12).
 *
 * Le résultat ne porte que des NOMS AFFICHÉS (les libellés des deux versions) : jamais un identifiant ni une clé. Un élément
 * sans libellé est désigné par son rang (« n° 2 »). Une passe, tables de recherche : le temps reste linéaire.
 */
import type { FieldDef, MethodDefinition, PhaseCheck } from '../contracts/method';
import { jsonEqual } from './canonical';
import { plural } from './text';
import { autoCreateText } from './auto-create';
import { EVIDENCE_LABELS, evidenceOf } from './obligations';

/** Option des réserves d'un visa (j2b, D-291 Q14), dite dans la comparaison : « accepté » (défaut, membre absent) ou « exclu ». */
const RESERVES_WORDS = { accepted: 'accepté', excluded: 'exclu' } as const;

export type ChangeKind = 'step' | 'type' | 'field' | 'state' | 'role' | 'view' | 'category' | 'document' | 'meeting' | 'rule' | 'point' | 'setting';
export type ChangeType = 'added' | 'removed' | 'modified' | 'renamed';

export interface MethodChange {
  kind: ChangeKind;
  change: ChangeType;
  /** Nom affiché (jamais un identifiant ni une clé) ; « n° 2 » quand l'élément n'a pas de libellé (`unnamed`). */
  name: string;
  unnamed?: boolean;
  /** Nom d'avant (renommage). */
  before?: string;
  /** Où l'élément se trouve, en mots (« étape « Cadrage » », « Fiche du projet »). */
  where?: string;
  /** Ce qui change, en mots simples. */
  details: string[];
}

export interface MethodChanges {
  changes: MethodChange[];
  /** L'ordre relatif des étapes communes a changé. */
  stepOrderChanged: boolean;
  /** Des prérequis sans nom ont été comparés par position : la limite est dite à l'écran. */
  checksByPosition: boolean;
}

const q = (s: string): string => `« ${s} »`;
const same = jsonEqual;

interface Split<T> {
  added: T[];
  removed: T[];
  common: [T, T][];
}
/** Partage deux listes par identité ; un identifiant en double garde sa première occurrence. */
function split<T>(a: readonly T[] | undefined, b: readonly T[] | undefined, idOf: (x: T) => string): Split<T> {
  const mapA = new Map<string, T>();
  for (const x of a ?? []) if (!mapA.has(idOf(x))) mapA.set(idOf(x), x);
  const seen = new Set<string>();
  const out: Split<T> = { added: [], removed: [], common: [] };
  for (const x of b ?? []) {
    const id = idOf(x);
    if (seen.has(id)) continue;
    seen.add(id);
    const old = mapA.get(id);
    if (old === undefined) out.added.push(x);
    else out.common.push([old, x]);
  }
  for (const [id, x] of mapA) if (!seen.has(id)) out.removed.push(x);
  return out;
}

export function diffMethods(before: MethodDefinition, after: MethodDefinition): MethodChanges {
  const changes: MethodChange[] = [];
  let checksByPosition = false;
  const push = (c: MethodChange) => void changes.push(c);

  /** Noms affichés d'une version : étape, type d'élément, champ du projet, point, catégorie. */
  const names = (d: MethodDefinition) => {
    const step = new Map(d.phases.map((p) => [p.key, p.label] as const));
    const type = new Map(d.objectTypes.map((t) => [t.key, t.label] as const));
    const point = new Map<string, string>();
    for (const p of d.phases) for (const x of p.points ?? []) point.set(x.id, x.label);
    const category = new Map((d.deliverableCategories ?? []).map((c) => [c.id, c.label] as const));
    const field = new Map(d.projectFields.map((f) => [f.key, f.label] as const));
    const role = new Map((d.projectRoles ?? []).map((r) => [r.key, r.label] as const));
    return {
      step: (k: string | null | undefined) => (k == null ? 'clôture du projet' : (step.get(k) ?? 'étape inconnue')),
      type: (k: string) => type.get(k) ?? 'type d’élément inconnu',
      point: (k: string | undefined) => (k === undefined ? 'aucun' : (point.get(k) ?? 'point inconnu')),
      category: (k: string | undefined) => (k === undefined ? 'aucune' : (category.get(k) ?? 'catégorie inconnue')),
      field: (k: string) => field.get(k) ?? 'champ inconnu',
      role: (k: string | undefined) => (k === undefined ? 'aucun' : (role.get(k) ?? 'rôle inconnu')),
    };
  };
  const nb = names(before);
  const na = names(after);

  /** Ajoute les changements d'une liste d'éléments identifiés : le même gabarit pour tous les genres. */
  const run = <T>(
    kind: ChangeKind,
    a: readonly T[] | undefined,
    b: readonly T[] | undefined,
    idOf: (x: T) => string,
    labelOf: (x: T) => string | undefined,
    compare: (x: T, y: T) => string[],
    where?: string,
  ) => {
    const s = split(a, b, idOf);
    const rankA = new Map((a ?? []).map((x, i) => [idOf(x), i + 1] as const));
    const rankB = new Map((b ?? []).map((x, i) => [idOf(x), i + 1] as const));
    const nameOf = (x: T, rank: Map<string, number>) => {
      const l = labelOf(x);
      return l !== undefined && l !== '' ? { name: l } : { name: `n° ${rank.get(idOf(x)) ?? 0}`, unnamed: true as const };
    };
    const base = (change: ChangeType, nm: { name: string; unnamed?: true }): MethodChange => ({
      kind,
      change,
      name: nm.name,
      ...(nm.unnamed ? { unnamed: true } : {}),
      ...(where !== undefined ? { where } : {}),
      details: [],
    });
    for (const x of s.added) push(base('added', nameOf(x, rankB)));
    for (const x of s.removed) push(base('removed', nameOf(x, rankA)));
    for (const [x, y] of s.common) {
      const lx = labelOf(x);
      const ly = labelOf(y);
      const renamed = lx !== ly && ly !== undefined && ly !== '' && lx !== undefined && lx !== '';
      const details = compare(x, y);
      if (!renamed && details.length === 0) continue;
      const c = base(renamed ? 'renamed' : 'modified', nameOf(y, rankB));
      if (renamed) c.before = lx!;
      c.details = details;
      push(c);
    }
  };

  /* ------------------------------------------------------------------ Étapes */
  run(
    'step',
    before.phases,
    after.phases,
    (p) => p.key,
    (p) => p.label,
    (a, b) => {
      const d: string[] = [];
      if ((a.description ?? '') !== (b.description ?? '')) d.push('description modifiée');
      if (a.suggestedDurationDays !== b.suggestedDurationDays) d.push(`durée indicative : ${days(a.suggestedDurationDays)} → ${days(b.suggestedDurationDays)}`);
      if (a.ownerRole !== b.ownerRole) d.push(`rôle responsable : ${nb.role(a.ownerRole)} → ${na.role(b.ownerRole)}`);
      if (a.endField !== b.endField) d.push('date reprise de la fiche du projet modifiée');
      if (!same((a as { color?: unknown }).color, (b as { color?: unknown }).color)) d.push('couleur modifiée');
      if (!same(a.deliverableTypes, b.deliverableTypes)) d.push('types d’éléments attendus modifiés');
      return d;
    },
  );
  const commonKeys = new Set(split(before.phases, after.phases, (p) => p.key).common.map(([p]) => p.key));
  const seqA = before.phases.filter((p) => commonKeys.has(p.key)).map((p) => p.key);
  const seqB = after.phases.filter((p) => commonKeys.has(p.key)).map((p) => p.key);
  const stepOrderChanged = seqA.some((k, i) => k !== seqB[i]);

  /* ----------------------------------------------- Types d'éléments et champs */
  run(
    'type',
    before.objectTypes,
    after.objectTypes,
    (t) => t.key,
    (t) => t.label,
    (a, b) => {
      const d: string[] = [];
      if (a.pluralLabel !== b.pluralLabel || (a.description ?? '') !== (b.description ?? '') || a.titleLabel !== b.titleLabel) d.push('noms ou description modifiés');
      if (!same(a.traits, b.traits)) d.push('usages modifiés');
      if (a.refPrefix !== b.refPrefix) d.push('préfixe de référence modifié');
      if (!same(a.roles, b.roles)) d.push('rôles des champs modifiés');
      if (!same(a.rules, b.rules)) d.push('contrôles modifiés');
      if (!same(a.form, b.form)) d.push('mise en page modifiée');
      if (!same(a.rollups, b.rollups)) d.push('totaux modifiés');
      return d;
    },
  );
  for (const [a, b] of split(before.objectTypes, after.objectTypes, (t) => t.key).common) {
    run('field', a.fields, b.fields, (f) => f.key, (f) => f.label, (x, y) => fieldDetails(x, y), `type d’élément ${q(b.label)}`);
  }
  run('field', before.projectFields, after.projectFields, (f) => f.key, (f) => f.label, (x, y) => fieldDetails(x, y), 'Fiche du projet');
  if (!same(before.projectRules ?? [], after.projectRules ?? [])) push({ kind: 'setting', change: 'modified', name: 'Contrôles de la fiche du projet', details: [] });

  /* ----------------------------------------------------------------- Statuts */
  for (const [a, b] of split(before.workflows, after.workflows, (w) => w.key).common) {
    run('state', a.states, b.states, (s) => s.key, (s) => s.label, (x, y) => {
      const d: string[] = [];
      if (x.category !== y.category) d.push('catégorie modifiée');
      if (x.description !== y.description) d.push('consigne modifiée');
      if (x.maxDays !== y.maxDays) d.push(`durée conseillée : ${x.maxDays ? plural(x.maxDays, 'jour', 'jours') : 'aucune'} → ${y.maxDays ? plural(y.maxDays, 'jour', 'jours') : 'aucune'}`);
      if (x.limitField !== y.limitField) d.push('limite de sa colonne, prise dans la fiche du projet, modifiée');
      const others = ({ at: _at, limitField: _limit, ...s }: typeof x) => ({ ...s, label: '', category: '', description: '', maxDays: 0 });
      if (!same(others(x), others(y))) d.push('autres réglages modifiés');
      return d;
    }, `statuts de ${q(b.label)}`);
    if (!same(a.transitions, b.transitions) || a.initial !== b.initial) push({ kind: 'setting', change: 'modified', name: `Transitions de ${q(b.label)}`, details: [] });
    // Déplacer une case range tout le dessin (D-686) : une seule ligne, pas une par statut.
    if (split(a.states, b.states, (s) => s.key).common.some(([x, y]) => !same(x.at ?? null, y.at ?? null)) || !same(a.anyAt ?? null, b.anyAt ?? null)) push({ kind: 'setting', change: 'modified', name: `Dessin des statuts de ${q(b.label)}`, details: [] });
  }
  for (const w of split(before.workflows, after.workflows, (x) => x.key).added) push({ kind: 'setting', change: 'added', name: `Statuts de ${q(w.label)}`, details: [] });
  for (const w of split(before.workflows, after.workflows, (x) => x.key).removed) push({ kind: 'setting', change: 'removed', name: `Statuts de ${q(w.label)}`, details: [] });

  /* ------------------------------------------------------------ Rôles, vues */
  run('role', before.projectRoles, after.projectRoles, (r) => r.key, (r) => r.label, (a, b) => ((a.description ?? '') === (b.description ?? '') ? [] : ['description modifiée']));
  run('view', before.views, after.views, (v) => v.key, (v) => v.label, (a, b) => {
    const d: string[] = [];
    if (a.kind !== b.kind) d.push('genre de vue modifié');
    if (!same(a.typeKeys, b.typeKeys)) d.push('types d’éléments montrés modifiés');
    if (!same(a.columns, b.columns)) d.push('colonnes modifiées');
    if (a.imageField !== b.imageField) d.push('image des fiches modifiée');
    if (!same(a.showWhen, b.showWhen)) d.push('condition de la vue modifiée');
    if (!same(a.showPeriod, b.showPeriod)) d.push('période de la vue modifiée');
    if (!same([a.sort, a.groupBy, a.hideClosed], [b.sort, b.groupBy, b.hideClosed])) d.push('tri ou regroupement de départ modifié');
    return d;
  });

  /* --------------------------------------------- Catégories, documents, réunions */
  run('category', before.deliverableCategories, after.deliverableCategories, (c) => c.id, (c) => c.label, () => []);
  run(
    'document',
    before.deliverables,
    after.deliverables,
    (d) => d.id,
    (d) => d.label,
    (a, b) => {
      const d: string[] = [];
      if (a.obligation !== b.obligation) d.push(`obligation : ${OBLIGATION[a.obligation]} → ${OBLIGATION[b.obligation]}`);
      if (a.phase !== b.phase) d.push(`étape : ${nb.step(a.phase)} → ${na.step(b.phase)}`);
      if (a.point !== b.point) d.push(`point de validation : ${nb.point(a.point)} → ${na.point(b.point)}`);
      if (a.category !== b.category) d.push(`catégorie : ${nb.category(a.category)} → ${na.category(b.category)}`);
      if (a.typeKey !== b.typeKey) d.push(`type d’élément : ${nb.type(a.typeKey)} → ${na.type(b.typeKey)}`);
      if ((a.appliesByDefault ?? true) !== (b.appliesByDefault ?? true)) d.push(DEFAULT[String(b.appliesByDefault ?? true) as 'true' | 'false']);
      if ((a.description ?? '') !== (b.description ?? '')) d.push('description modifiée');
      if (!same(a.autoCreate, b.autoCreate)) d.push(`création dans le projet : ${autoCreateText(a, 'deliverable')} → ${autoCreateText(b, 'deliverable')}`);
      // Mandat D-288, tranche j2 (L2.4) : la preuve exigée au jalon fait partie de la comparaison des versions (passage de la coordination).
      if (!same(a.evidence ?? null, b.evidence ?? null)) {
        const level = (x: typeof a) => EVIDENCE_LABELS[x.evidence?.level ?? 'state'];
        // Mandat D-288, tranche v4-suites (B, passage j2b P2) : seule l'option des réserves (absente = acceptées) change : dite en mots.
        const reserves = (x: typeof a) => evidenceOf(x).reserves ?? 'accepted';
        const withoutReserves = (x: typeof a) => (x.evidence ? { ...x.evidence, reserves: undefined } : null);
        // `accepted` écrit et membre absent disent la même chose : aucune différence (relecture de v4-suites).
        const sameRest = same(withoutReserves(a), withoutReserves(b));
        if (level(a) !== level(b)) d.push(`preuve exigée : ${level(a)} → ${level(b)}`);
        else if (!sameRest) d.push('preuve exigée modifiée');
        else if (reserves(a) !== reserves(b)) d.push(`visa avec réserves : ${RESERVES_WORDS[reserves(a)]} → ${RESERVES_WORDS[reserves(b)]}`);
      }
      return d;
    },
  );
  run(
    'meeting',
    before.expectedMeetings,
    after.expectedMeetings,
    (m) => m.id,
    (m) => m.label,
    (a, b) => {
      const d: string[] = [];
      if (a.obligation !== b.obligation) d.push(`obligation : ${OBLIGATION[a.obligation]} → ${OBLIGATION[b.obligation]}`);
      if (a.phase !== b.phase) d.push(`étape : ${nb.step(a.phase)} → ${na.step(b.phase)}`);
      if (a.point !== b.point) d.push(`point de validation : ${nb.point(a.point)} → ${na.point(b.point)}`);
      if (!same(a.roles, b.roles)) d.push('rôles attendus modifiés');
      if (a.meetingType !== b.meetingType) d.push('type de réunion modifié');
      if ((a.appliesByDefault ?? true) !== (b.appliesByDefault ?? true)) d.push(DEFAULT[String(b.appliesByDefault ?? true) as 'true' | 'false']);
      if ((a.objective ?? '') !== (b.objective ?? '')) d.push('objectif modifié');
      if (!same(a.autoCreate, b.autoCreate)) d.push(`création dans le projet : ${autoCreateText(a, 'meeting')} → ${autoCreateText(b, 'meeting')}`);
      return d;
    },
  );

  /* ------------------------------------------------- Règles de la méthode */
  run(
    'rule',
    before.conditionalRules,
    after.conditionalRules,
    (r) => r.id,
    (r) => r.label,
    (a, b) => {
      const d: string[] = [];
      if (!same(a.when, b.when)) d.push('condition modifiée');
      if (!same(a.then, b.then)) d.push('effets modifiés');
      return d;
    },
  );

  /* --------------------------------------------------- Points de validation */
  interface P {
    id: string;
    label: string;
    step: string;
    stepKey: string;
    /** Libellé de repli (aucun libellé écrit) : il suit l'étape et ne compte pas comme un renommage du point. */
    fallback: boolean;
    decider: string | undefined;
    /** Approbation (mandat D-288, EXT-A-4) : absente = `indicative`. */
    approval: string;
    /** Rôles délégataires prévus (EXT-A-7), dans l'ordre de la méthode. */
    delegates: readonly string[];
    /** Blocage strict du décideur (D-770). */
    strict: boolean;
    level: string;
    derogable: boolean;
    description: string;
    byDefault: boolean;
    checks: readonly PhaseCheck[];
  }
  const points = (d: MethodDefinition): P[] => {
    const out: P[] = [];
    const add = (
      id: string,
      label: string,
      step: string,
      stepKey: string,
      m: { label?: string; deciderRole?: string; approval?: string; delegateRoles?: readonly string[]; strict?: boolean; level?: string; derogable?: boolean; description?: string; appliesByDefault?: boolean; checks: readonly PhaseCheck[] },
    ) =>
      out.push({
        id,
        label,
        step,
        stepKey,
        fallback: m.label === undefined,
        decider: m.deciderRole,
        approval: m.approval ?? 'indicative',
        delegates: m.delegateRoles ?? [],
        strict: m.strict === true,
        level: m.level ?? 'required',
        derogable: m.derogable === true,
        description: m.description ?? '',
        byDefault: m.appliesByDefault ?? true,
        checks: m.checks,
      });
    for (const p of d.phases) {
      if (p.exit) add(`exit:${p.key}`, p.exit.label ?? `Sortie de l’étape ${q(p.label)}`, p.label, p.key, p.exit);
      for (const x of p.points ?? []) add(`pt:${x.id}`, x.label, p.label, p.key, x);
    }
    if (d.closure) add('closure', d.closure.label ?? 'Clôture du projet', 'projet', '', d.closure);
    return out;
  };
  const pa = points(before);
  const pb = points(after);
  const sp = split(pa, pb, (p) => p.id);
  const pointBase = (change: ChangeType, p: P): MethodChange => ({ kind: 'point', change, name: p.label, ...(p.step !== 'projet' ? { where: `étape ${q(p.step)}` } : {}), details: [] });
  // La sortie d'une étape ajoutée ou retirée est dite par l'étape elle-même : pas un point de validation de plus.
  const hasStep = (d: MethodDefinition, key: string) => d.phases.some((x) => x.key === key);
  for (const p of sp.added) if (!(p.id.startsWith('exit:') && !hasStep(before, p.stepKey))) push(pointBase('added', p));
  for (const p of sp.removed) if (!(p.id.startsWith('exit:') && !hasStep(after, p.stepKey))) push(pointBase('removed', p));
  for (const [a, b] of sp.common) {
    const d: string[] = [];
    if (a.level !== b.level) d.push(`niveau : ${LEVEL[a.level] ?? a.level} → ${LEVEL[b.level] ?? b.level}`);
    if (a.derogable !== b.derogable) d.push(b.derogable ? 'exception justifiée permise' : 'exception justifiée retirée');
    if (a.stepKey !== b.stepKey) d.push(`étape : ${a.step} → ${b.step}`);
    if (a.byDefault !== b.byDefault) d.push(DEFAULT[String(b.byDefault) as 'true' | 'false']);
    if (a.description !== b.description) d.push('description modifiée');
    if (a.decider !== b.decider) d.push(`rôle qui décide : ${nb.role(a.decider)} → ${na.role(b.decider)}`);
    if (a.approval !== b.approval) d.push(`approbation : ${APPROVAL[a.approval] ?? a.approval} → ${APPROVAL[b.approval] ?? b.approval}`);
    if (a.strict !== b.strict) d.push(b.strict ? 'décision refusée aux autres personnes' : 'décision d’une autre personne de nouveau permise, et notée');
    if (!same(a.delegates, b.delegates)) {
      const list = (keys: readonly string[], n: typeof na) => (keys.length > 0 ? keys.map((k) => n.role(k)).join(', ') : 'aucun');
      d.push(`délégataires prévus : ${list(a.delegates, nb)} → ${list(b.delegates, na)}`);
    }
    const k = checkDetails(a.checks, b.checks);
    if (k.length > 0) checksByPosition = true;
    d.push(...k);
    const renamed = a.label !== b.label && !(a.fallback && b.fallback);
    if (!renamed && d.length === 0) continue;
    const c = pointBase(renamed ? 'renamed' : 'modified', b);
    if (renamed) c.before = a.label;
    c.details = d;
    push(c);
  }

  /* ---------------------------------------------------------------- Réglages */
  const setting = (name: string, change: ChangeType, details: string[] = []) => push({ kind: 'setting', change, name, details });
  if (before.name !== after.name) setting('Nom de la méthode', 'modified', [`${q(before.name)} → ${q(after.name)}`]);
  if (before.description !== after.description) setting('Description de la méthode', 'modified');
  const unit = (d: MethodDefinition) => ((d as { durationUnit?: string }).durationUnit === 'work' ? 'jours de travail' : 'jours du calendrier');
  if (unit(before) !== unit(after)) setting('Unité des durées', 'modified', [`${unit(before)} → ${unit(after)}`]);
  const crit = (d: MethodDefinition) => (d as { projectCriticality?: { field: string } }).projectCriticality?.field;
  if (crit(before) !== crit(after)) {
    const change = crit(before) === undefined ? 'added' : crit(after) === undefined ? 'removed' : 'modified';
    setting('Criticité du projet', change, change === 'modified' ? [`champ : ${nb.field(crit(before)!)} → ${na.field(crit(after)!)}`] : []);
  }
  if (!same(before.dashboard, after.dashboard)) setting('Tableau de bord', before.dashboard === undefined ? 'added' : after.dashboard === undefined ? 'removed' : 'modified');
  if (!same(before.projectForm, after.projectForm)) setting('Mise en page de la fiche du projet', 'modified');
  const { flows: flowsBefore, ...modulesBefore } = before.modules ?? {};
  const { flows: flowsAfter, ...modulesAfter } = after.modules ?? {};
  if (!same(flowsBefore, flowsAfter)) setting('Automatismes proposés', 'modified');
  if (!same(modulesBefore, modulesAfter)) setting('Réglages des modules', 'modified');

  return { changes, stepOrderChanged, checksByPosition };
}

const OBLIGATION = { required: 'obligatoire', optional: 'facultatif' } as const;
const LEVEL: Record<string, string> = { required: 'obligatoire', info: 'pour information' };
const DEFAULT = { true: 'ajouté d’office', false: 'ajouté seulement par une règle de la méthode' } as const;
const APPROVAL: Record<string, string> = { indicative: 'rôle indicatif', reserved: 'réservée au rôle décideur' };
const days = (n: number | undefined): string => (n === undefined ? 'aucune' : `${n} ${n > 1 ? 'jours' : 'jour'}`);

/** Prérequis comparés par position et par contenu : un prérequis déplacé compte comme modifié (limite dite à l'écran). */
function checkDetails(a: readonly PhaseCheck[], b: readonly PhaseCheck[]): string[] {
  let modified = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i++) if (!same(a[i], b[i])) modified++;
  const added = Math.max(0, b.length - a.length);
  const removed = Math.max(0, a.length - b.length);
  const out: string[] = [];
  if (added) out.push(`${added} ${added > 1 ? 'prérequis ajoutés' : 'prérequis ajouté'}`);
  if (removed) out.push(`${removed} ${removed > 1 ? 'prérequis retirés' : 'prérequis retiré'}`);
  if (modified) out.push(`${modified} ${modified > 1 ? 'prérequis modifiés' : 'prérequis modifié'}`);
  return out;
}

function fieldDetails(a: FieldDef, b: FieldDef): string[] {
  const d: string[] = [];
  if (a.type !== b.type) d.push('type de champ modifié');
  if ((a.required ?? false) !== (b.required ?? false)) d.push(b.required ? 'devient obligatoire' : 'devient facultatif');
  if (!same(a.options, b.options)) d.push('liste de choix modifiée');
  if (!same(a.defaultValue, b.defaultValue)) d.push('valeur par défaut modifiée');
  if (!same(a.formula, b.formula)) d.push('formule modifiée');
  if ((a.description ?? '') !== (b.description ?? '')) d.push('description modifiée');
  if (!same(a.visibleWhen, b.visibleWhen)) d.push('condition d’affichage modifiée');
  if (!same(a.requiredWhen, b.requiredWhen)) d.push('condition d’obligation modifiée');
  if (a.format !== b.format || a.unit !== b.unit || a.decimals !== b.decimals) d.push('présentation modifiée');
  if (a.optionsFrom !== b.optionsFrom) d.push('dépendance de la liste modifiée');
  if (a.min !== b.min || a.max !== b.max || a.refType !== b.refType) d.push('bornes modifiées');
  return d;
}
