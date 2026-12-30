/**
 * Rubrique d'espace « Registre des décisions » (D-317) : les décisions de tous les projets vivants (copies partielles et projets
 * supprimés exclus) et celles qui ne touchent aucun projet en particulier (portefeuille). Une ligne s'ouvre dans son projet.
 */
import { useState } from 'react';
import type { DecisionEntry } from '../../../core/decisions';
import { PageExportSlot } from '../../components/page-actions';
import { WordHelp } from '../../components/word-help';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { ErrorBanner, Spinner } from '../../components/ui';
import { sectionAnchorOf, useNavigation } from '../../shell/navigation';
import { DecisionRegisterTable } from './DecisionRegister';

export function DecisionsPage() {
  const nav = useNavigation();
  const [exportSlot, setExportSlot] = useState<HTMLElement | null>(null);
  const reg = useQuery(() => call('decisions.register', {}), []);
  /** Décision dont la fiche vient d'être fermée : sa ligne revient à l'écran avec le clavier. */
  const [back, setBack] = useState(() => sectionAnchorOf(nav.route, 'decisions'));
  const open = (e: DecisionEntry) => {
    const t = e.target;
    const projectId = e.projectIds[0];
    if (!t) return;
    // D-332 : l'écran d'arrivée se place sur la ligne de la décision (repère `anchor`), ou ouvre sa fiche.
    if (t.kind === 'section') nav.navigate({ kind: 'section', key: t.section, anchor: t.anchor ?? undefined });
    else if (projectId && t.kind === 'item') nav.navigate({ kind: 'project', projectId, itemId: t.itemId, returnTo: 'decisions' });
    else if (projectId && t.kind === 'tab') nav.navigate({ kind: 'project', projectId, tab: t.tab, anchor: t.anchor ?? undefined });
  };
  return (
    <div className="page decisions-page">
      <header className="page-header">
        <div>
          <div className="title-with-help">
            <h1 tabIndex={-1}>Registre des décisions</h1>
            <WordHelp word="registre" />
          </div>
          <p className="muted">Toutes les décisions de vos projets en un seul endroit : décisions, jalons prononcés et visas de documents.</p>
        </div>
        <div className="page-header-actions" ref={setExportSlot} />
      </header>
      <ErrorBanner error={reg.error} title="Registre des décisions non lu." />
      {!reg.data && !reg.error && <Spinner />}
      <PageExportSlot value={exportSlot}>
      {reg.data && <DecisionRegisterTable register={reg.data} workspace onOpen={open} onOpenItem={(itemId, e) => nav.navigate({ kind: 'project', projectId: e.projectIds[0]!, itemId, returnTo: 'decisions' })} back={back} onBack={() => setBack(null)} onOpenProject={(projectId) => nav.navigate({ kind: 'project', projectId, tab: 'tab:decisions' })} />}
      </PageExportSlot>
    </div>
  );
}
