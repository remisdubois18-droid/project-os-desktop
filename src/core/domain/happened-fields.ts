/**
 * Informations qui disent ce qui **est arrivé** à un élément (D-860) : un accord donné, un paiement fait, une étape finie, un matériel remis. Une copie
 * repart du statut de départ : ces informations y seraient fausses, elles partent vides. Règles pures, d'après la méthode du projet seulement.
 *
 * Trois sources : ce que les passages de statut écrivent d'eux-mêmes (« moi », « aujourd'hui »), ce que les rubriques de la méthode désignent comme fait, et ce
 * qu'une personne écrit au moment où la chose arrive (`BY_HAND`, D-1227) : un motif, un résultat, un bilan. Rien dans la méthode ne dit ces derniers.
 * Une date prévue, un responsable, un montant prévu ou une étape sans objet restent : ils décrivent le travail, pas ce qui s'est passé.
 */
import type { FieldValues } from '../contracts/entities';
import type { FieldDef, MethodDefinition, ObjectTypeDef } from '../contracts/method';
import { resolveComplianceConfig } from '../compliance/config';
import { resolveFinanceConfig } from '../finance/config';
import { resolveIncomeConfig } from '../income/config';
import { resolveProcurementConfig } from '../procurement/config';
import { resolveRaidConfig } from '../raid/config';
import { resolveRolloutConfig } from '../rollout/config';
import { resolveGuestsConfig } from '../guests/config';
import { resolveTrainingConfig } from '../training/config';
import { resolveVisitsConfig } from '../visits/config';
import { isRequiredNow } from './field-rules';
import { findWorkflow } from './method-model';

const NONE: ReadonlySet<string> = new Set();

/**
 * Champs des méthodes fournies, et de leurs copies, remplis à la main quand la chose est arrivée (D-1227). `[champ, autre]` : une date n'est un fait que si le
 * type a une autre date pour prévoir ; seule, elle sert aussi à prévoir, et reste. Un champ nouveau d'une méthode fournie se range ici ou dans la liste de ce
 * qui reste : `tests/unit/d1227-faits-saisis.test.ts` refuse un champ qu'aucune des deux ne connaît.
 */
const BY_HAND: Readonly<Record<string, readonly (string | readonly [field: string, other: string])[]>> = {
  amelioration: ['effet'],
  carte: ['fin'],
  cas_test: ['resultat_obtenu'],
  changement: ['bilan'],
  cycle: ['bilan'],
  decision: ['motif', 'consequences', ['date_decision', 'date_limite']],
  dependance: ['accord'],
  devis: ['motif_choix'],
  document: ['date_mise_en_service', 'remis_a', 'date_remise', 'reserves'],
  engagement: ['mesure'],
  execution: ['resultat_obtenu', 'testeur'],
  facture: ['numero_facture', 'penalites', ['date_piece', 'date_echeance']],
  incident: ['resolution'],
  iteration: ['bilan'],
  ligne_budgetaire: [['date_commande', 'date_prevue']],
  periode: ['bilan'],
  probleme: ['resolution', 'cause'],
  sprint: ['bilan', 'increment'],
  suite: ['constate'],
  visite: ['presents', 'constats'],
};

const writtenByHand = (type: ObjectTypeDef): string[] => {
  const has = (key: string) => type.fields.some((f) => f.key === key);
  return (Object.hasOwn(BY_HAND, type.key) ? BY_HAND[type.key]! : []).flatMap((f) => (typeof f === 'string' ? [f] : has(f[1]) ? [f[0]] : [])).filter(has);
};

/** Ce que les passages de statut du type écrivent : qui l'a fait et quel jour. Le responsable, le début et l'échéance organisent le travail : ils restent. */
function writtenByPassage(def: MethodDefinition, type: ObjectTypeDef): string[] {
  const planning = new Set([type.roles?.assignee, type.roles?.start, type.roles?.due]);
  return (findWorkflow(def, type.key)?.transitions ?? [])
    .filter((t) => !t.typeKeys || t.typeKeys.includes(type.key))
    .flatMap((t) => t.set ?? [])
    .filter((s) => (s.to === 'me' || (s.to === 'today' && s.days === undefined)) && !planning.has(s.field))
    .map((s) => s.field);
}

const known = new WeakMap<MethodDefinition, { fields: Map<string, ReadonlySet<string>>; events: ReadonlySet<string> }>();

function read(def: MethodDefinition) {
  const cached = known.get(def);
  if (cached) return cached;
  const fields = new Map<string, Set<string>>();
  const add = (typeKey: string | undefined, ...keys: (string | undefined)[]) => {
    if (typeKey === undefined) return;
    const set = fields.get(typeKey) ?? new Set();
    for (const k of keys) if (k !== undefined) set.add(k);
    fields.set(typeKey, set);
  };
  for (const type of def.objectTypes) add(type.key, ...writtenByPassage(def, type), ...writtenByHand(type));

  const rollout = resolveRolloutConfig(def).config;
  for (const g of rollout?.grids ?? []) add(g.typeKey, g.reasonField, ...g.steps.map((s) => s.doneField));

  const procurement = resolveProcurementConfig(def).config;
  for (const p of procurement?.pieces ?? []) add(p.typeKey, p.paymentDateField, p.retentionReleasedField);
  for (const e of procurement?.equipment ?? []) add(e.typeKey, e.serialField, e.holderField, e.handoverField, e.warrantyField, e.oldReturnedField);

  const payments = resolveIncomeConfig(def).config?.payments;
  if (payments) add(payments.typeKey, payments.receivedField, payments.receivedOnField, payments.askedField, payments.numberField, payments.proofSentField);

  // Sans montant prévu, l'engagé ou le payé est le seul montant de la ligne : il reste.
  for (const b of resolveFinanceConfig(def).config?.budget?.types ?? []) if (b.plannedField !== undefined) add(b.typeKey, b.committedField, b.actualField);

  const registrations = resolveTrainingConfig(def).config?.registrations;
  add(registrations?.typeKey, registrations?.trainedOnField, registrations?.calledField);
  const guests = resolveGuestsConfig(def).config?.guests;
  add(guests?.typeKey, guests?.invitedOnField, guests?.presentField);
  const reserves = resolveVisitsConfig(def).config?.reserves;
  add(reserves?.typeKey, reserves?.liftedField);
  const compliance = resolveComplianceConfig(def).config;
  add(compliance?.requirements?.typeKey, compliance?.requirements?.lastCheckField);
  // La copie d'une preuve est à fournir de nouveau : sa validité partait d'une preuve reçue. Sans statut, elle compterait comme valable sans limite : elle garde ses dates.
  for (const p of compliance?.proofs ?? []) if (findWorkflow(def, p.typeKey)) add(p.typeKey, p.startField, p.endField);
  for (const r of resolveRaidConfig(def).config?.riskReviews ?? []) add(r.typeKey, r.lastReviewField);

  const out = { fields, events: new Set([...(procurement?.receipts ?? []), ...(procurement?.receiptLines ?? [])].map((r) => r.typeKey)) };
  known.set(def, out);
  return out;
}

/** Clés des informations d'un type qui disent ce qui est arrivé. */
export const happenedFields = (def: MethodDefinition, typeKey: string): ReadonlySet<string> => read(def).fields.get(typeKey) ?? NONE;

/** Types dont chaque élément est lui-même un fait (une livraison reçue et ses lignes) : une copie n'en a pas. */
export const happenedTypes = (def: MethodDefinition): ReadonlySet<string> => read(def).events;

/**
 * Les valeurs sans ce qui est arrivé. Une information obligatoire au départ est gardée : l'élément ne pourrait pas être créé sans elle.
 * `cleared` : informations remplies qui partent vides ; `kept` : celles qui restent, faute de pouvoir être vidées.
 */
export function withoutHappened(item: { title: string; fields: FieldValues }, defs: readonly FieldDef[], facts: ReadonlySet<string>, state: string | null): { fields: FieldValues; cleared: number; kept: number } {
  let cleared = 0;
  let kept = 0;
  if (facts.size === 0) return { fields: item.fields, cleared, kept };
  const fields: FieldValues = { ...item.fields };
  for (const def of defs) {
    const value = fields[def.key];
    if (!facts.has(def.key) || def.formula || value === undefined || value === null || value === '') continue;
    if (isRequiredNow(def, defs, fields, { title: item.title, state })) {
      kept += 1;
      continue;
    }
    delete fields[def.key];
    cleared += 1;
  }
  return { fields, cleared, kept };
}

/** L'élément tel qu'une copie dans le même projet le reprend (« Copier l'élément », répétition) : sans ce qui est arrivé à l'original. */
export function asNew<T extends { typeKey: string; title: string; fields: FieldValues }>(def: MethodDefinition, item: T): T {
  const type = def.objectTypes.find((t) => t.key === item.typeKey);
  if (!type) return item;
  const { fields, cleared } = withoutHappened(item, type.fields, happenedFields(def, type.key), findWorkflow(def, type.key)?.initial ?? null);
  return cleared > 0 ? { ...item, fields } : item;
}
