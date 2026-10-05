/**
 * Entrée « Aide » (chantier U, lot U3 ; R-50 Q4) : repères pour commencer et « État de vérification » des fonctions.
 * L'état doit être lu dans l'annexe du guide tenue par S (`docs/guide/etats.md`), importée à la construction
 * (REP-20261005-1230-U, U-9 (b)). Le contrôle des frontières (`scripts/check-boundaries.mjs`, coordination) refuse
 * aujourd'hui un import hors de `src/` : demande U-14 ; en attendant, la page le dit (limite, jamais un faux état).
 * Toujours dans le menu, jamais masquée (R-51).
 */
import { useState } from 'react';
import { Tabs } from '../../components/ui';

type Panel = 'start' | 'etats';

export function HelpPage() {
  const [panel, setPanel] = useState<Panel>('start');
  return (
    <div className="page help">
      <header className="page-header">
        <div>
          <h1>Aide</h1>
          <p className="muted">Repères pour commencer, et état de vérification de chaque fonction.</p>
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
            </ul>
          </section>
        )}
        {panel === 'etats' && (
          <section className="help-etats" data-testid="help-etats">
            <p>
              L’état de vérification de chaque fonction est tenu dans l’annexe du guide d’utilisation (« États des cas d’usage »). Son
              affichage dans l’application est en préparation : il n’est pas encore disponible dans cette version.
            </p>
            <p className="muted small">Là où une fonction s’active, un badge court indique toujours si elle est conçue, testée sur serveur simulé ou non vérifiée sous Windows.</p>
          </section>
        )}
      </div>
    </div>
  );
}
