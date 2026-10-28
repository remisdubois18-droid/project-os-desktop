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
    text: 'Le Kanban range les éléments d’un projet en colonnes : celles de la méthode, ou des colonnes que vous créez quand la méthode n’en fixe pas. Ouvrez un projet dans « {rubrique} », choisissez la vue Kanban, puis glissez une carte pour la déplacer ou la placer à l’endroit voulu. Sur une carte, « Étiquettes » pose des mots colorés ; « Filtrer » cache des cartes sur cet écran sans rien changer à vos données ; « Limite de cartes… » vous prévient quand le nombre fixé pour une colonne est atteint, sans jamais bloquer.',
  },
  {
    id: 'documents-projet',
    title: 'Voir un document ou une présentation',
    entry: 'shell:projects',
    text: 'Les documents d’un projet sont dans son onglet « Documents », présent quand la méthode du projet prévoit des documents. Une présentation jointe à une réunion s’affiche dans la console de la réunion. Commencez par « {rubrique} ».',
  },
  {
    id: 'compte-rendu',
    title: 'Le compte rendu d’une réunion',
    entry: 'shell:meetings',
    text: 'Quand une réunion est tenue, son brouillon de compte rendu est préparé dans l’onglet « Compte rendu » de la réunion. Relisez-le, corrigez-le, puis publiez-le pour le figer. Les réunions se retrouvent dans « {rubrique} ».',
  },
  {
    id: 'transcription',
    title: 'La transcription d’un enregistrement',
    entry: 'recordings',
    text: 'Dans l’écran d’une réunion, le panneau « Transcription » enchaîne l’enregistrement (ou l’import d’un fichier son), la transcription sur ce poste, l’avancement et le résultat. Les enregistrements restent aussi rangés dans « {rubrique} ». La transcription n’est pas disponible partout : voyez l’onglet « État de vérification » de cette aide avant de compter dessus, et relisez toujours le texte obtenu.',
  },
  {
    id: 'modeles',
    title: 'Les modèles de documents',
    entry: 'documents',
    text: 'Dans « {rubrique} », importez un modèle Word ou tableur, faites-le correspondre aux données de vos projets, puis générez un document. Une valeur absente est signalée, jamais inventée.',
  },
  {
    id: 'methodes',
    title: 'Les méthodes',
    entry: 'studio',
    text: 'Une méthode décide des types d’éléments, des vues et des étapes d’un projet. « {rubrique} » permet de partir d’une méthode fournie ou d’en préparer une. Un projet se crée toujours à partir d’une méthode.',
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

export function FunctionsHelp() {
  const nav = useNavigation();
  return (
    <section className="help-fonctions" data-testid="help-fonctions">
      <p className="muted small">Six fonctions pour s’y retrouver. Chacune a un bouton qui mène à son écran.</p>
      <ul className="plain-list">
        {FUNCTION_TOPICS.map((t) => {
          const label = labelOfEntry(t.entry) ?? t.title;
          return (
            <li key={t.id} data-topic={t.id}>
              <h3>{t.title}</h3>
              <p>{t.text.replace('{rubrique}', label)}</p>
              <Button size="sm" variant="secondary" aria-label={`Y aller : ${t.title}`} onClick={() => nav.navigate(routeOf(t.entry))}>
                Y aller
              </Button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
