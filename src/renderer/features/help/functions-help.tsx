/**
 * Aide › « Toutes les fonctions » (D-1415) : ce que fait Project OS, rangé par besoin (`shell/menu/all-functions.ts`), un lien par fonction. Celles d'un
 * projet s'ouvrent dans le projet choisi en haut. Dessous, huit fonctions expliquées en deux ou trois phrases (A1-MENU-SIMPLE ; D-59) : le
 * libellé de la rubrique y est **lu au registre** des rubriques, jamais recopié.
 */
import { useId, useState } from 'react';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { neverChanges } from '../../api/refresh';
import { plural } from '../../components/text';
import { askAddSpace, type CurrentProjectNav } from '../projects/current-project-nav';
import { navOf, readRecentNavs } from '../projects/recent-projects';
import { allFunctions, answers, NEEDS, type FunctionLine } from '../../shell/menu/all-functions';
import './functions-help.css';
import { workspaceSections } from '../registry';
import { Button, FormField } from '../../components/ui';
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
    // NOV-02 (audit du 21/12/2026) : paragraphe ramené à l'essentiel ; le détail est dans le guide complet.
    text: 'Le tableau Kanban range les cartes d’un projet en colonnes que vous créez, nommez et déplacez comme vous voulez. Déplacer une carte vers la colonne d’un statut de la méthode lui donne ce statut ; une colonne que vous avez ajoutée ne fait que ranger. Pour que le tableau ne fasse que ranger, cliquez « Changer… », à côté de « Déplacer une carte change son statut ». Le menu d’une colonne permet de la trier, la replier, la copier ou d’en ajouter une à côté.',
  },
  {
    id: 'retrouver-projet',
    title: 'Retrouver un projet',
    entry: 'shell:projects',
    text: 'Dans « {rubrique} » (partie « Portefeuille »), mettez un projet en favori avec l’étoile : il est rangé dans le bloc « Favoris ». Les projets ouverts en dernier sont dans « Récents », et « Rechercher un projet » trouve un projet par son nom ou son code. Les projets en cours sont aussi listés dans le menu de « Ma journée » et de « Projet », et favoris et récents ne sont vus que par vous.',
  },
  {
    id: 'chercher-partout',
    title: 'Chercher partout',
    entry: 'shell:projects',
    text: 'Le bouton « Rechercher ou demander » en haut du menu, ou Ctrl + K, ouvre une fenêtre : écrivez ce que vous voulez faire (« ajouter une tâche ») pour y aller directement ou lire la fiche d’aide, ou ce que vous cherchez dans les projets, les éléments, les réunions et les commentaires. Si l’assistant IA est branché, la question peut lui être passée. Les éléments archivés et la corbeille se cherchent sous « Plus de critères », et un clic sur un résultat l’ouvre dans la partie « Projet ».',
  },
  {
    id: 'documents-projet',
    title: 'Voir un document ou une présentation',
    entry: 'shell:projects',
    text: 'Ouvrez le projet depuis « {rubrique} » : ses documents sont dans la rubrique « Documents » du volet « Documents » de son menu, présente quand la méthode du projet prévoit des documents. Une présentation jointe à une réunion s’affiche dans la console de la réunion.',
  },
  {
    id: 'compte-rendu',
    title: 'Le compte rendu d’une réunion',
    entry: 'shell:meetings',
    text: 'Quand une réunion est tenue, son brouillon de compte rendu est préparé dans l’onglet « Compte rendu » de la réunion. Relisez-le, corrigez-le, puis cliquez « Valider le compte rendu » pour le figer. Les réunions de tous les projets se retrouvent dans « {rubrique} » (partie « Portefeuille »), et celles d’un projet dans le volet « Réunions et communication » de son menu.',
  },
  {
    id: 'transcription',
    title: 'La transcription d’un enregistrement',
    entry: 'recordings',
    text: 'Dans l’écran d’une réunion, le panneau « Transcription » enchaîne l’enregistrement (ou l’import d’un fichier son), la transcription sur ce poste, l’avancement et le résultat. Les enregistrements de tous les projets se retrouvent dans la partie « Portefeuille », rubrique « Réunions », affichage « {rubrique} ». Relisez toujours le texte obtenu : une transcription automatique fait des erreurs.',
  },
  {
    id: 'modeles',
    title: 'Les modèles de documents',
    entry: 'documents',
    text: 'Dans la partie « Studio », ouvrez « Modèles », puis « {rubrique} », sous « Voir aussi ». Importez un modèle Word ou tableur, faites-le correspondre aux données de vos projets, puis générez un document. Une valeur absente est signalée, jamais inventée.',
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

/** Onglet de l'Aide à ouvrir d'emblée : « Toutes les fonctions » quand on vient d'une rubrique qui y correspond. */
export function panelFor(fromKey: string | null | undefined): 'start' | 'fonctions' {
  return fromKey && FUNCTION_TOPICS.some((t) => t.entry === fromKey) ? 'fonctions' : 'start';
}

/** `from` : rubrique d'où l'on vient ; les explications sont ouvertes quand l'une d'elles en parle. */
export function FunctionsHelp({ from }: { from?: string | null }) {
  const nav = useNavigation();
  const id = useId();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const active = useQuery(() => call('projects.list', { status: ['active'] }), []).data;
  const projects = active ?? [];
  const [asked, setAsked] = useState('');
  const read = useQuery(async () => (asked ? navOf(asked) : ((await readRecentNavs())[0] ?? null)), [asked], neverChanges).data ?? null;
  // Le projet d'avant n'ouvre plus rien pendant que le nouveau se lit.
  const project = asked && read?.projectId !== asked ? null : read;
  const all = allFunctions([...SHELL_ENTRIES, ...workspaceSections()]);
  const found = all.filter((l) => answers(l, query));
  const lines = (list: readonly FunctionLine[]) => (
    <ul className="functions-list">
      {list.map((l) => (
        <FunctionLink key={l.id} line={l} project={project} />
      ))}
    </ul>
  );
  return (
    <section className="help-fonctions" data-testid="help-fonctions">
      <p className="muted small">Tout ce que fait Project OS, rangé par besoin. Cliquez sur une fonction pour y aller.</p>
      <div className="functions-tools">
        <FormField label="Rechercher une fonction" htmlFor={`${id}-q`}>
          <input id={`${id}-q`} type="search" value={query} onChange={(e) => setQuery(e.target.value)} />
        </FormField>
        {projects.length > 0 && (
          <FormField label="Ouvrir les fonctions d’un projet dans" htmlFor={`${id}-p`}>
            <select id={`${id}-p`} value={asked || (project?.projectId ?? '')} onChange={(e) => setAsked(e.target.value)}>
              {!asked && !project && <option value="">Choisir un projet</option>}
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </FormField>
        )}
      </div>
      <p className="sr-only" role="status">
        {query.trim() ? plural(found.length, 'fonction trouvée', 'fonctions trouvées', 'Aucune fonction trouvée') : ''}
      </p>
      {active?.length === 0 && <p className="muted small">Les fonctions d’un projet s’ouvrent dès que vous en avez un.</p>}
      {found.length === 0 && <p className="muted">Aucune fonction ne répond à « {query.trim()} ». Essayez un autre mot, ou cherchez dans le guide.</p>}
      {[{ key: 'nouveau', title: 'Nouveautés' } as const, ...NEEDS].map((n) => {
        // Une nouveauté est aussi rangée à sa place : une recherche ne la montre qu'une fois.
        const mine = found.filter((l) => (n.key === 'nouveau' ? l.since && !query.trim() : l.need === n.key));
        if (mine.length === 0) return null;
        const shown = open.has(n.key) || query.trim() !== '';
        return (
          <details
            // Un autre mot rouvre un groupe replié à la main : ses réponses ont changé.
            key={`${n.key} ${query.trim()}`}
            data-need={n.key}
            open={shown}
            onToggle={(e) => {
              const now = e.currentTarget.open;
              if (now === shown) return;
              setOpen((o) => new Set(now ? [...o, n.key] : [...o].filter((k) => k !== n.key)));
            }}
          >
            <summary>
              {n.title} <span className="muted small">{plural(mine.length, 'fonction', 'fonctions')}</span>
            </summary>
            {lines(mine)}
          </details>
        );
      })}
      <details open={panelFor(from) === 'fonctions' || undefined} data-need="expliquees">
        <summary>Huit fonctions expliquées</summary>
        <ul className="plain-list">
          {FUNCTION_TOPICS.map((t) => {
            const label = labelOfEntry(t.entry) ?? t.title;
            return (
              <li key={t.id} data-topic={t.id}>
                <h3 aria-level={2}>{t.title}</h3>
                <p>{t.text.replace('{rubrique}', label)}</p>
                <Button size="sm" variant="secondary" aria-label={`Y aller : ${t.title}`} onClick={() => nav.navigate(routeOf(t.entry))}>
                  Y aller
                </Button>
              </li>
            );
          })}
        </ul>
      </details>
    </section>
  );
}

/** Une fonction et son lien ; absente du projet choisi, elle propose d'ajouter sa rubrique ou dit qu'elle n'y est pas. */
function FunctionLink({ line, project }: { line: FunctionLine; project: CurrentProjectNav | null }) {
  const nav = useNavigation();
  const link = (go: () => void, note?: string) => (
    <li>
      <button type="button" className="link-button" onClick={go}>
        {line.label}
      </button>
      {note && <span className="muted small"> {note}</span>}
    </li>
  );
  if (line.entry) return link(() => nav.navigate(routeOf(line.entry!)));
  const tab = project && line.tab?.(project);
  if (project && tab) return link(() => nav.navigate({ kind: 'project', projectId: project.projectId, tab }));
  const { space, before } = line;
  if (before) return link(() => nav.navigate(routeOf(before)), `(à préparer dans « ${labelOfEntry(before)} »)`);
  if (!project) return <li>{line.label}</li>;
  if (!space || !project.addSpace)
    return (
      <li>
        {line.label} <span className="muted small">(pas dans ce projet)</span>
      </li>
    );
  return link(() => {
    nav.navigate({ kind: 'project', projectId: project.projectId });
    askAddSpace(project.projectId, space);
  }, '(rubrique à ajouter à ce projet)');
}
