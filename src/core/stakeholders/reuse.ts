/**
 * Chantier BAO-12 — « Reprendre des parties prenantes d'un autre projet » : plan de copie pur. La reprise crée des éléments
 * neufs dans le projet courant (`items.create`, un par partie prenante, chacun visible à l'historique) à partir de ceux d'un
 * projet de l'espace. Aucune fonction commune de copie d'éléments n'existe aujourd'hui dans le noyau (BAO-18 n'en a pas
 * livré) : ce plan est propre au module et ne copie que des parties prenantes.
 *
 * Règles :
 * - seuls les champs **de même clé et de même sorte** dans les deux types sont reprenables ; un champ calculé ou une référence
 *   (elle désignerait un élément de l'autre projet) ne l'est jamais ; ce qui ne peut pas être repris est dit, avec la raison ;
 * - **par défaut seuls le titre et la personne sont repris**. Influence, intérêt et attentes sont des appréciations propres au
 *   projet d'origine, que d'autres personnes liront : décochées, reprises seulement sur choix explicite (question Q4 de la
 *   fiche, réponse prudente appliquée en attendant). Les autres champs sont décochés aussi ;
 * - le statut n'est pas repris (l'élément créé prend l'état initial) ; aucun lien RACI, aucune ligne du plan n'est copié ;
 * - ce que le plan montre d'un candidat : son titre et sa personne, jamais une appréciation.
 */
import type { FieldValues, Item } from '../contracts/entities';
import type { FieldDef, MethodDefinition, ObjectTypeDef } from '../contracts/method';
import { FIELD_TYPE_WORDS } from '../documents/field-controls';
import { normalizeLabel } from '../domain/text';
import { isLinkField } from '../domain/link-fields';
import { resolveStakeholdersConfig, type StakeholderTypeConfig } from './config';

export interface ReuseSide {
  definition: MethodDefinition;
  config: StakeholderTypeConfig;
  /** Éléments du projet. */
  items: readonly Item[];
}

export type ReuseFieldRole = 'person' | 'appraisal' | 'other';

export interface ReuseField {
  key: string;
  label: string;
  role: ReuseFieldRole;
  /** Vrai si le champ existe, de la même sorte, dans le type du projet courant. */
  reusable: boolean;
  /** Coché par défaut : la personne seulement. */
  byDefault: boolean;
  /** Pourquoi le champ ne peut pas être repris. */
  reason?: string;
}

export interface ReuseCandidate {
  id: string;
  ref: string;
  title: string;
  person: string | null;
  /** Une partie prenante de même personne ou de même titre existe déjà dans le projet courant. */
  alreadyThere: boolean;
}

export interface ReusePlan {
  targetTypeKey: string;
  fields: ReuseField[];
  candidates: ReuseCandidate[];
  /** Usage interne de `buildReuseCreations` : valeurs d'origine et champs d'arrivée. */
  source: { items: readonly Item[]; fields: readonly FieldDef[] };
  targetFields: readonly FieldDef[];
}

export interface ReuseCreation {
  sourceId: string;
  typeKey: string;
  title: string;
  fields: FieldValues;
}

export interface ReuseDropped {
  sourceId: string;
  title: string;
  fieldKey: string;
  label: string;
  reason: string;
}

const text = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v.trim() : null);
const typeOf = (side: ReuseSide): ObjectTypeDef | undefined => side.definition.objectTypes.find((t) => t.key === side.config.typeKey);
const same = (a: string | null, b: string | null): boolean => a !== null && b !== null && normalizeLabel(a) !== '' && normalizeLabel(a) === normalizeLabel(b);

function roleOf(key: string, cfg: StakeholderTypeConfig): ReuseFieldRole {
  if (key === cfg.personField) return 'person';
  return key === cfg.influenceField || key === cfg.interestField || key === cfg.expectationsField ? 'appraisal' : 'other';
}

/** Raison pour laquelle un champ d'origine ne peut pas être repris ; `null` s'il peut l'être. */
function refusal(field: FieldDef, target: FieldDef | undefined, targetType: ObjectTypeDef): string | null {
  if (field.formula) return 'champ calculé';
  if (isLinkField(field)) return 'il désigne un élément de l’autre projet';
  if (field.type === 'file') return 'il désigne une pièce jointe de l’autre projet';
  if (!target) return `ce champ n’existe pas dans le type « ${targetType.label} » de ce projet`;
  if (target.formula) return 'champ calculé dans ce projet';
  if (target.type !== field.type) return `le champ n’est pas de la même sorte dans ce projet (« ${FIELD_TYPE_WORDS[target.type]} » ici, « ${FIELD_TYPE_WORDS[field.type]} » dans le projet d’origine)`;
  return null;
}

/** Ce que la reprise propose : champs reprenables ou non (avec la raison) et candidats du projet d'origine. */
export function planStakeholderReuse(source: ReuseSide, target: ReuseSide): ReusePlan {
  const sourceType = typeOf(source);
  const targetType = typeOf(target);
  if (!sourceType || !targetType) return { targetTypeKey: target.config.typeKey, fields: [], candidates: [], source: { items: [], fields: [] }, targetFields: [] };
  const fields: ReuseField[] = sourceType.fields.map((f) => {
    const role = roleOf(f.key, source.config);
    const reason = refusal(
      f,
      targetType.fields.find((x) => x.key === f.key),
      targetType,
    );
    return { key: f.key, label: f.label, role, reusable: reason === null, byDefault: reason === null && role === 'person', ...(reason ? { reason } : {}) };
  });
  const personOf = (item: Item, cfg: StakeholderTypeConfig) => (cfg.personField ? text(item.fields[cfg.personField]) : null);
  const existing = target.items.filter((i) => i.typeKey === target.config.typeKey && !i.deletedAt);
  const sourceItems = source.items.filter((i) => i.typeKey === source.config.typeKey && !i.deletedAt);
  const candidates: ReuseCandidate[] = sourceItems.map((i) => {
    const person = personOf(i, source.config);
    return {
      id: i.id,
      ref: i.ref,
      title: i.title,
      person,
      alreadyThere: existing.some((e) => same(e.title, i.title) || same(personOf(e, target.config), person)),
    };
  });
  return { targetTypeKey: target.config.typeKey, fields, candidates, source: { items: sourceItems, fields: sourceType.fields }, targetFields: targetType.fields };
}

/**
 * Éléments à créer pour les parties prenantes choisies et les champs choisis (le titre est toujours repris). Un champ non
 * reprenable n'est jamais copié, même demandé ; une valeur de liste absente des options du projet courant n'est pas copiée et
 * est rendue dans `dropped`.
 */
export function buildReuseCreations(plan: ReusePlan, selection: { itemIds: readonly string[]; fieldKeys: readonly string[] }): { creations: ReuseCreation[]; dropped: ReuseDropped[] } {
  const chosen = plan.fields.filter((f) => f.reusable && selection.fieldKeys.includes(f.key));
  const creations: ReuseCreation[] = [];
  const dropped: ReuseDropped[] = [];
  for (const item of plan.source.items) {
    if (!selection.itemIds.includes(item.id)) continue;
    const fields: FieldValues = {};
    for (const f of chosen) {
      const value = item.fields[f.key];
      if (value === undefined || value === null || value === '') continue;
      const target = plan.targetFields.find((x) => x.key === f.key)!;
      if (target.type === 'enum' || target.type === 'multienum') {
        const values = Array.isArray(value) ? value : [value];
        const unknown = values.find((v) => !target.options?.some((o) => o.key === v));
        if (unknown !== undefined) {
          // La valeur elle-même n'est pas écrite : ce peut être une appréciation du projet d'origine.
          dropped.push({ sourceId: item.id, title: item.title, fieldKey: f.key, label: f.label, reason: 'sa valeur n’existe pas dans la liste de ce projet' });
          continue;
        }
      }
      fields[f.key] = value;
    }
    creations.push({ sourceId: item.id, typeKey: plan.targetTypeKey, title: item.title, fields });
  }
  return { creations, dropped };
}

/**
 * Types de partie prenante qu'un projet d'origine propose à la reprise : **tous** ceux du bloc de sa méthode (pas seulement le
 * premier), avec leur libellé. Méthode sans bloc valide : aucun.
 */
export function reuseSourceTypes(definition: MethodDefinition): { typeKey: string; label: string; config: StakeholderTypeConfig }[] {
  return (resolveStakeholdersConfig(definition).config?.types ?? []).map((config) => {
    const type = definition.objectTypes.find((t) => t.key === config.typeKey);
    return { typeKey: config.typeKey, label: type?.pluralLabel ?? type?.label ?? config.typeKey, config };
  });
}
