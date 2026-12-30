/** Rapport décrit en une phrase (D-1016) : l'IA propose des encarts, la personne garde ceux qu'elle veut. Les valeurs se calculent sur ce poste. */
import { useState } from 'react';
import type { ReportDim, ReportWidget } from '../../../../core/contracts/api/portfolio-reports';
import { REPORT_DIM_LABELS, REPORT_MEASURE_DEFS, REPORT_SOURCE_DEFS } from '../../../../core/contracts/api/portfolio-reports';
import { widgetTitle } from '../../../../core/portfolio/reporting';
import { ProposalDialog } from '../../../components/ai-propose/ProposalDialog';
import { useProposal } from '../../../components/ai-propose/use-proposal';
import { Button, ErrorBanner } from '../../../components/ui';

const VIEWS: Record<ReportWidget['kind'], string> = { number: 'Un nombre', bar: 'Des barres', line: 'Une courbe', table: 'Un tableau' };
const by = (d: ReportDim) => `par ${REPORT_DIM_LABELS[d].toLowerCase()}`;
const STATES: Record<string, string> = { todo: 'à faire', active: 'en cours', done: 'terminés', cancelled: 'annulés' };

/** Ce que compte vraiment l'encart, sans aucune valeur : son titre vient de l'IA et peut dire autre chose. */
const detailOf = (w: ReportWidget): string =>
  [VIEWS[w.kind], `compte : ${w.measures.map((m) => REPORT_MEASURE_DEFS[m].label.toLowerCase()).join(', ')}`, REPORT_SOURCE_DEFS[w.source].label.toLowerCase(), w.group && by(w.group), w.split && `détail ${by(w.split)}`, ...w.filters.map((f) => `seulement ${f.keys.map((k) => STATES[k] ?? k).join(' ou ')}`)].filter(Boolean).join(' · ');

/** `room` : nombre d'encarts que le rapport peut encore recevoir. */
export function ProposeReportDialog({ pickLabel, room, error = null, onClose, onPick }: { pickLabel: string; room: number; /** Refus de la création : la proposition reste ouverte. */ error?: { message: string } | null; onClose: () => void; onPick: (title: string, widgets: ReportWidget[]) => void }) {
  const proposal = useProposal('report');
  const told = proposal.result;
  const [off, setOff] = useState<{ of: typeof told; ids: string[] }>({ of: null, ids: [] });
  // Une autre proposition repart de tous ses encarts.
  const left = off.of === told ? off.ids : [];
  const kept = (told?.widgets ?? []).filter((w) => !left.includes(w.id));
  const isTooMany = kept.length > room;
  return (
    <ProposalDialog
      title="Décrire un rapport et laisser l’IA proposer"
      proposal={proposal}
      label="Que doit montrer le rapport ?"
      example="Par exemple : ce qui est en retard dans chaque projet, qui a le plus de travail ouvert, et le budget prévu face au payé."
      subject={{ kind: 'report' }}
      result={
        told && (
          <>
            {told.title && <p><strong>{told.title}</strong></p>}
            <fieldset className="ai-propose-widgets">
              <legend>Encarts à garder</legend>
              {told.widgets.map((w) => (
                <label key={w.id} className="checkbox">
                  <input type="checkbox" checked={!left.includes(w.id)} onChange={(e) => setOff({ of: told, ids: e.target.checked ? left.filter((x) => x !== w.id) : [...left, w.id] })} />
                  <span>
                    {w.title || widgetTitle(w)} <span className="small muted">{detailOf(w)}</span>
                  </span>
                </label>
              ))}
            </fieldset>
            <ErrorBanner error={error} />
            {isTooMany && <p role="status">Ce rapport ne peut plus recevoir que {room} encarts : décochez-en.</p>}
          </>
        )
      }
      actions={<Button variant="primary" disabled={!told || kept.length === 0 || isTooMany} onClick={() => told && onPick(told.title, kept)}>{pickLabel}</Button>}
      onClose={onClose}
    />
  );
}
