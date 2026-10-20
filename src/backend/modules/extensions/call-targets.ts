/**
 * Cibles du journal des appels d'une exécution (`extension_calls.target`) : fabrique ET relecture, une seule source
 * (chantier `sec-fuites-modules`, correctif A, décision SEC-2).
 *
 * Le courtier écrit la cible en texte lisible ; `extensions.activity` la relit pour savoir ce qu'un appel désigne
 * (projet, objets d'un projet, objet) et décider si le compte qui lit le journal le lit. Les textes sont ceux d'avant le
 * correctif : aucune migration, les lignes anciennes se relisent de la même façon.
 *
 * Relecture stricte : un identifiant est fait de lettres, chiffres, `_` et `-` (identifiants de l'espace) ; tout texte
 * qui ne correspond pas exactement à une forme connue (identifiant fourni par l'extension avec des espaces, texte tronqué
 * à 300 caractères…) est « inconnu » — le lecteur doit alors lire tout l'espace. Les cibles qui ne désignent rien
 * (fichier choisi, accueil de l'espace, requête réseau, requêtes coupées par l'isolation, refus avant la cible) n'exigent
 * rien.
 */
import type { ExtensionPanelPlacement } from '../../../core/contracts/api/extensions';

/** Ce que désigne la cible d'un appel. */
export type CallDesignation =
  | { kind: 'none' }
  | { kind: 'project'; projectId: string }
  /** Tous les objets du projet (`typeKeys` nul), ou ceux de ces types : les objets listés ne sont pas tracés un à un. */
  | { kind: 'items'; projectId: string; typeKeys: string[] | null }
  | { kind: 'item'; itemId: string }
  | { kind: 'unknown' };

export const callTarget = {
  project: (projectId: string) => `projet ${projectId}`,
  items: (projectId: string, typeKeys?: string[]) => `objets du projet ${projectId}${typeKeys ? ` (types ${typeKeys.join(', ')})` : ''}`,
  item: (itemId: string) => `objet ${itemId}`,
  creation: (typeKey: string, projectId: string) => `proposition de création (${typeKey}) dans le projet ${projectId}`,
  /** Proposition sur un objet existant ; tout genre autre que `update` s'écrit « changement d'état » (texte d'avant). */
  change: (kind: string, itemId: string) => `proposition de ${kind === 'update' ? 'modification' : 'changement d’état'} de l’objet ${itemId}`,
  panel: (panel: { placement: ExtensionPanelPlacement; projectId: string | null } | null | undefined) =>
    `panneau (${panel ? (panel.placement === 'project' ? `projet ${panel.projectId}` : 'accueil de l’espace') : 'aucun'})`,
};

const ID = '([A-Za-z0-9_-]+)';
const KEY = '[A-Za-z0-9_.-]+';
const FORMS: [RegExp, (m: RegExpMatchArray) => CallDesignation][] = [
  [new RegExp(`^projet ${ID}$`), (m) => ({ kind: 'project', projectId: m[1]! })],
  [new RegExp(`^objets du projet ${ID}$`), (m) => ({ kind: 'items', projectId: m[1]!, typeKeys: null })],
  [new RegExp(`^objets du projet ${ID} \\(types (${KEY}(?:, ${KEY})*)\\)$`), (m) => ({ kind: 'items', projectId: m[1]!, typeKeys: m[2]!.split(', ') })],
  [new RegExp(`^objet ${ID}$`), (m) => ({ kind: 'item', itemId: m[1]! })],
  [new RegExp(`^proposition de création \\(${KEY}\\) dans le projet ${ID}$`), (m) => ({ kind: 'project', projectId: m[1]! })],
  [new RegExp(`^proposition de (?:modification|changement d’état) de l’objet ${ID}$`), (m) => ({ kind: 'item', itemId: m[1]! })],
  [new RegExp(`^panneau \\(projet ${ID}\\)$`), (m) => ({ kind: 'project', projectId: m[1]! })],
];
/** Cibles sans désignation : refus avant la cible, fichier, accueil de l'espace, aucun panneau, isolation, réseau. */
const NONE = [/^$/, /^fichier[ :]/, /^panneau \((?:accueil de l’espace|aucun)\)$/, /^requêtes du processus isolé$/, /^(?:GET|POST|PUT|PATCH|DELETE) /];

/** Relecture d'une cible du journal (texte exact écrit par `callTarget`). */
export function callDesignation(target: string): CallDesignation {
  for (const [re, make] of FORMS) {
    const m = target.match(re);
    if (m) return make(m);
  }
  return NONE.some((re) => re.test(target)) ? { kind: 'none' } : { kind: 'unknown' };
}
