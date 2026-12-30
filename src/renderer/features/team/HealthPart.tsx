/** État du dossier partagé (D-1042) : pour un administrateur, ce qui est à regarder, la taille et qui occupe la place. */
import { useState } from 'react';
import type { TeamActiveView } from '../../../core/contracts/api/team';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { OtherActions } from '../../components/OtherActions';
import { Button, ErrorBanner } from '../../components/ui';
import { deviceAdvice, deviceFacts, deviceName, DIFFERS_HERE, healthSummary, measureText, needsLook, updateAdvice } from './health-texts';
import { useReread, useTeamRunner } from './use-team';

const HEALTH_EVERY_MS = 60_000;

export function HealthPart({ team }: { team: Pick<TeamActiveView, 'id'> }) {
  const q = useQuery(() => call('team.health', { measure: false }), [team.id]);
  useReread(q.reload, HEALTH_EVERY_MS);
  const runner = useTeamRunner();
  const [measuring, setMeasuring] = useState(false);
  const h = q.data;
  if (h?.place === null) return null;
  const summary = h && healthSummary(h);
  const measure = async () => {
    setMeasuring(true);
    await runner.run(() => call('team.health', { measure: true }));
    setMeasuring(false);
  };
  return (
    <OtherActions label={h?.place === 'server' ? 'État des échanges de l’équipe' : 'État du dossier partagé'} openWhen={summary?.ok === false} testId="team-health">
      <ErrorBanner error={q.error ?? runner.error} />
      {h && summary && (
        <>
          <p className={summary.ok ? undefined : 'banner banner-warning'}>{summary.text}</p>
          <p className="muted small">{measureText(h)}</p>
          <ul className="team-list" aria-label="Ordinateurs de l’équipe">
            {h.devices.map((d) => {
              const advice = [d.differs ? DIFFERS_HERE : null, deviceAdvice(d, h.place), updateAdvice(d, h.version)].filter((text) => text !== null);
              return (
                <li key={d.id} className="team-row">
                  <div className="team-row-main">
                    <span className="team-row-title">{deviceName(d)}</span>
                    <span className="muted small">{deviceFacts(d)}</span>
                    {advice.map((text) => (
                      <span key={text} className="small">
                        {text}
                      </span>
                    ))}
                  </div>
                  {needsLook(d) ? <span className="badge badge-warning">À regarder</span> : d.update !== null && <span className="badge">À mettre à jour</span>}
                </li>
              );
            })}
          </ul>
          {h.place === 'folder' && (
            <Button disabled={runner.busy} onClick={() => void measure()}>
              {measuring ? 'Vérification en cours…' : 'Vérifier maintenant'}
            </Button>
          )}
        </>
      )}
    </OtherActions>
  );
}
