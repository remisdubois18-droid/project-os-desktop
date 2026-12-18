/**
 * Entrée « Aide » (chantier U, lot U3 ; R-50 Q4) : repères pour commencer, « Les fonctions principales » (A1), « Comprendre
 * les champs » pendant la saisie risque/budget (UI-05) et « État de vérification » des fonctions.
 * L'état est lu dans l'annexe du guide tenue par S (`docs/guide/etats.md`), importée telle quelle à la construction
 * (REP-20261005-1230-U, U-9 (b) ; exception des frontières `979e760`, REP-20261005-1630-U, U-14) : U n'en récrit
 * aucun texte. Toujours dans le menu, jamais masquée (R-51).
 * « Comprendre les champs » (`FieldsHelp`, `features/projects/`) est hors ligne : la page ne fait aucun appel réseau.
 */
import { useState } from 'react';
import etats from '../../../../docs/guide/etats.md?raw';
import nouveautes from '../../../../docs/guide/NOUVEAUTES.md?raw';
import { buildLine } from '../../../core/domain/app-build';
import { ApiError, call, callFor, toApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { decisionFor } from '../../components/permissions';
import { Button, ErrorBanner, Tabs } from '../../components/ui';
import { plural } from '../../components/text';
import { OtherActions } from '../../components/OtherActions';
import { Markdown } from './markdown';
import { FieldsHelp } from '../projects/fields-help';
import { FunctionsHelp, panelFor } from './functions-help';

type Panel = 'start' | 'fonctions' | 'champs' | 'etats' | 'nouveautes';

/** `from` : clé de l'entrée du menu d'où l'on vient ; une rubrique qui correspond à une fonction principale ouvre cet onglet. */
export function HelpPage({ initialPanel, from }: { initialPanel?: Panel; from?: string | null }) {
  const [panel, setPanel] = useState<Panel>(initialPanel ?? panelFor(from));
  const [exportError, setExportError] = useState<ApiError | null>(null);
  const [exportDone, setExportDone] = useState<string | null>(null);
  // SM-05 : journal technique du poste (codes, méthodes, nombres ; aucune donnée de l'espace), écrit là où la personne le choisit.
  const exportTechLog = async () => {
    setExportError(null);
    setExportDone(null);
    try {
      // Droit lu, puis appel sous le compte pour lequel il a été décidé (D-121).
      const decision = await decisionFor('techlog.export');
      if (decision.permission !== 'yes') {
        setExportError(new ApiError('FORBIDDEN', 'Ce compte n’a pas le droit d’exporter le journal technique.'));
        return;
      }
      const target = await call('shell.chooseSaveTarget', {
        title: 'Exporter le journal technique',
        defaultPath: 'journal-technique.jsonl',
        filters: [{ name: 'Journal technique (lignes JSON)', extensions: ['jsonl'] }],
      });
      if (!target) return;
      const r = await callFor(decision.account, 'techlog.export', { path: target.path, overwrite: target.replaceConfirmed });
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
          <p className="muted">Repères pour commencer, aide sur les fonctions principales et sur les champs, et état de vérification des fonctions, repris du guide d’utilisation.</p>
        </div>
      </header>
      <Tabs<Panel>
        label="Rubriques de l’aide"
        active={panel}
        onChange={setPanel}
        panelClassName="tab-panel"
        tabs={[
          { key: 'start', label: 'Pour commencer' },
          { key: 'fonctions', label: 'Les fonctions principales' },
          { key: 'champs', label: 'Comprendre les champs' },
          { key: 'etats', label: 'État de vérification' },
          { key: 'nouveautes', label: 'Nouveautés' },
        ]}
      >
        {panel === 'start' && (
          <section className="help-start">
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
            </ul>
          </section>
        )}
        {panel === 'fonctions' && <FunctionsHelp />}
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
