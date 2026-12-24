/** En tête de tout écran : une demande d'entrée à répondre, deux ordinateurs à départager, une saisie de la personne à vérifier (D-537), ou une panne d'échange qui demande un geste. Rien le reste du temps. */
import { useContext, useEffect, useState } from 'react';
import { Button } from '../../components/ui';
import { NavigationContext } from '../../shell/navigation';
import { bannerText, REVIEW_ANCHOR } from './review/review-texts';
import { useReview } from './review/use-review';
import { ofPerson, problemTitle, problemToAnnounce, TEAM_SECTION_KEY } from './team-texts';
import { BANNER_EVERY_MS, PAGE_EVERY_MS, useExchange, useTeam } from './use-team';

export function TeamBanner() {
  const nav = useContext(NavigationContext);
  const q = useTeam(BANNER_EVERY_MS, nav ? JSON.stringify(nav.route) : '');
  const team = q.data?.kind === 'active' ? q.data : null;
  const [everyMs, setEveryMs] = useState(BANNER_EVERY_MS);
  const exchange = useExchange(team, everyMs);
  // Un problème affiché disparaît dès qu'il est réglé.
  const failing = (exchange.data?.problem ?? null) !== null;
  useEffect(() => setEveryMs(failing ? PAGE_EVERY_MS : BANNER_EVERY_MS), [failing]);
  const review = useReview(BANNER_EVERY_MS);
  // La page Équipe dit déjà tout cela.
  if (!team || (nav?.route.kind === 'section' && nav.route.key === TEAM_SECTION_KEY)) return null;
  const problem = exchange.data && problemToAnnounce(exchange.data) ? exchange.data.problem : null;
  const [first] = team.requests;
  const [conflict] = team.conflicts;
  const toCheck = bannerText(review.data?.mine ?? 0);
  if (!first && !problem && !conflict && toCheck === null) return null;
  return (
    <div className={`banner ${problem || conflict ? 'banner-warning' : 'banner-info'} team-banner`} role="status" data-testid="team-banner">
      <span>
        {conflict && <strong>Deux ordinateurs {ofPerson(conflict.memberName)} sont à départager. </strong>}
        {first && <strong>{team.requests.length === 1 ? first.forMemberId === null ? `${first.name} demande à entrer dans l’équipe. ` : `${first.name} ajoute un ordinateur à l’équipe. ` : `${team.requests.length} demandes d’entrée dans l’équipe attendent. `}</strong>}
        {toCheck && <strong>{toCheck}</strong>}
        {problem && (
          <>
            <strong>{problemTitle(problem.kind, exchange.data?.place ?? null)}.</strong> {problem.message}
          </>
        )}
      </span>
      {nav && (
        <Button size="sm" onClick={() => nav.navigate({ kind: 'section', key: TEAM_SECTION_KEY, ...(toCheck !== null && !first && !conflict ? { anchor: REVIEW_ANCHOR } : {}) })}>
          Ouvrir « Équipe »
        </Button>
      )}
    </div>
  );
}
