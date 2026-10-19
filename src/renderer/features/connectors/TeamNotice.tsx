/**
 * Bandeau d'équipe des connecteurs (tranche CF-E0 de la fiche `connecteurs-familles` v11) : affiché dans la
 * synchronisation d'une connexion (`SyncPanel`), près de l'application par politique (`ConnectionAccess`) et en tête de
 * la messagerie (`MailPanel`). Condition et textes : `team-notice.ts`.
 *
 * Lectures : `sync.node`, toujours permise ; `sync.status`, seulement si le droit est acquis (`callIfAllowed`, sans refus
 * inscrit au Journal), et seulement hors espace individuel. Pas `access.status.team` : il ne dit rien du point. Si
 * `sync.node` ne peut pas être lu, rien n'est affiché (on ne sait rien de l'espace).
 */
import type { SyncNode, SyncStatus } from '../../../core/contracts/api/sync';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { callIfAllowed } from '../../components/permissions';
import { teamNotice, teamNoticeParagraphs, type TeamNoticeGenre, type TeamNoticeKind } from './team-notice';

/** Emplacement du bandeau, repris dans `data-team-notice-place` (essais de bout en bout). */
export type TeamNoticePlace = 'sync' | 'policy' | 'mail';

/** Rendu du bandeau, sans lecture (essais par rendu statique). */
export function TeamNoticeView({ kind, genre, place }: { kind: TeamNoticeKind; genre: TeamNoticeGenre; place: TeamNoticePlace }) {
  return (
    <div className="banner banner-warning connectors-team-notice" role="note" aria-label="Écritures des connecteurs en équipe" data-team-notice={kind} data-team-notice-place={place}>
      {teamNoticeParagraphs(kind, genre).map((t) => (
        <p key={t}>{t}</p>
      ))}
    </div>
  );
}

async function loadNotice(): Promise<TeamNoticeKind | null> {
  const node: SyncNode = await call('sync.node');
  if (node.state === 'individual') return null;
  const status: SyncStatus | null = await callIfAllowed('sync.status', undefined);
  return teamNotice(node, status);
}

export function TeamNotice({ genre, place }: { genre: TeamNoticeGenre; place: TeamNoticePlace }) {
  // Relu au changement de compte, d'espace ou d'état de synchronisation (inscription, point configuré ou oublié).
  const notice = useQuery(loadNotice, [], (n) => n.some((x) => x.entityKind.startsWith('access_') || x.entityKind.startsWith('sync') || x.entityKind === 'workspace'));
  if (!notice.data) return null;
  return <TeamNoticeView kind={notice.data} genre={genre} place={place} />;
}
