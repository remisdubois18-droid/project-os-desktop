/**
 * Entrée « Aide » (chantier U, lot U3 ; R-50 Q4) : repères pour commencer et « État de vérification » des fonctions.
 * L'état est lu dans l'annexe du guide tenue par S (`docs/guide/etats.md`), importée telle quelle à la construction
 * (REP-20261005-1230-U, U-9 (b) ; exception des frontières `979e760`, REP-20261005-1630-U, U-14) : U n'en récrit
 * aucun texte. Toujours dans le menu, jamais masquée (R-51).
 */
import { useState } from 'react';
import etats from '../../../../docs/guide/etats.md?raw';
import { Tabs } from '../../components/ui';
import { Markdown } from './markdown';

type Panel = 'start' | 'etats';

export function HelpPage({ initialPanel = 'start' }: { initialPanel?: Panel }) {
  const [panel, setPanel] = useState<Panel>(initialPanel);
  return (
    <div className="page help">
      <header className="page-header">
        <div>
          <h1>Aide</h1>
          <p className="muted">Repères pour commencer, et état de vérification des fonctions, repris du guide d’utilisation.</p>
        </div>
      </header>
      <Tabs<Panel>
        label="Rubriques de l’aide"
        active={panel}
        onChange={setPanel}
        tabs={[
          { key: 'start', label: 'Pour commencer' },
          { key: 'etats', label: 'État de vérification' },
        ]}
      />
      <div className="tab-panel" role="tabpanel">
        {panel === 'start' && (
          <section className="help-start">
            <ul>
              <li>« Mon travail » réunit ce qui demande votre attention dans vos projets : retards, réunions de la semaine, décisions, propositions.</li>
              <li>« Projets » liste vos projets ; « Nouveau projet » en crée un à partir d’une méthode.</li>
              <li>Le menu se range comme vous le souhaitez : « Personnaliser le menu », en bas à gauche. Deux modèles sont proposés, « Essentiel » et « Complet ».</li>
              <li>« Toutes les rubriques » montre chaque rubrique, même absente de votre menu, avec la raison.</li>
              <li>Votre disposition (menu, « Mon travail », tableaux de bord) et les modèles d’équipe ne sont pas encore synchronisés entre les postes.</li>
            </ul>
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
      </div>
    </div>
  );
}
