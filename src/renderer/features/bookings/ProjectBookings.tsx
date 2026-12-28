/** Réservations d'un projet : son onglet et l'encart de son tableau de bord (D-808). */
import { useContext, useState } from 'react';
import { spanText, thingText } from '../../../core/bookings/words';
import type { Booking } from '../../../core/contracts/api/bookings';
import { projectReadOnlyReason, projectWritable } from '../../../core/domain/project-writable';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { useFoldAlerts } from '../../components/fold-alerts';
import { PageActions } from '../../components/page-actions';
import { Badge, Button, DashboardCard, EmptyState, ErrorBanner, Spinner } from '../../components/ui';
import { NavigationContext } from '../../shell/navigation';
import type { ProjectContext } from '../types';
import { BookingDialog } from './BookingDialog';
import { bookingName, nowMoment } from './data';

/** Premier moment qui s'écrive : toutes les réservations du projet, passées comprises. */
const EVER = '0001-01-01T00:00';
const useProjectBookings = (projectId: string, past: boolean) => useQuery(() => call('bookings.list', { from: past ? EVER : nowMoment(), projectId }), [projectId, past]);

export function ProjectBookingsTab({ ctx }: { ctx: ProjectContext }) {
  const nav = useContext(NavigationContext);
  const [past, setPast] = useState(false);
  const [form, setForm] = useState<{ booking: Booking | null } | null>(null);
  const q = useProjectBookings(ctx.project.id, past);
  const writable = projectWritable(ctx.project);
  const why = projectReadOnlyReason(ctx.project);
  return (
    <div className="view bookings-project">
      <PageActions>
        {nav && <Button onClick={() => nav.navigate({ kind: 'section', key: 'bookings' })}>Voir tous les projets</Button>}
        {writable && (
          <Button variant="primary" onClick={() => setForm({ booking: null })}>
            Réserver…
          </Button>
        )}
      </PageActions>
      {why && <p className="muted">{why}</p>}
      <label className="check">
        <input type="checkbox" checked={past} onChange={(e) => setPast(e.target.checked)} /> Montrer les réservations passées
      </label>
      <ErrorBanner error={q.error} />
      {!q.data ? (
        !q.error && <Spinner />
      ) : q.data.length === 0 ? (
        <EmptyState title={past ? 'Aucune réservation' : 'Aucune réservation à venir'}>Une salle ou un matériel réservé pour ce projet apparaît ici, et dans « Matériel et salles » du Portefeuille.</EmptyState>
      ) : (
        <div className="table-wrap">
          <table className="table" aria-label="Réservations du projet">
            <thead>
              <tr>
                <th scope="col">Salle ou matériel</th>
                <th scope="col">Quand</th>
                <th scope="col">Pour</th>
                <th scope="col">Réservé par</th>
              </tr>
            </thead>
            <tbody>
              {q.data.map((b) => (
                <tr key={b.id}>
                  <td>
                    <button type="button" className="link-button" aria-label={bookingName(b)} onClick={() => setForm({ booking: b })}>
                      {thingText(b.thingName, b.quantity)}
                    </button>{' '}
                    {b.clash && <Badge tone="danger">Conflit</Badge>}
                  </td>
                  <td>{spanText(b)}</td>
                  <td>
                    {b.item && (
                      <button type="button" className="link-button" onClick={() => ctx.openItem(b.item!.id)}>
                        <span className="ref">{b.item.ref}</span> {b.item.title}
                      </button>
                    )}
                    {b.item && b.label ? ', ' : ''}
                    {b.label}
                  </td>
                  <td>{b.createdBy}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {form && <BookingDialog booking={form.booking} start={{ projectId: ctx.project.id }} onClose={() => setForm(null)} onOpen={(_, itemId) => ctx.openItem(itemId)} />}
    </div>
  );
}

const MAX = 5;

export function BookingsCard({ ctx }: { ctx: ProjectContext }) {
  const q = useProjectBookings(ctx.project.id, false);
  const clashes = (q.data ?? []).filter((b) => b.clash).length;
  useFoldAlerts('bookings', clashes, true);
  return (
    <DashboardCard title="Matériel et salles" count={q.data?.length} tone={clashes > 0 ? 'warning' : undefined} testId="bookings">
      {!q.data ? (
        q.error ? <ErrorBanner error={q.error} /> : <Spinner />
      ) : q.data.length === 0 ? (
        <p className="muted small">Aucune réservation à venir.</p>
      ) : (
        <ul className="cockpit-list">
          {/* Un conflit se voit même s'il est loin. */}
          {[...q.data].sort((a, b) => Number(b.clash) - Number(a.clash)).slice(0, MAX).map((b) => (
            <li key={b.id} className="cockpit-entry">
              <span>{thingText(b.thingName, b.quantity)}</span>
              <span className="small">
                {b.clash && <Badge tone="danger">Conflit</Badge>} <span className="muted">{spanText(b)}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
      <Button size="sm" onClick={() => ctx.showTab('bookings')}>
        Voir les réservations
      </Button>
    </DashboardCard>
  );
}
