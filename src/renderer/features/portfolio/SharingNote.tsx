/** Avec qui les demandes, les arbitrages (D-543), les objectifs et les périodes interdites (D-1170) sont partagés : une ligne sous le titre, et rien quand il n'y a rien à dire. */
import type { PortfolioSharing } from '../../../core/contracts/api/portfolio-demand';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';

const NOTES: Record<PortfolioSharing, string | null> = {
  none: null,
  admins: 'Partagé avec les administrateurs de l’équipe.',
  stopped: 'Vous n’êtes plus administrateur de l’équipe : cette liste ne reçoit plus les changements des autres.',
};

export const usePortfolioSharing = (): PortfolioSharing => useQuery(() => call('portfolio.sharing'), []).data ?? 'none';

export function SharingNote() {
  const sharing = usePortfolioSharing();
  const note = NOTES[sharing];
  return note === null ? null : (
    <p className="muted small" data-partage={sharing}>
      {note}
    </p>
  );
}
