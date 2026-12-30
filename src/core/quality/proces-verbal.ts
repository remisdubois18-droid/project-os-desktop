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
import type { Binding, ListRestriction } from '../contracts/api/documents';
import type { Item } from '../contracts/entities';
import { KEY_PATTERN, type MethodDefinition } from '../contracts/method';
import { findType } from '../domain/method-model';
import { campaignMembership } from './campaigns';
import { pvRefusalNote } from './chains';
import type { QualityConfig } from './config';

/** Clé du procès-verbal générique de la bibliothèque (BAO-13). */
export const PV_LIBRARY_KEY = 'generique.pv_recette';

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

/** Types au plus dans une restriction (`restrictLists`, contrat `documents.generate`, qui refuse au-delà). */
const RESTRICT_TYPES_MAX = 20;

/** Phrase dite quand la restriction dépasse le plafond du contrat (la génération sera refusée). */
const TOO_MANY_TYPES = `Ce modèle a plus de ${RESTRICT_TYPES_MAX} types de liste : la génération limitée à une campagne sera refusée.`;

/** « a, b et c » (français). */
const joinFr = (words: readonly string[]): string => (words.length < 2 ? (words[0] ?? '') : `${words.slice(0, -1).join(', ')} et ${words.at(-1)}`);

/** Phrase dite quand les correspondances du modèle ne sont pas lues : ce que la restriction **rendue** limite, et pas le reste. */
function unreadSentence(config: QualityConfig, restriction: readonly ListRestriction[], campaign: { ref: string; title: string }): string {
  const typeKeys = new Set(restriction.map((r) => r.typeKey));
  const roles = [
    config.executions && typeKeys.has(config.executions.typeKey) ? 'des exécutions' : null,
    config.tests && typeKeys.has(config.tests.typeKey) ? 'des cas de test' : null,
    config.anomalies && typeKeys.has(config.anomalies.typeKey) ? 'des anomalies' : null,
    config.reserves && typeKeys.has(config.reserves.typeKey) ? 'des réserves' : null,
  ].filter((x): x is string => x !== null);
  const name = `« ${campaign.ref} — ${campaign.title} »`;
  if (roles.length === 0) return `Aucune liste ne peut être limitée à la campagne ${name} : la génération sera refusée.`;
  return `Listes ${joinFr(roles)} limitées à la campagne ${name} ; une autre liste du modèle n’est pas limitée.`;
}

/**
 * Ce qu'il faut pour ouvrir la fenêtre de génération depuis une campagne (`GenerateDialog`, props `templateId`,
 * `restrictLists`, `restrictNotes`) : modèle proposé, restriction de la campagne, phrase de la restriction et, pour le modèle
 * proposé, l'avertissement « signataires » (`bindings` : correspondances de sa dernière version publiée, si elles sont lues).
 * Aucune valeur de formulaire : `decision`, `signataires` et `date_decision` restent à la personne.
 *
 * RESTES-D281 (D-267) : une liste du modèle dont le type n'est pas dans la restriction rendue par `campaignRestriction` (rôle non
 * déclaré, type jamais limité à une campagne) est **laissée vide** (`itemIds: []`), jamais « toute la liste du projet », et la
 * phrase le dit. `listBindings` : correspondances de **toutes** les versions publiées du modèle (défaut : `bindings`) ; une version
 * plus ancienne, choisie dans la fenêtre, ne rouvre donc pas la liste. Ne sont jamais ajoutées : `@etapes` (liste complète) ni une
 * clé hors du motif du contrat. `null` : correspondances non lues, la phrase dit ce que la restriction rendue limite.
 */
export function pvDialogProps(p: {
  def: MethodDefinition;
  config: QualityConfig;
  items: readonly Item[];
  campaign: Item;
  templates: readonly { id: string; originRef: string | null; typeKey: string | null; publishedVersion: number | null }[];
  docTypes: readonly string[];
  bindings: readonly Binding[] | null;
  listBindings?: readonly Binding[] | null;
  /**
   * Réserves bloquantes ouvertes de la campagne (mandat D-288, X-Q ; `pvBlockingReserves` de `chains.ts`), passées seulement par le
   * geste « procès-verbal de refus ou d'ajournement » : leur phrase vient en tête des notes. Absentes ou vides : sortie identique.
   */
  blocking?: readonly Pick<Item, 'ref'>[] | undefined;
  /** D-1312 : copie retenue par l'appelant quand le modèle a plusieurs copies ; sinon la règle `pvTemplateChoice`. */
  chosen?: string | null | undefined;
}): { templateId: string | null; restrictLists: ListRestriction[]; restrictNotes: string[] } {
  const out = pvDialogBase(p);
  return p.blocking && p.blocking.length > 0 ? { ...out, restrictNotes: [pvRefusalNote(p.blocking), ...out.restrictNotes] } : out;
}

function pvDialogBase(p: Parameters<typeof pvDialogProps>[0]): { templateId: string | null; restrictLists: ListRestriction[]; restrictNotes: string[] } {
  const templateId = p.chosen ?? pvTemplateChoice(p.templates, p.docTypes);
  const typeKey = p.templates.find((t) => t.id === templateId)?.typeKey ?? null;
  const warning = templateId && typeKey && p.bindings ? signatairesWarning(p.def, typeKey, p.bindings) : null;
  const restriction = campaignRestriction(p.def, p.config, p.items, p.campaign.id);
  const lists = p.listBindings === undefined ? p.bindings : p.listBindings;
  if (!lists) return { templateId, restrictLists: restriction, restrictNotes: [unreadSentence(p.config, restriction, p.campaign), ...(warning ? [warning] : [])] };

  const restrictLists = [...restriction];
  const notes: string[] = [];
  const seen = new Set(restriction.map((r) => r.typeKey));
  for (const b of lists) {
    if (b.kind !== 'list' || !KEY_PATTERN.test(b.typeKey) || seen.has(b.typeKey)) continue;
    seen.add(b.typeKey);
    restrictLists.push({ typeKey: b.typeKey, itemIds: [] });
    const note = `Liste « ${b.label.trim() || findType(p.def, b.typeKey)?.label || b.typeKey} » laissée vide : la recette ne limite pas ce type à une campagne.`;
    if (!notes.includes(note)) notes.push(note);
  }
  // Plus de 20 types : la restriction part telle quelle et le contrat refuse proprement ; jamais une liste qui montre tout le projet.
  if (restrictLists.length > RESTRICT_TYPES_MAX) notes.push(TOO_MANY_TYPES);
  const first = restrictLists.length === 0 ? unreadSentence(p.config, restriction, p.campaign) : restrictionSentence(p.campaign);
  return { templateId, restrictLists, restrictNotes: [first, ...notes, ...(warning ? [warning] : [])] };
}
