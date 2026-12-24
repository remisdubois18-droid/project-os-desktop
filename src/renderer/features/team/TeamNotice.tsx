/** En tête de tout écran : ce qu'un collègue a ouvert, changé ou arrêté pour la personne (D-618). Un avis à la fois, jusqu'à « C'est vu ». */
import { useContext } from 'react';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button, ErrorBanner } from '../../components/ui';
import { NavigationContext } from '../../shell/navigation';
import { isLoss, isMembership, noticeText, othersText, projectToOpen } from './notice-texts';
import { TEAM_SECTION_KEY } from './team-texts';
import { BANNER_EVERY_MS, useReread, useTeamRunner } from './use-team';

export function TeamNotice() {
  const nav = useContext(NavigationContext);
  const q = useQuery(() => call('team.notices'), [nav ? JSON.stringify(nav.route) : ''], (notices) => notices.some((n) => n.entityKind === 'project'));
  useReread(q.reload, BANNER_EVERY_MS);
  const runner = useTeamRunner();
  const [first, ...others] = q.data ?? [];
  if (!first) return null;
  const { what, then } = noticeText(first);
  const project = projectToOpen(first);
  const onTeamPage = nav?.route.kind === 'section' && nav.route.key === TEAM_SECTION_KEY;
  return (
    <>
      <ErrorBanner error={runner.error} />
      <div className={`banner ${isLoss(first) ? 'banner-warning' : 'banner-info'} team-banner team-notice`} role="status" data-testid="team-notice">
        <span>
          <strong>{what}</strong> {then}
        </span>
        <div className="team-notice-actions">
          {others.length > 0 && <span className="small">{othersText(others.length)}</span>}
          {nav && project !== null && (
            <Button size="sm" onClick={() => nav.navigate({ kind: 'project', projectId: project })}>
              Ouvrir le projet
            </Button>
          )}
          {nav && isMembership(first) && !onTeamPage && (
            <Button size="sm" onClick={() => nav.navigate({ kind: 'section', key: TEAM_SECTION_KEY })}>
              Ouvrir « Équipe »
            </Button>
          )}
          <Button size="sm" disabled={runner.busy} onClick={() => void runner.run(() => call('team.readNotice', { mark: first.mark }))}>
            C’est vu
          </Button>
        </div>
      </div>
    </>
  );
}
