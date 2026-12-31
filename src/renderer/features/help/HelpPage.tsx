/**
 * Entrée « Aide » (chantier U, lot U3) : repères pour commencer, « Comment faire… » (fiches des tâches de base, audit du
 * 21/12/2026, NOV-02), « Toutes les fonctions » (D-1415), « Comprendre les champs » pendant la saisie risque/budget (UI-05), les
 * raccourcis clavier (ERG-18), le guide complet, les nouveautés et les logiciels libres livrés (EFC-13). Toujours dans le menu, jamais masquée (R-51).
 * L'onglet « État de vérification » est retiré de l'application (choix du propriétaire, 21/12/2026) : l'état des fonctions reste
 * dans l'annexe technique `docs/guide/etats.md`, pour l'équipe du produit.
 * Ouverte depuis une rubrique qui a sa fiche, ou par un résultat « Aide : … » de la recherche, l'Aide montre cette fiche.
 * « Comprendre les champs » (`FieldsHelp`, `features/projects/`) est hors ligne : la page ne fait aucun appel réseau.
 */
import { useEffect, useState } from 'react';
import nouveautes from '../../../../docs/guide/NOUVEAUTES.md?raw';
import { buildLine } from '../../../core/domain/app-build';
import { ApiError, call, toApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { neverChanges } from '../../api/refresh';
import { Button, ErrorBanner, Tabs } from '../../components/ui';
import { plural } from '../../components/text';
import { OtherActions } from '../../components/OtherActions';
import { Markdown } from './markdown';
import { FieldsHelp } from '../projects/fields-help';
import { FunctionsHelp, panelFor } from './functions-help';
import { HowToHelp, howToFor } from './how-to-help';
import { GuideHelp, GuideStart } from './guide-help';
import { FreeSoftwareHelp } from './free-software-help';
import { ShortcutsHelp } from './shortcuts-help';
import { useAskedOnce } from '../../components/asked-once';
import { onHelpRequest, peekHelpRequest, takeHelpRequest } from '../../shell/menu/help-request';

type Panel = 'start' | 'comment' | 'fonctions' | 'champs' | 'raccourcis' | 'guide' | 'nouveautes' | 'logiciels';

/**
 * `from` : clé de l'entrée du menu d'où l'on vient. Une fiche « Comment faire… » demandée (recherche) ou liée à cette rubrique
 * ouvre cet onglet sur elle ; sinon une rubrique qui correspond à une fonction principale ouvre « Toutes les fonctions ».
 */
export function HelpPage({ initialPanel, from }: { initialPanel?: Panel; from?: string | null }) {
  // Fiche demandée par la recherche (lue une fois, au premier rendu) : ouverte et sous le curseur. Fiche liée à la rubrique d'où
  // l'on vient : seulement ouverte, le curseur reste où il est. `request` compte les demandes : la même fiche redemandée se rouvre.
  const request = useAskedOnce(peekHelpRequest, takeHelpRequest);
  const asked = request && 'topic' in request ? request.topic : null;
  const [shown, setShown] = useState<{ topic: string | null; request: number }>({ topic: asked ?? howToFor(from)?.id ?? null, request: asked ? 1 : 0 });
  /** Recherche dans le guide demandée par « Rechercher ou demander » (D-813), ou chapitre demandé par une rubrique (D-1248). */
  const [guide, setGuide] = useState<{ query: string; chapter?: string; request: number }>(
    request && 'guide' in request ? { query: request.guide, request: 1 } : request && 'chapter' in request ? { query: '', chapter: request.chapter, request: 1 } : { query: '', request: 0 },
  );
  const [panel, setPanel] = useState<Panel>(initialPanel ?? (request && 'news' in request ? 'nouveautes' : request && 'functions' in request ? 'fonctions' : guide.request > 0 ? 'guide' : shown.topic ? 'comment' : panelFor(from)));
  // Aide déjà affichée : une fiche demandée par la recherche s'ouvre ici.
  useEffect(
    () =>
      onHelpRequest((r) => {
        if ('news' in r) return setPanel('nouveautes');
        if ('functions' in r) return setPanel('fonctions');
        if ('guide' in r || 'chapter' in r) {
          setGuide((g) => ({ ...('guide' in r ? { query: r.guide } : { query: '', chapter: r.chapter }), request: g.request + 1 }));
          setPanel('guide');
          return;
        }
        setShown((s) => ({ topic: r.topic, request: s.request + 1 }));
        setPanel('comment');
      }),
    [],
  );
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
          <p className="muted">Repères pour commencer, les tâches de base pas à pas, aide sur les fonctions et sur les champs, et le guide d’utilisation complet.</p>
        </div>
      </header>
      {panel !== 'guide' && (
        <GuideStart
          onSearch={(query) => {
            setGuide((g) => ({ query, request: g.request + 1 }));
            setPanel('guide');
          }}
        />
      )}
      <Tabs<Panel>
        label="Rubriques de l’aide"
        active={panel}
        onChange={setPanel}
        panelClassName="tab-panel"
        tabs={[
          { key: 'start', label: 'Pour commencer' },
          { key: 'comment', label: 'Comment faire…' },
          { key: 'fonctions', label: 'Toutes les fonctions' },
          { key: 'champs', label: 'Comprendre les champs' },
          { key: 'raccourcis', label: 'Raccourcis' },
          { key: 'guide', label: 'Guide complet' },
          { key: 'nouveautes', label: 'Nouveautés' },
          { key: 'logiciels', label: 'Licences' },
        ]}
      >
        {panel === 'start' && (
          <section className="help-start">
            <ul>
              <li>« Mon travail » réunit ce qui demande votre attention dans vos projets : retards, réunions de la semaine, décisions, propositions.</li>
              <li>« Projets » liste vos projets ; « Nouveau projet » en crée un à partir d’une méthode.</li>
              <li>
                L’application a cinq parties, dans la barre de gauche ou, dans une petite fenêtre, en haut. « Ma journée » montre votre travail du jour, « Portefeuille » tous les projets et « Projet » le
                projet ouvert. « Studio » réunit les méthodes et les modèles de documents. « Paramètres » règle les services d’IA, les connexions, la sauvegarde et
                l’apparence.
              </li>
              <li>
                Le menu de gauche montre les rubriques de la partie ouverte. Pour un projet ouvert, il montre huit volets : Tableau de bord, Tâches, Planning,
                Risques et décisions, Réunions et communication, Budget et achats, Documents, Fiche projet. Seul le volet ouvert montre ses rubriques.
              </li>
              <li>L’onglet « Comment faire… » répond pas à pas aux questions courantes : créer un projet, ajouter une tâche, faire le compte rendu, sauvegarder…</li>
              <li>Ctrl + K, ou « Rechercher ou demander » en haut du menu : écrivez ce que vous voulez faire (« ajouter une tâche », « budget »), l’application vous y mène.</li>
            </ul>
          </section>
        )}
        {panel === 'comment' && <HowToHelp topic={shown.topic} request={shown.request} />}
        {panel === 'fonctions' && <FunctionsHelp from={from} />}
        {panel === 'champs' && (
          <section className="help-champs" data-testid="help-champs">
            <FieldsHelp />
          </section>
        )}
        {panel === 'raccourcis' && <ShortcutsHelp />}
        {panel === 'guide' && <GuideHelp key={guide.request} search={guide.query} open={guide.chapter} />}
        {panel === 'nouveautes' && <ReleaseNotes />}
        {panel === 'logiciels' && <FreeSoftwareHelp />}
      </Tabs>
      {/* Audit de simplicité (S4) : geste rare, en bas de l'Aide sous « Autres gestes », plus en tête de page. */}
      <OtherActions what="Exporter le journal technique">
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

/** « ## 0.10.13 — en préparation » : vrai dans le dépôt seulement. Qui lit cette page a la version installée (GA-33, D-1519). */
const releaseNotes = nouveautes.replace(/^(## \S+) — en préparation$/gm, '$1');

/** OPS-N01 (audit du 2026-12-16, chantier B8) : version installée, construction d'où elle vient, puis `docs/guide/NOUVEAUTES.md`. */
function ReleaseNotes() {
  const info = useQuery(() => call('app.info'), [], neverChanges);
  return (
    <section className="help-nouveautes" data-testid="help-nouveautes">
      {info.data && (
        <p data-testid="help-version">
          Version installée : <strong>{info.data.version}</strong>. {buildLine(info.data.build)}
        </p>
      )}
      <Markdown source={releaseNotes} />
    </section>
  );
}
