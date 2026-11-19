/**
 * Chantier BAO-12 — plan de communication : calcul pur. Une ligne du plan EST un élément d'un type que le bloc désigne
 * (`plan.typeKey`), avec une échéance (rôle `due` du type) : elle entre donc d'elle-même dans les rappels existants, sans
 * aucun changement de leur code. Le destinataire est un champ `reference` vers une partie prenante. Le plan garde le **titre**
 * d'une communication du projet dans un champ texte (lisible, sans identifiant caché) ; la communication est retrouvée par ce
 * titre (`normalizeLabel`, règle commune) : renommée, archivée ou en double, elle est **signalée, jamais devinée**.
 *
 * Aucun envoi, aucune répétition automatique : le plan dit quoi communiquer, à qui et pour quand ; rien ne part.
 */
import type { Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { roleDate, stateCategory } from '../domain/method-model';
import { normalizeLabel } from '../domain/text';
import type { StakeholdersConfig } from './config';

/** Ce que le plan lit d'une communication du projet. */
export interface PlanCommunication {
  id: string;
  title: string;
  archived: boolean;
}

export type PlanAudience = { status: 'none' } | { status: 'missing' } | { status: 'found'; id: string; ref: string; title: string };

export type PlanCommunicationState =
  | { status: 'none' }
  /** Communications du projet non lues (droit absent) : rien n'est affirmé. */
  | { status: 'unread'; title: string }
  | { status: 'found'; title: string; id: string }
  | { status: 'archived'; title: string }
  /** Plusieurs communications non archivées portent ce titre. */
  | { status: 'ambiguous'; title: string }
  | { status: 'missing'; title: string };

export interface PlanRow {
  id: string;
  ref: string;
  title: string;
  state: string | null;
  due: string | null;
  /** Échéance dépassée et ligne encore ouverte. */
  late: boolean;
  audience: PlanAudience;
  communication: PlanCommunicationState;
}

export interface CommunicationPlan {
  typeKey: string;
  rows: PlanRow[];
  dueLabel: string;
  audienceLabel: string;
  /** `null` : le bloc ne désigne pas de champ « communication ». */
  communicationLabel: string | null;
}

const REF_ORDER = new Intl.Collator('fr', { numeric: true });

function communicationState(raw: unknown, communications: readonly PlanCommunication[] | null): PlanCommunicationState {
  const title = typeof raw === 'string' ? raw.trim() : '';
  if (!title) return { status: 'none' };
  if (communications === null) return { status: 'unread', title };
  const wanted = normalizeLabel(title);
  const same = communications.filter((c) => normalizeLabel(c.title) === wanted);
  const live = same.filter((c) => !c.archived);
  if (live.length === 1) return { status: 'found', title, id: live[0]!.id };
  if (live.length > 1) return { status: 'ambiguous', title };
  return same.length > 0 ? { status: 'archived', title } : { status: 'missing', title };
}

/**
 * Plan de communication sur les éléments reçus (ceux que le compte lit) ; `communications` : celles du projet, archivées
 * comprises, ou `null` si elles ne sont pas lues. `null` : le bloc ne configure pas de plan.
 */
export function computeCommunicationPlan(def: MethodDefinition, config: StakeholdersConfig, items: readonly Item[], communications: readonly PlanCommunication[] | null, today: string): CommunicationPlan | null {
  const plan = config.plan;
  const type = plan ? def.objectTypes.find((t) => t.key === plan.typeKey) : undefined;
  if (!plan || !type) return null;
  const stakeholderTypes = new Set(config.types.map((t) => t.typeKey));
  const stakeholders = new Map(items.filter((i) => !i.deletedAt && stakeholderTypes.has(i.typeKey)).map((i) => [i.id, i]));
  const label = (key: string | undefined) => (key ? type.fields.find((f) => f.key === key)?.label : undefined);

  const rows: PlanRow[] = items
    .filter((i) => i.typeKey === plan.typeKey && !i.deletedAt)
    .map((item): PlanRow => {
      const due = roleDate(type, item.fields, 'due');
      const category = stateCategory(def, item.typeKey, item.state);
      const open = category !== 'done' && category !== 'cancelled';
      const target = item.fields[plan.audienceField];
      const found = typeof target === 'string' && target ? stakeholders.get(target) : undefined;
      const audience: PlanAudience = found ? { status: 'found', id: found.id, ref: found.ref, title: found.title } : typeof target === 'string' && target ? { status: 'missing' } : { status: 'none' };
      return {
        id: item.id,
        ref: item.ref,
        title: item.title,
        state: item.state,
        due,
        late: open && due !== null && due < today,
        audience,
        communication: communicationState(plan.communicationField ? item.fields[plan.communicationField] : undefined, communications),
      };
    })
    .sort((a, b) => (a.due !== b.due ? ((a.due ?? '9999') < (b.due ?? '9999') ? -1 : 1) : REF_ORDER.compare(a.ref, b.ref)));

  return {
    typeKey: plan.typeKey,
    rows,
    dueLabel: label(type.roles?.due) ?? 'Échéance',
    audienceLabel: label(plan.audienceField) ?? 'Destinataire',
    communicationLabel: label(plan.communicationField) ?? null,
  };
}
