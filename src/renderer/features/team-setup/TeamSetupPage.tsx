/** Section « Mise en place de l'équipe » (UC-42, lot C7 (a) à (c) ; chantier P) : deux assistants, interface seulement. */
import { useState } from 'react';
import { Tabs } from '../../components/ui';
import { JoinWizard } from './JoinWizard';
import { PromoteWizard } from './PromoteWizard';

type Tab = 'promote' | 'join';

export function TeamSetupPage() {
  const [tab, setTab] = useState<Tab>('promote');
  return (
    <div className="page team-setup">
      <header className="page-header">
        <div>
          <h1>Mise en place de l’équipe</h1>
          <p className="muted">
            Assistants pour travailler à plusieurs sur le même espace : faire de cet espace un espace d’équipe relié à un point de synchronisation, ou rejoindre
            une équipe depuis un autre poste. Aucun hébergement n’est imposé.
          </p>
        </div>
      </header>
      <Tabs
        label="Assistants"
        tabs={[
          { key: 'promote', label: 'Faire de cet espace un espace d’équipe' },
          { key: 'join', label: 'Rejoindre une équipe' },
        ]}
        active={tab}
        onChange={setTab}
      />
      {tab === 'promote' ? <PromoteWizard /> : <JoinWizard where="workspace" />}
    </div>
  );
}
