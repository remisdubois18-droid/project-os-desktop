/**
 * Entrée « Aide » (chantier U, lot U3 ; R-50 Q4) : repères pour commencer, « Les fonctions principales » (A1), « Les mots du
 * projet » (audit du 18/12/2026, U4, lus dans `docs/guide/LEXIQUE.md`), « Comprendre
 * les champs » pendant la saisie risque/budget (UI-05) et « État de vérification » des fonctions.
 * L'état est lu dans l'annexe du guide tenue par S (`docs/guide/etats.md`), importée telle quelle à la construction
 * (REP-20261005-1230-U, U-9 (b) ; exception des frontières `979e760`, REP-20261005-1630-U, U-14) : U n'en récrit
 * aucun texte. Toujours dans le menu, jamais masquée (R-51).
 * « Comprendre les champs » (`FieldsHelp`, `features/projects/`) est hors ligne : la page ne fait aucun appel réseau.
 * Audit du 18/12/2026 (PAR-T18) : « Pour commencer » donne d'abord six gestes de tous les jours, chacun avec un bouton qui y mène
 * (`everyday-gestures.ts`), puis les repères des cinq parties ; un champ « Chercher dans l’aide » trouve gestes et fonctions, sans IA.
 */
import { useEffect, useId, useState } from 'react';
import etats from '../../../../docs/guide/etats.md?raw';
import nouveautes from '../../../../docs/guide/NOUVEAUTES.md?raw';
import { buildLine } from '../../../core/domain/app-build';
import { ApiError, call, toApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button, ErrorBanner, Tabs } from '../../components/ui';
import { plural } from '../../components/text';
import { OtherActions } from '../../components/OtherActions';
import { Markdown } from './markdown';
import './help.css';
import { FieldsHelp } from '../projects/fields-help';
import { FUNCTION_TOPICS, FunctionTopicItem, FunctionsHelp, panelFor } from './functions-help';
import { EVERYDAY_GESTURES, gestureButton, gestureRoute, searchHelp, type EverydayGesture } from './everyday-gestures';
import { useNavigation } from '../../shell/navigation';
import { PROJECT_WORDS } from './lexicon';
import './help-mots.css';

export type HelpPanel = 'start' | 'fonctions' | 'mots' | 'champs' | 'etats' | 'nouveautes';
type Panel = HelpPanel;

/**
 * `from` : clé de l'entrée du menu d'où l'on vient ; une rubrique qui correspond à une fonction principale ouvre cet onglet.
 * `word` (audit du 18/12/2026, TRV-14) : repère d'un mot de « Les mots du projet » à montrer à l'arrivée (geste de la recherche).
 */
export function HelpPage({ initialPanel, from, word }: { initialPanel?: Panel | undefined; from?: string | null; word?: string | undefined }) {
  const [panel, setPanel] = useState<Panel>(initialPanel ?? panelFor(from));
  const [query, setQuery] = useState('');
  const searchId = useId();
  const found = searchHelp(query);
  const [exportError, setExportError] = useState<ApiError | null>(null);
  const [exportDone, setExportDone] = useState<string | null>(null);
  // SM-05 : journal technique du poste (codes, méthodes, nombres ; aucune donnée de l'espace), écrit là où la personne le choisit.
  const exportTechLog = async () => {
    setExportError(null);
    setExportDone(null);
    try {
      const target = await call('shell.chooseSaveTarget', {
        title: 'Exporter le journal technique',
        defaultPath: 'journal-technique.jsonl',
        filters: [{ name: 'Journal technique (lignes JSON)', extensions: ['jsonl'] }],
      });
      if (!target) return;
      const r = await call('techlog.export', { path: target.path, overwrite: target.replaceConfirmed });
      setExportDone(`Journal technique exporté : ${plural(r.lines, 'ligne', 'lignes')}${r.replaced ? ' ; fichier existant remplacé' : ''}.`);
    } catch (e) {
      setExportError(toApiError(e));
    }
  };
  return (
    <div className="page help">
      <header className="page-header">
        <div>
          <h1>Aide</h1>
          <p className="muted">Les gestes de tous les jours, où trouver les fonctions principales, les mots du projet et ce que veulent dire les champs.</p>
        </div>
      </header>
      <div className="help-search" role="search">
        <label htmlFor={searchId}>Chercher dans l’aide</label>{' '}
        <input id={searchId} type="search" placeholder="Par exemple : noter un risque" value={query} onChange={(e) => setQuery(e.target.value)} data-testid="help-search" />
      </div>
      {found !== null && <HelpSearchResults query={query.trim()} gestures={found.gestures} topics={found.topics} />}
      <Tabs<Panel>
        label="Rubriques de l’aide"
        active={panel}
        onChange={setPanel}
        panelClassName="tab-panel"
        tabs={[
          { key: 'start', label: 'Pour commencer' },
          { key: 'fonctions', label: 'Les fonctions principales' },
          { key: 'mots', label: 'Les mots du projet' },
          { key: 'champs', label: 'Comprendre les champs' },
          { key: 'etats', label: 'État de vérification' },
          { key: 'nouveautes', label: 'Nouveautés' },
        ]}
      >
        {panel === 'start' && (
          <section className="help-start">
            <h2>Les gestes de tous les jours</h2>
            <ul className="plain-list help-gestures" data-testid="help-gestures">
              {EVERYDAY_GESTURES.map((g) => (
                <GestureItem key={g.id} gesture={g} />
              ))}
            </ul>
            <h2>Se repérer dans l’application</h2>
            <ul>
              <li>« Mon travail » réunit ce qui demande votre attention dans vos projets : retards, réunions de la semaine, décisions, propositions.</li>
              <li>« Projets » liste vos projets ; « Nouveau projet » en crée un à partir d’une méthode.</li>
              <li>
                L’application a cinq parties, en haut de l’écran : « Ma journée » (votre travail du jour), « Portefeuille » (tous les projets), « Projet » (le projet
                ouvert), « Studio » (méthodes et modèles de documents) et « Paramètres » (services d’IA, connexions, sauvegarde, apparence…).
              </li>
              <li>
                Le menu de gauche montre les rubriques de la partie ouverte ; dans un projet, il montre huit espaces (Tableau de bord, Tâches, Planning, Risques et
                décisions, Réunions et communication, Budget et achats, Documents, Fiche projet) et seul l’espace ouvert montre ses rubriques.
              </li>
              <li>L’onglet « Les fonctions principales » explique en quelques phrases où trouver les fonctions les plus utiles.</li>
              <li>
                L’onglet « Les mots du projet » explique en une phrase les mots du métier (jalon, livrable, risque, recette…). Vous pouvez aussi taper « c’est quoi un jalon »
                dans « Rechercher ou demander ».
              </li>
            </ul>
          </section>
        )}
        {panel === 'fonctions' && <FunctionsHelp />}
        {panel === 'mots' && <ProjectWords word={word} />}
        {panel === 'champs' && (
          <section className="help-champs" data-testid="help-champs">
            <FieldsHelp />
          </section>
        )}
        {panel === 'etats' && (
          <section className="help-etats" data-testid="help-etats">
            <p className="muted small">
              Texte repris tel quel de l’annexe du guide d’utilisation. Certaines fonctions portent aussi un badge court là où elles
              s’activent.
            </p>
            <Markdown source={etats} />
          </section>
        )}
        {panel === 'nouveautes' && <ReleaseNotes />}
      </Tabs>
      {/* Audit de simplicité (S4) : geste rare, en bas de l'Aide sous « Autres gestes », plus en tête de page. */}
      <OtherActions>
        <Button onClick={() => void exportTechLog()}>Exporter le journal technique</Button>
        <ErrorBanner error={exportError} />
        {exportDone && (
          <p role="status" className="muted">
            {exportDone}
          </p>
        )}
      </OtherActions>
    </div>
  );
}

/** Audit du 18/12/2026 (TRV-14) : les mots du métier, une ou deux phrases chacun, lus dans `docs/guide/LEXIQUE.md`. */
function ProjectWords({ word }: { word?: string | undefined }) {
  useEffect(() => {
    if (!word) return;
    const el = document.getElementById(`mot-${word}`);
    el?.scrollIntoView?.({ block: 'center' });
    el?.focus({ preventScroll: true });
  }, [word]);
  return (
    <section className="help-mots" data-testid="help-mots">
      <p className="muted small">Les mots que l’application emploie pour parler d’un projet, expliqués simplement.</p>
      <dl className="help-mots-liste">
        {PROJECT_WORDS.map((w) => (
          <div key={w.id} id={`mot-${w.id}`} tabIndex={-1} className={w.id === word ? 'help-mot help-mot-choisi' : 'help-mot'} data-mot={w.id}>
            <dt>
              <strong>{w.word}</strong>
              {w.aliases.length > 0 && <span className="muted small"> (on dit aussi : {w.aliases.join(', ')})</span>}
            </dt>
            <dd>{w.definition}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** Un geste de tous les jours : ce qu'on fait, où, et le bouton qui y mène (PAR-T18). */
function GestureItem({ gesture: g }: { gesture: EverydayGesture }) {
  const nav = useNavigation();
  const button = gestureButton(g);
  return (
    <li data-gesture={g.id}>
      <h3>{g.title}</h3>
      <p>{g.how}</p>
      <Button size="sm" variant="secondary" aria-label={`${button} : ${g.title}`} onClick={() => nav.navigate(gestureRoute(g))}>
        {button}
      </Button>
    </li>
  );
}

/** Résultats de « Chercher dans l’aide » : gestes puis fonctions qui répondent ; sinon, renvoi à « Rechercher ou demander ». */
function HelpSearchResults({ query, gestures, topics }: { query: string; gestures: readonly string[]; topics: readonly string[] }) {
  const total = gestures.length + topics.length;
  return (
    <section className="help-search-results" aria-label="Résultats dans l’aide" data-testid="help-search-results">
      <p role="status" className="muted small">
        {total === 0
          ? `Rien dans l’aide pour « ${query} ». Essayez « Rechercher ou demander », en haut de l’écran (Ctrl + K) : il cherche aussi dans vos projets.`
          : `${plural(total, 'sujet trouvé', 'sujets trouvés')} dans l’aide pour « ${query} ».`}
      </p>
      {total > 0 && (
        <ul className="plain-list help-gestures">
          {EVERYDAY_GESTURES.filter((g) => gestures.includes(g.id)).map((g) => (
            <GestureItem key={g.id} gesture={g} />
          ))}
          {FUNCTION_TOPICS.filter((t) => topics.includes(t.id)).map((t) => (
            <FunctionTopicItem key={t.id} topic={t} />
          ))}
        </ul>
      )}
    </section>
  );
}

/** OPS-N01 (audit du 2026-12-16, chantier B8) : version installée, construction d'où elle vient, puis `docs/guide/NOUVEAUTES.md`. */
function ReleaseNotes() {
  const info = useQuery(() => call('app.info'), []);
  return (
    <section className="help-nouveautes" data-testid="help-nouveautes">
      {info.data && (
        <p data-testid="help-version">
          Version installée : <strong>{info.data.version}</strong>. {buildLine(info.data.build)}
        </p>
      )}
      <Markdown source={nouveautes} />
    </section>
  );
}
