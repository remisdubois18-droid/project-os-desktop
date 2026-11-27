/**
 * Procès-verbal de recette d'une campagne (chantier BAO-14, étape 4 ; UC-25) — logique pure, sans base ni horloge.
 *
 * - `campaignRestriction` : la restriction des listes envoyée à `documents.generate` (`restrictLists`) : pour chaque rôle
 *   déclaré par `modules.quality`, les éléments de la campagne (exécutions par `executions.campaignField`, cas de test de
 *   ces exécutions, anomalies selon la portée déclarée `AnomalyScope`, réserves par `reserves.campaignField`). Un rôle sans
 *   élément dans la campagne rend une liste **vide** (jamais « toute la liste du projet »).
 * - `pvTemplateChoice` : le modèle proposé (celui issu de `generique.pv_recette` s'il y en a un seul).
 * - `signatairesWarning` : un avertissement (jamais un refus) quand l'emplacement `signataires` n'est pas relié à un champ
 *   « personne » du type Document (seul un tel champ est pseudonymisé par l'export anonymisé).
 *
 * Le produit propose des **faits** ; `decision`, `signataires` et `date_decision` sont saisis par une personne.
 */
import type { Binding } from '../contracts/api/documents';
import type { Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { findType } from '../domain/method-model';
import { anomalyScopeOf } from './campaigns';
import type { QualityConfig } from './config';

/** Clé du procès-verbal générique de la bibliothèque (BAO-13). */
export const PV_LIBRARY_KEY = 'generique.pv_recette';

export interface ListRestriction {
  typeKey: string;
  itemIds: string[];
}

const ref = (item: Item, field: string | undefined): string | null => {
  if (!field) return null;
  const v = item.fields[field];
  return typeof v === 'string' && v !== '' ? v : null;
};

const byRef = (a: Item, b: Item) => a.ref.localeCompare(b.ref, 'fr', { numeric: true }) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/** Restriction des listes d'un procès-verbal à la campagne donnée (ordre : exécutions, cas de test, anomalies, réserves). */
export function campaignRestriction(def: MethodDefinition, config: QualityConfig, items: readonly Item[], campaignId: string): ListRestriction[] {
  const live = items.filter((i) => i.deletedAt === null).sort(byRef);
  const ofType = (key: string) => live.filter((i) => i.typeKey === key);
  const out: ListRestriction[] = [];
  const exec = config.executions;
  const own = exec ? ofType(exec.typeKey).filter((e) => ref(e, exec.campaignField) === campaignId) : [];
  if (exec) out.push({ typeKey: exec.typeKey, itemIds: own.map((e) => e.id) });
  const testIds = new Set(own.map((e) => ref(e, exec?.testField)).filter((x): x is string => x !== null));
  if (config.tests && exec) out.push({ typeKey: config.tests.typeKey, itemIds: ofType(config.tests.typeKey).filter((t) => testIds.has(t.id)).map((t) => t.id) });
  const anomalies = config.anomalies;
  if (anomalies) {
    const scope = anomalyScopeOf(def, config);
    const targets = scope === 'campaign' ? new Set(own.map((e) => e.id)) : testIds;
    out.push({ typeKey: anomalies.typeKey, itemIds: ofType(anomalies.typeKey).filter((a) => targets.has(ref(a, anomalies.linkField) ?? '')).map((a) => a.id) });
  }
  const reserves = config.reserves;
  if (reserves?.campaignField) out.push({ typeKey: reserves.typeKey, itemIds: ofType(reserves.typeKey).filter((r) => ref(r, reserves.campaignField) === campaignId).map((r) => r.id) });
  return out;
}

/** Le modèle issu du procès-verbal générique, publié, d'un type Document du projet, s'il y en a un seul ; sinon `null`. */
export function pvTemplateChoice(templates: readonly { id: string; originRef: string | null; typeKey: string | null; publishedVersion: number | null }[], docTypes: readonly string[]): string | null {
  const found = templates.filter(
    (t) => t.publishedVersion !== null && !!t.typeKey && docTypes.includes(t.typeKey) && (t.originRef === PV_LIBRARY_KEY || (t.originRef ?? '').startsWith(`${PV_LIBRARY_KEY} `)),
  );
  return found.length === 1 ? found[0]!.id : null;
}

/** Phrase dite dans la fenêtre de génération. */
export const restrictionSentence = (campaign: { ref: string; title: string }): string => `Listes limitées à la campagne « ${campaign.ref} — ${campaign.title} ».`;

/** Avertissement si `signataires` n'est pas relié à un champ « personne » du type Document ; `null` sinon (ou pas relié). */
export function signatairesWarning(def: MethodDefinition, docTypeKey: string, bindings: readonly Binding[]): string | null {
  const b = bindings.find((x) => x.slot === 'signataires');
  if (!b) return null;
  const field = b.kind === 'scalar' && b.source.startsWith('doc.fields.') ? findType(def, docTypeKey)?.fields.find((f) => f.key === b.source.slice('doc.fields.'.length)) : undefined;
  if (field?.type === 'person') return null;
  return 'L’emplacement « signataires » n’est pas relié à un champ « personne » du document : les noms saisis ne seront pas remplacés dans un export anonymisé.';
}

/**
 * Ce qu'il faut pour ouvrir la fenêtre de génération depuis une campagne (`GenerateDialog`, props `templateId`,
 * `restrictLists`, `restrictNotes`) : modèle proposé, restriction de la campagne, phrase de la restriction et, pour le modèle
 * proposé, l'avertissement « signataires » (`bindings` : correspondances de sa dernière version publiée, si elles sont lues).
 * Aucune valeur de formulaire : `decision`, `signataires` et `date_decision` restent à la personne.
 */
export function pvDialogProps(p: {
  def: MethodDefinition;
  config: QualityConfig;
  items: readonly Item[];
  campaign: Item;
  templates: readonly { id: string; originRef: string | null; typeKey: string | null; publishedVersion: number | null }[];
  docTypes: readonly string[];
  bindings: readonly Binding[] | null;
}): { templateId: string | null; restrictLists: ListRestriction[]; restrictNotes: string[] } {
  const templateId = pvTemplateChoice(p.templates, p.docTypes);
  const typeKey = p.templates.find((t) => t.id === templateId)?.typeKey ?? null;
  const warning = templateId && typeKey && p.bindings ? signatairesWarning(p.def, typeKey, p.bindings) : null;
  return { templateId, restrictLists: campaignRestriction(p.def, p.config, p.items, p.campaign.id), restrictNotes: [restrictionSentence(p.campaign), ...(warning ? [warning] : [])] };
}
