/**
 * Bandeau de la fiche d'un projet (F3) : « Chez Marie jusqu'au … » ou « Prêté par Paul jusqu'au … ». Posé par `modulePanels` (emplacement
 * « project »). **Aucune phrase ne promet un verrou** : le prêt est souple. F3D : après « Rendre le projet », le bandeau dit à qui et quand
 * la copie a été rendue (elle se lit, elle ne se modifie plus). Sans relais ouvert ni copie rendue — une personne seule qui ne partage
 * rien — rien n'est affiché.
 *
 * CAL-i (D-177) : chez l'emprunteur, une phrase dit que le projet compte avec les jours de travail portés par le prêt, et une liste repliable en lecture
 * seule montre ces dates (« Dates portées par ce prêt ») ; elle n'est lue que quand la ligne de relais dit `workdays: 'carried'`.
 */
import { loadCalendarsByProject } from '../../api/workcal';
import { useQuery } from '../../api/hooks';
import { decisionFor } from '../../components/permissions';
import { lentCopySummary } from '../../../core/domain/workcal-lent';
import { Button } from '../../components/ui';
import { useNavigation } from '../../shell/navigation';
import { DatesDetails } from './DatesDetails';
import { CARRIED_DATES_TITLE, CARRIED_DATES_UNREAD, datesView, relayBannerHint, relayBannerText, relayWorkdaysLine } from './relay-messages';
import { useRelays } from './use-relays';

/** Dates portées (lecture seule), lues par le crochet unique sous le compte décidé ; un échec est dit, jamais levé. */
function CarriedDates({ projectId }: { projectId: string }) {
  const q = useQuery(
    async (): Promise<ReturnType<typeof datesView> | null> => {
      try {
        const d = await decisionFor('workcal.get');
        if (d.permission !== 'yes') return null;
        const loaded = await loadCalendarsByProject(d.account);
        const entry = loaded.state.carried?.find((c) => c.projectId === projectId);
        return entry?.calendar ? datesView(lentCopySummary(entry.calendar), CARRIED_DATES_TITLE) : null;
      } catch {
        return null;
      }
    },
    [projectId],
    (n) => n.some((x) => x.action.startsWith('workcal.') || x.entityKind.startsWith('project_relay')),
  );
  if (q.loading) return null;
  return q.data ? <DatesDetails dates={q.data} /> : <p className="muted">{CARRIED_DATES_UNREAD}</p>;
}

export function RelayBanner({ projectId }: { projectId: string }) {
  const relays = useRelays();
  const nav = useNavigation();
  const text = relayBannerText(relays.data ?? [], projectId);
  if (text === null) return null;
  const hint = relayBannerHint(relays.data ?? [], projectId);
  const workdays = relayWorkdaysLine(relays.data ?? [], projectId);
  const carried = (relays.data ?? []).find((r) => r.projectId === projectId)?.workdays === 'carried';
  return (
    <div className="banner banner-warning sharing-banner" role="note" aria-label="Partage de ce projet">
      <span>{text}</span>{' '}
      {hint && <span data-relay-confirm-hint>{hint}</span>}{' '}
      {workdays && <span data-relay-workdays>{workdays}</span>}{' '}
      <Button size="sm" onClick={() => nav.navigate({ kind: 'section', key: 'sharing' })}>
        Voir les prêts en cours
      </Button>
      {carried && <CarriedDates projectId={projectId} />}
    </div>
  );
}
