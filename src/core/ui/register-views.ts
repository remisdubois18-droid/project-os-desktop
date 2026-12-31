/**
 * D-363 — Écrans en double du menu du projet : une vue liste de la méthode qui ne montre que les éléments d'un module (réunions,
 * marchés) faisait une seconde rubrique à côté de l'écran du module (« Registre des réunions » à côté de « Réunions »,
 * « Registre des marchés » à côté de « Marchés et achats »). Quand l'écran du module est là, la vue n'est plus une rubrique :
 * elle devient un onglet interne de cet écran (même liste : recherche, tri, colonnes, impression, export). Sans le module (méthode
 * sans type de réunion, bloc des marchés absent ou invalide), la vue reste une rubrique du menu : rien n'est perdu.
 *
 * Même principe que D-317 pour le registre des décisions (`isDecisionListView`), à ceci près que la vue est gardée dans l'écran.
 * Fonctions pures : la même règle sert le menu, l'ouverture d'une vue par sa clé et l'écran du module. Les méthodes fournies ne
 * changent pas (définitions figées par empreinte) : seule la présentation change.
 */
import type { MethodDefinition, ViewDef } from '../contracts/method';
import { resolveAgileConfig } from '../agile/config';
import { findType } from '../domain/method-model';
import { resolveGuestsConfig } from '../guests/config';
import { resolveProcurementConfig } from '../procurement/config';

/** Écrans de module qui reprennent les vues liste de leurs éléments (clé de l'onglet de module). */
export type RegisterHolder = 'meetings' | 'procurement';

const contractKeysCache = new WeakMap<MethodDefinition, ReadonlySet<string>>();

/**
 * Types de marché déclarés par un bloc `modules.procurement` valide ; vide sans bloc ou si le bloc est invalide. Gardé par définition
 * (le menu est recalculé à chaque affichage ; une définition n'est jamais modifiée en place).
 */
function contractTypeKeys(def: MethodDefinition): ReadonlySet<string> {
  let keys = contractKeysCache.get(def);
  if (!keys) {
    const { config } = resolveProcurementConfig(def);
    keys = new Set(config ? config.contracts.map((c) => c.typeKey) : []);
    contractKeysCache.set(def, keys);
  }
  return keys;
}

/**
 * Écran de module qui reprend cette vue, d'après ses types seuls (sans regarder si l'écran est disponible) : une vue liste dont tous
 * les types sont des réunions (trait `meeting`) → « meetings » ; dont tous les types sont des marchés du bloc des achats →
 * « procurement » ; sinon `null`.
 */
export function registerHolderOf(def: MethodDefinition, view: ViewDef): RegisterHolder | null {
  if (view.kind !== 'list' || view.typeKeys.length === 0) return null;
  if (view.typeKeys.every((k) => !!findType(def, k)?.traits.includes('meeting'))) return 'meetings';
  const contracts = contractTypeKeys(def);
  if (contracts.size > 0 && view.typeKeys.every((k) => contracts.has(k))) return 'procurement';
  return null;
}

/**
 * Écran de module qui reprend la vue `viewKey`, si cet écran est présent dans le menu (`moduleKeys` : clés des onglets de module
 * disponibles) ; `null` sinon — la vue reste alors une rubrique.
 */
export function absorbingModule(def: MethodDefinition, viewKey: string, moduleKeys: readonly string[]): RegisterHolder | null {
  const view = def.views.find((v) => v.key === viewKey);
  const holder = view ? registerHolderOf(def, view) : null;
  return holder && moduleKeys.includes(holder) ? holder : null;
}

/**
 * Rubriques réunies hors du menu complet (D-815) : le suivi du module et la liste de la méthode qui montre les mêmes éléments deviennent
 * une seule rubrique, avec un choix entre les deux affichages.
 */
export const TWIN_SCREENS = [
  { module: 'changes', trait: 'change', label: 'Changements', first: 'À décider et effets' },
  { module: 'deliverables', trait: 'deliverable', label: 'Livrables', first: 'À valider et à produire' },
] as const;

/**
 * Liste de la méthode qui répète le suivi du module : elle porte le nom de la rubrique réunie et montre tous les éléments suivis, sans
 * condition. Une liste d'un autre nom (« Carnet de produit », « Exigences »…) est une rubrique à elle, même si ses éléments sont des livrables.
 */
export function twinViewOf(def: MethodDefinition, twin: (typeof TWIN_SCREENS)[number]): ViewDef | undefined {
  const followed = def.objectTypes.filter((t) => t.traits.includes(twin.trait)).map((t) => t.key);
  return def.views.find((v) => v.kind === 'list' && v.label === twin.label && !v.showWhen && !v.showPeriod && v.typeKeys.every((k) => followed.includes(k)) && followed.every((k) => v.typeKeys.includes(k)));
}

/** Rubrique qui n'est qu'un geste d'une autre : hors du menu complet, elle en devient l'affichage (UXE-23). */
export const PART_SCREENS: Readonly<Record<string, string>> = { workload: 'leveling' };

/**
 * Module dont la rubrique montre les mêmes éléments que cette liste de la méthode, ou `null` (UXE-23) : la liste le dit sous son titre, avec le
 * chemin de l'autre. Une liste sous condition, d'un autre type ou d'une partie seulement n'est pas la même liste.
 */
export function sameRowsModule(def: MethodDefinition, view: ViewDef): string | null {
  if (view.kind !== 'list' || view.showWhen || view.showPeriod || view.typeKeys.length === 0) return null;
  const twin = TWIN_SCREENS.find((t) => twinViewOf(def, t) === view);
  if (twin) return twin.module;
  if (view.typeKeys.every((k) => !!findType(def, k)?.traits.includes('document'))) return 'documents';
  const only = view.typeKeys.length === 1 ? view.typeKeys[0] : null;
  if (only && resolveAgileConfig(def).config?.sprintType === only) return 'agile';
  if (only && resolveGuestsConfig(def).config?.programme?.typeKey === only) return 'guests';
  return null;
}

/** Vues liste reprises par l'écran du module `holder`, dans l'ordre de la méthode (l'écran est supposé présent). */
export function registerViewsOf(def: MethodDefinition, holder: RegisterHolder): ViewDef[] {
  return def.views.filter((v) => registerHolderOf(def, v) === holder);
}
