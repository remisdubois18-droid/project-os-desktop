/**
 * Chaînes du RAID (mandat D-288, tranche X-Q ; CH-RA, S22) — noyau pur, sans base ni horloge :
 * - « risque → action de traitement » et « risque réalisé → problème » se lisent par le lien simple existant `relates`, dans un
 *   sens ou dans l'autre (même genre que la matrice de traçabilité et que les conditions `linked`) ;
 * - propositions de texte pour l'élément créé : reprises du risque (titre, description, mesures déclarées par
 *   `modules.risks.types[].treatmentFields`), jamais inventées ; ni personne, ni échéance, ni priorité, ni état ne sont
 *   préremplis (la personne les choisit dans la fiche). Le risque n'est jamais changé : il garde son état (choix de la session,
 *   question Q22 ouverte).
 *
 * Classement des types : la règle unique de la vue RAID (`sectionOfType`, `problemTypeKeys`) ; un élément supprimé ou un élément
 * de copie partielle n'est jamais une ligne réelle (comme `computeRaidOverview`).
 */
import type { Item, Link } from '../contracts/entities';
import type { MethodDefinition, ObjectTypeDef } from '../contracts/method';
import { displayValue, isEmpty } from '../domain/fields';
import { findType, roleField, roleValue } from '../domain/method-model';
import { resolveRisksConfig } from '../risks/config';
import type { RaidConfigState } from './config';
import { problemTypeKeys, sectionOfType, type RaidSectionKey } from './overview';

/**
 * Genre du lien de toutes les chaînes X-Q (risque ↔ action ou problème, exécution ↔ réserve) : le lien simple existant (aucun
 * genre nouveau). Seule définition : le geste commun (`renderer/components/linked-create.tsx`) l'écrit, le RAID et la recette le
 * lisent (`computeTreatments`, `quality/chains.ts`, `raid-data.ts`).
 */
export const CHAIN_LINK_KIND = 'relates';

/** Longueur maximale d'un titre (`items.create`). */
const TITLE_MAX = 500;

/** Phrase dite après « Le risque s’est réalisé » : le logiciel ne change pas l'état du risque. */
export const REALIZED_NOTE = 'Le risque garde son état : passez-le vous-même à l’état voulu dans sa fiche.';

export interface TreatmentRef {
  id: string;
  ref: string;
  title: string;
  typeKey: string;
  linkId: string;
}

export interface RiskTreatment {
  /** Actions reliées au risque (`relates`, un sens ou l'autre), par référence. */
  actions: TreatmentRef[];
  /** Problèmes reliés au risque (risque réalisé). */
  problems: TreatmentRef[];
}

export interface RaidTreatments {
  /** Par risque visible : ses actions et ses problèmes reliés (entrée présente, vide, pour chaque risque). */
  byRisk: Map<string, RiskTreatment>;
  /** Par action ou problème relié à au moins un risque : ces risques. */
  risksOf: Map<string, TreatmentRef[]>;
}

/** Brouillon d'un élément à créer (`items.create`) : type, titre, champs remplis. */
export interface ItemDraft {
  typeKey: string;
  title: string;
  fields: Record<string, string>;
}

const REF_ORDER = new Intl.Collator('fr', { numeric: true });
const byRef = (a: TreatmentRef, b: TreatmentRef) => REF_ORDER.compare(a.ref, b.ref) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/** Types proposés par les gestes : actions (section « Actions » de la vue) et problèmes (types cochés au Studio). */
export function treatmentTypes(def: MethodDefinition, state: RaidConfigState): { actions: ObjectTypeDef[]; problems: ObjectTypeDef[] } {
  const problems = problemTypeKeys(state);
  const of = (key: RaidSectionKey) => def.objectTypes.filter((t) => sectionOfType(t, problems) === key);
  return { actions: of('actions'), problems: of('problems') };
}

/** Risques, actions et problèmes reliés par `relates`, lus dans les deux sens ; autres genres et éléments non réels ignorés. */
export function computeTreatments(def: MethodDefinition, state: RaidConfigState, items: readonly Item[], links: readonly Link[]): RaidTreatments {
  const problems = problemTypeKeys(state);
  const sectionOf = new Map<string, RaidSectionKey>();
  for (const t of def.objectTypes) {
    const s = sectionOfType(t, problems);
    if (s) sectionOf.set(t.key, s);
  }
  const live = new Map(items.filter((i) => !i.deletedAt && !i.copy && sectionOf.has(i.typeKey)).map((i) => [i.id, i]));
  const byRisk = new Map<string, RiskTreatment>();
  for (const i of live.values()) if (sectionOf.get(i.typeKey) === 'risks') byRisk.set(i.id, { actions: [], problems: [] });
  const risksOf = new Map<string, TreatmentRef[]>();
  const refOf = (i: Item, linkId: string): TreatmentRef => ({ id: i.id, ref: i.ref, title: i.title, typeKey: i.typeKey, linkId });
  for (const l of links) {
    if (l.kind !== CHAIN_LINK_KIND) continue;
    const a = live.get(l.fromId);
    const b = live.get(l.toId);
    if (!a || !b) continue;
    const [risk, other] = sectionOf.get(a.typeKey) === 'risks' ? [a, b] : sectionOf.get(b.typeKey) === 'risks' ? [b, a] : [null, null];
    if (!risk || !other) continue;
    const section = sectionOf.get(other.typeKey);
    if (section !== 'actions' && section !== 'problems') continue;
    const entry = byRisk.get(risk.id)!;
    const list = section === 'actions' ? entry.actions : entry.problems;
    if (!list.some((x) => x.id === other.id)) list.push(refOf(other, l.id));
    const back = risksOf.get(other.id) ?? [];
    if (!back.some((x) => x.id === risk.id)) back.push(refOf(risk, l.id));
    risksOf.set(other.id, back);
  }
  for (const e of byRisk.values()) {
    e.actions.sort(byRef);
    e.problems.sort(byRef);
  }
  for (const v of risksOf.values()) v.sort(byRef);
  return { byRisk, risksOf };
}

/** Mesures du risque : champs de traitement déclarés (`treatmentFields`) et renseignés, valeurs affichées ; rien d'autre. */
export function riskMeasures(def: MethodDefinition, risk: Item): { label: string; value: string }[] {
  const keys = resolveRisksConfig(def).config?.types.find((t) => t.typeKey === risk.typeKey)?.treatmentFields ?? [];
  const type = findType(def, risk.typeKey);
  const out: { label: string; value: string }[] = [];
  for (const key of keys) {
    const f = type?.fields.find((x) => x.key === key);
    const v = risk.fields[key];
    if (!f || isEmpty(v)) continue;
    const value = displayValue(f, v).trim();
    if (value) out.push({ label: f.label, value });
  }
  return out;
}

/**
 * Champs d'un brouillon : le texte donné va dans le champ du rôle `description` du type visé, s'il est un texte (`text`, une ligne)
 * ou un texte long (`longtext`, une ligne par phrase) et n'est pas calculé ; sinon aucun champ. Partagé par les chaînes de la
 * recette (`quality/chains.ts`) : une seule règle.
 */
export function describeInto(type: ObjectTypeDef | undefined, lines: readonly string[]): Record<string, string> {
  const f = roleField(type, 'description');
  const text = lines.filter((l) => l.trim() !== '');
  if (!f || f.formula || text.length === 0 || (f.type !== 'text' && f.type !== 'longtext')) return {};
  return { [f.key]: f.type === 'longtext' ? text.join('\n') : text.join(' ') };
}

/** Titre borné (`items.create` : 500 caractères au plus). */
export const boundedTitle = (s: string): string => s.slice(0, TITLE_MAX);

function measureLines(def: MethodDefinition, risk: Item): string[] {
  const m = riskMeasures(def, risk);
  return m.length ? ['Mesures du risque :', ...m.map((x) => `- ${x.label} : ${x.value}`)] : [];
}

/** Action de traitement proposée depuis un risque : titre et description repris du risque (origine et mesures). */
export function actionDraft(def: MethodDefinition, risk: Item, typeKey: string): ItemDraft {
  return {
    typeKey,
    title: boundedTitle(`Traitement du risque ${risk.ref} : ${risk.title}`),
    fields: describeInto(findType(def, typeKey), [`Action de traitement du risque ${risk.ref} « ${risk.title} ».`, ...measureLines(def, risk)]),
  };
}

/** Problème proposé quand le risque s'est réalisé : titre du risque ; description = origine, description du risque, mesures. */
export function problemDraft(def: MethodDefinition, risk: Item, typeKey: string): ItemDraft {
  const said = roleValue(findType(def, risk.typeKey), 'description', risk.fields);
  const description = typeof said === 'string' ? said.trim() : '';
  return {
    typeKey,
    title: boundedTitle(risk.title),
    fields: describeInto(findType(def, typeKey), [`Risque réalisé : ${risk.ref} « ${risk.title} ».`, description, ...measureLines(def, risk)]),
  };
}
