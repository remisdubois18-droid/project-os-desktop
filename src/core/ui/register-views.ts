/**
 * D-363 — Écrans en double du menu du projet : une vue liste de la méthode qui ne montre que les éléments d'un module (réunions,
 * marchés) faisait une seconde rubrique à côté de l'écran du module (« Registre des réunions » à côté de « Réunions »,
 * « Registre des marchés » à côté de « Marchés et achats »). Quand l'écran du module est là, la vue n'est plus une rubrique :
 * elle devient un onglet interne de cet écran (même liste : recherche, tri, colonnes, impression, export). Sans le module (méthode
 * sans type de réunion, bloc des marchés absent ou invalide), la vue reste une rubrique du menu : rien n'est perdu.
 *
 * Même principe pour les demandes de changement (audit du 18/12/2026, REG-07) : la vue « Changements » de la méthode par phases devient
 * un onglet de la page « Demandes de changement ».
 *
 * Même principe que D-317 pour le registre des décisions (`isDecisionListView`), à ceci près que la vue est gardée dans l'écran.
 * Fonctions pures : la même règle sert le menu, l'ouverture d'une vue par sa clé et l'écran du module. Les méthodes fournies ne
 * changent pas (définitions figées par empreinte) : seule la présentation change.
 */
import type { MethodDefinition, ViewDef } from '../contracts/method';
import { findType } from '../domain/method-model';
import { resolveProcurementConfig } from '../procurement/config';

/** Écrans de module qui reprennent les vues liste de leurs éléments (clé de l'onglet de module). */
export type RegisterHolder = 'meetings' | 'procurement' | 'changes';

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
 * « procurement » ; dont tous les types sont des demandes de changement (trait `change`) → « changes » (audit du 18/12/2026, REG-07 :
 * une seule page « Demandes de changement ») ; sinon `null`.
 */
export function registerHolderOf(def: MethodDefinition, view: ViewDef): RegisterHolder | null {
  if (view.kind !== 'list' || view.typeKeys.length === 0) return null;
  if (view.typeKeys.every((k) => !!findType(def, k)?.traits.includes('meeting'))) return 'meetings';
  const contracts = contractTypeKeys(def);
  if (contracts.size > 0 && view.typeKeys.every((k) => contracts.has(k))) return 'procurement';
  if (view.typeKeys.every((k) => !!findType(def, k)?.traits.includes('change'))) return 'changes';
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

/** Vues liste reprises par l'écran du module `holder`, dans l'ordre de la méthode (l'écran est supposé présent). */
export function registerViewsOf(def: MethodDefinition, holder: RegisterHolder): ViewDef[] {
  return def.views.filter((v) => registerHolderOf(def, v) === holder);
}
