/**
 * Procès-verbal de recette d'une campagne (chantier BAO-14, étape 4 ; UC-25) — logique pure, sans base ni horloge.
 *
 * - `campaignRestriction` : la restriction des listes envoyée à `documents.generate` (`restrictLists`) : pour chaque rôle
 *   déclaré par `modules.quality`, les éléments de la campagne donnés par la règle commune `campaignMembership`
 *   (`campaigns.ts`) : exécutions, cas de test de ces exécutions, anomalies selon la portée déclarée, réserves. Un rôle sans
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
import { campaignMembership } from './campaigns';
import type { QualityConfig } from './config';

/** Clé du procès-verbal générique de la bibliothèque (BAO-13). */
export const PV_LIBRARY_KEY = 'generique.pv_recette';

export interface ListRestriction {
  typeKey: string;
  itemIds: string[];
}

/**
 * Restriction des listes d'un procès-verbal à la campagne donnée (ordre : exécutions, cas de test, anomalies, réserves). Les
 * éléments viennent de la règle commune `campaignMembership` (`campaigns.ts`, M1), la même que les compteurs de l'onglet. Chaque
 * rôle déclaré rend une liste, vide s'il n'a aucun élément dans la campagne (réserves sans champ de campagne déclaré comprises : jamais
 * « toute la liste du projet ») ; les cas de test ne sont listés que si les exécutions sont déclarées.
 */
export function campaignRestriction(def: MethodDefinition, config: QualityConfig, items: readonly Item[], campaignId: string): ListRestriction[] {
  const m = campaignMembership(def, config, items)(campaignId);
  const ids = (list: readonly Item[]) => list.map((i) => i.id);
  const out: ListRestriction[] = [];
  if (config.executions) out.push({ typeKey: config.executions.typeKey, itemIds: ids(m.executions) });
  if (config.tests && config.executions) out.push({ typeKey: config.tests.typeKey, itemIds: ids(m.tests) });
  if (config.anomalies) out.push({ typeKey: config.anomalies.typeKey, itemIds: ids(m.anomalies) });
  if (config.reserves) out.push({ typeKey: config.reserves.typeKey, itemIds: ids(m.reserves) });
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
