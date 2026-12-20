/**
 * Aide › « Les fonctions principales » (A1-MENU-SIMPLE ; D-59) : six fonctions, chacune en deux ou trois phrases (à
 * quoi ça sert, où la trouver) avec un bouton « Y aller ». Le libellé de la rubrique est **lu au registre** des
 * rubriques (jamais recopié) ; le texte décrit ce qui existe à la tête de départ du chantier et reste général :
 * aucune promesse sur ce que d'autres chantiers ajoutent.
 */
import { workspaceSections } from '../registry';
import { Button } from '../../components/ui';
import { routeOf, SHELL_ENTRIES } from '../../shell/menu/model';
import { useNavigation } from '../../shell/navigation';

export interface FunctionTopic {
  id: string;
  title: string;
  /** Clé de l'entrée du menu (rubrique ou écran du cadre) où mène « Y aller ». */
  entry: string;
  /** Deux ou trois phrases ; `{rubrique}` est remplacé par le libellé lu au registre. */
  text: string;
}

export const FUNCTION_TOPICS: readonly FunctionTopic[] = [
  {
    id: 'kanban',
    title: 'Le tableau Kanban d’un projet',
    entry: 'shell:projects',
    text: 'Le tableau Kanban range les cartes d’un projet en colonnes que vous créez, nommez, déplacez et archivez comme vous voulez ; c’est un outil facultatif. Par défaut, déplacer une carte dans une colonne qui porte un statut change son statut et l’avancement suit (une colonne que vous ajoutez ne fait que ranger) : la phrase au-dessus des colonnes le dit, et l’entrée « Choisir si déplacer une carte change son statut… » du menu du tableau en fait un simple rangement. Pour changer le statut d’une carte, ouvrez-la ou déplacez-la dans la colonne de ce statut (une règle « carte arrivée dans une colonne » part alors comme pour un simple rangement). Dans le menu d’une colonne, vous pouvez la trier (les cartes sont vraiment rangées, et « Annuler » remet l’ordre d’avant), la replier, la copier ou ajouter une colonne à sa gauche ou à sa droite ; glissez son en-tête pour la déplacer, et une carte peut porter des listes à cocher.',
  },
  {
    id: 'retrouver-projet',
    title: 'Retrouver un projet',
    entry: 'shell:projects',
    text: 'Dans « {rubrique} » (partie « Portefeuille »), mettez un projet en favori avec l’étoile : il est rangé dans le bloc « Favoris ». Les projets ouverts en dernier sont dans « Récents », et « Chercher un projet » trouve un projet par son nom ou son code. Les projets en cours sont aussi listés dans le menu de « Ma journée » et de « Projet », et favoris et récents ne sont vus que par vous.',
  },
  {
    id: 'chercher-partout',
    title: 'Chercher partout',
    entry: 'shell:projects',
    text: 'Le bouton « Rechercher ou demander » de la barre du haut, ou Ctrl + K, ouvre une fenêtre : écrivez ce que vous voulez faire (« ajouter un risque ») pour y aller directement, ou ce que vous cherchez dans les projets, les éléments, les réunions et les commentaires. Si l’assistant IA est branché, la question peut lui être passée. Les éléments archivés et la corbeille se cherchent en cochant leur case, et un clic sur un résultat l’ouvre dans la partie « Projet ».',
  },
  {
    id: 'documents-projet',
    title: 'Voir un document ou une présentation',
    entry: 'shell:projects',
    text: 'Ouvrez le projet depuis « {rubrique} » : ses documents sont dans la rubrique « Documents » de l’espace « Documents » de son menu, présente quand la méthode du projet prévoit des documents. Une présentation jointe à une réunion s’affiche dans la console de la réunion.',
  },
  {
    id: 'compte-rendu',
    title: 'Le compte rendu d’une réunion',
    entry: 'shell:meetings',
    text: 'Quand une réunion est tenue, son brouillon de compte rendu est préparé dans l’onglet « Compte rendu » de la réunion. Relisez-le, corrigez-le, puis publiez-le pour le figer. Les réunions de tous les projets se retrouvent dans « {rubrique} » (partie « Portefeuille »), et celles d’un projet dans l’espace « Réunions et communication » de son menu.',
  },
  {
    id: 'transcription',
    title: 'La transcription d’un enregistrement',
    entry: 'recordings',
    text: 'Dans l’écran d’une réunion, le panneau « Transcription » enchaîne l’enregistrement (ou l’import d’un fichier son), la transcription sur ce poste, l’avancement et le résultat. Les enregistrements restent aussi rangés dans « {rubrique} » (partie « Portefeuille »). La transcription n’est pas disponible partout : voyez l’onglet « État de vérification » de cette aide avant de compter dessus, et relisez toujours le texte obtenu.',
  },
  {
    id: 'modeles',
    title: 'Les modèles de documents',
    entry: 'documents',
    text: 'Dans « {rubrique} » (partie « Studio »), importez un modèle Word ou tableur, faites-le correspondre aux données de vos projets, puis générez un document. Une valeur absente est signalée, jamais inventée.',
  },
  {
    id: 'methodes',
    title: 'Les méthodes',
    entry: 'studio',
    text: 'Une méthode décide des types d’éléments, des vues et des étapes d’un projet. « {rubrique} », dans la partie « Studio », permet de partir d’une méthode fournie ou d’en préparer une. Un projet se crée toujours à partir d’une méthode.',
  },
];

/** Libellé d'une entrée du menu, lu au registre des rubriques (et aux entrées du cadre). */
export function labelOfEntry(key: string): string | undefined {
  return SHELL_ENTRIES.find((e) => e.key === key)?.label ?? workspaceSections().find((s) => s.key === key)?.label;
}

/** Onglet de l'Aide à ouvrir d'emblée : « Les fonctions principales » quand on vient d'une rubrique qui y correspond. */
export function panelFor(fromKey: string | null | undefined): 'start' | 'fonctions' {
  return fromKey && FUNCTION_TOPICS.some((t) => t.entry === fromKey) ? 'fonctions' : 'start';
}

/** Un sujet, avec son bouton « Y aller » ; sert aussi aux résultats de la recherche dans l'Aide (PAR-T18). */
export function FunctionTopicItem({ topic: t }: { topic: FunctionTopic }) {
  const nav = useNavigation();
  const label = labelOfEntry(t.entry) ?? t.title;
  return (
    <li data-topic={t.id}>
      <h3>{t.title}</h3>
      <p>{t.text.replace('{rubrique}', label)}</p>
      <Button size="sm" variant="secondary" aria-label={`Y aller : ${t.title}`} onClick={() => nav.navigate(routeOf(t.entry))}>
        Y aller
      </Button>
    </li>
  );
}

export function FunctionsHelp() {
  return (
    <section className="help-fonctions" data-testid="help-fonctions">
      <p className="muted small">Quelques fonctions pour s’y retrouver. Chacune a un bouton qui mène à son écran.</p>
      <ul className="plain-list">
        {FUNCTION_TOPICS.map((t) => (
          <FunctionTopicItem key={t.id} topic={t} />
        ))}
      </ul>
    </section>
  );
}
