/**
 * Modèle neutre de compte rendu de réunion (CR-MODELE étape 1, C-b : « un modèle neutre est fourni ») — données pures.
 *
 * Anonyme et sans appartenance comme toute la bibliothèque générique (`library.ts`) : aucun nom d'organisation, aucune
 * métadonnée. Il est fourni **avec ses correspondances** vers la liste fermée du compte rendu (`minutes-sources.ts`) : une
 * copie ajoutée à l'espace est donc un modèle de compte rendu (marque déduite, C-d), publiable sans rattachement.
 *
 * Choix de la session (à confirmer, réversible) : il n'apparaît pas dans la liste `documents.library` (catalogue d'avant
 * inchangé, témoins `documents` et `bao13-bibliotheque`) ; il s'ajoute par sa clé (`documents.addFromLibrary`), l'écran de
 * l'étape 2 décidant où le proposer. La clé, la version et les emplacements sont un contrat (évolution = nouvelle version).
 */
import type { Binding } from '../contracts/api/documents';
import { MINUTES_SECTIONS_LIST } from '../contracts/api/documents';
import type { LibraryTemplate } from './library';

export const MINUTES_LIBRARY_KEY = 'generique.compte_rendu_reunion';

export const MINUTES_LIBRARY: readonly LibraryTemplate[] = [
  {
    key: MINUTES_LIBRARY_KEY,
    version: 1,
    name: 'Compte rendu de réunion (modèle neutre)',
    description: 'Compte rendu d’une réunion, rempli depuis sa version publiée : en-tête de la réunion, puis chaque section du compte rendu.',
    blocks: [
      { kind: 'title', text: 'Compte rendu — {{objet}}' },
      { kind: 'field', label: 'Réunion', text: '{{reference}}' },
      { kind: 'field', label: 'Date', text: '{{date}}' },
      { kind: 'field', label: 'Projet', text: '{{projet}}' },
      { kind: 'field', label: 'Type de réunion', text: '{{type}}' },
      { kind: 'field', label: 'Version', text: '{{version}}, publiée le {{publie_le}} par {{publie_par}}' },
      { kind: 'heading', text: 'Contenu' },
      { kind: 'table', list: 'sections', columns: [{ header: 'Section', column: 'titre' }, { header: 'Contenu', column: 'texte' }] },
    ],
  },
];

const BINDINGS: Readonly<Record<string, readonly Binding[]>> = {
  [MINUTES_LIBRARY_KEY]: [
    { slot: 'objet', kind: 'scalar', source: 'reunion.title', label: 'Réunion — Objet' },
    { slot: 'reference', kind: 'scalar', source: 'reunion.ref', label: 'Réunion — Référence' },
    { slot: 'date', kind: 'scalar', source: 'reunion.date', label: 'Réunion — Date' },
    { slot: 'projet', kind: 'scalar', source: 'project.name', label: 'Projet — Nom' },
    { slot: 'type', kind: 'scalar', source: 'cr.meetingType', label: 'Compte rendu — Type de réunion' },
    { slot: 'version', kind: 'scalar', source: 'cr.version', label: 'Compte rendu — Numéro de version' },
    { slot: 'publie_le', kind: 'scalar', source: 'cr.publishedAt', label: 'Compte rendu — Date de publication' },
    { slot: 'publie_par', kind: 'scalar', source: 'cr.publishedBy', label: 'Compte rendu — Publié par' },
    {
      slot: 'sections',
      kind: 'list',
      typeKey: MINUTES_SECTIONS_LIST,
      label: 'Sections du compte rendu publié',
      filter: 'all',
      columns: [
        { column: 'titre', source: 'title', label: 'Titre de la section' },
        { column: 'texte', source: 'body', label: 'Texte de la section' },
      ],
    },
  ],
};

/** Correspondances fournies avec un modèle de la bibliothèque (modèle de compte rendu seulement) ; `[]` sinon. */
export function libraryBindings(key: string): Binding[] {
  return structuredClone([...(BINDINGS[key] ?? [])]);
}
