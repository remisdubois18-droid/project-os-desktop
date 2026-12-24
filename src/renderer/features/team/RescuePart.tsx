/** Retour dans l'équipe avec une feuille de secours (D-547) : où il en est, les ordinateurs perdus, et ce que les administrateurs en lisent ensuite. */
import { useId, useState, type FormEvent } from 'react';
import type { TeamActiveView, TeamRescueView } from '../../../core/contracts/api/team';
import { call } from '../../api/client';
import { askConfirm } from '../../components/confirm-dialog';
import { Button, ErrorBanner, Spinner } from '../../components/ui';
import type { Runner } from '../../components/use-runner';
import { ExchangeLine } from './ExchangeLine';
import { awaited, gapLine, giveUpQuestion, lostNote, NO_WAIT_QUESTION, returnNotes, spentText } from './sheet-texts';
import { agoText } from './team-texts';
import { useExchange, useTeamRunner } from './use-team';

function LostComputers({ rescue, runner, giveUp }: { rescue: Extract<TeamRescueView, { step: 'choose' }>; runner: Runner; giveUp: () => void }) {
  const id = useId();
  const { devices } = rescue;
  /** `null` : rien touché encore ; un seul ordinateur est coché d'office. */
  const [chosen, setChosen] = useState<string[] | null>(null);
  const lost = devices.flatMap((d) => ((chosen?.includes(d.id) ?? devices.length === 1) ? [d.id] : []));
  const missing = awaited(rescue, lost);
  const finish = (anyway: boolean) => runner.run(() => call('team.sheetFinish', { lost, anyway }));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (missing.length === 0) void finish(false);
  };
  const withoutWaiting = async () => {
    if (await askConfirm(NO_WAIT_QUESTION)) await finish(true);
  };
  return (
    <form className="team-rescue-choice" onSubmit={submit}>
      {devices.length === 0 ? (
        <>
          <h2>Revenir dans l’équipe « {rescue.teamName} »</h2>
          <p>Aucun autre de vos ordinateurs n’est dans l’équipe.</p>
        </>
      ) : (
        <>
          <h2 id={`${id}-title`}>Quels ordinateurs avez-vous perdus ?</h2>
          <fieldset className="team-rescue-devices" aria-labelledby={`${id}-title`} aria-describedby={`${id}-note`} disabled={runner.busy}>
            {devices.map((d) => (
              <label key={d.id} className="team-check">
                <input type="checkbox" checked={lost.includes(d.id)} onChange={(e) => setChosen(e.target.checked ? [...lost, d.id] : lost.filter((x) => x !== d.id))} />
                <span>
                  {d.label}
                  <span className="hint team-check-hint">{d.lastSeenAt === null ? 'Aucun signe pour le moment' : `Vu ${agoText(d.lastSeenAt)}`}</span>
                </span>
              </label>
            ))}
          </fieldset>
          <p id={`${id}-note`} role="status">
            {lostNote(devices.length, lost.length)}
          </p>
        </>
      )}
      {missing.length > 0 && (
        <div className="banner banner-warning" id={`${id}-gaps`} role="status" data-testid="team-rescue-gaps">
          <ul>
            {missing.map((g) => (
              <li key={g.id}>{gapLine(g, devices)}</li>
            ))}
          </ul>
          <p>
            Attendez un peu : faites ouvrir Project OS sur {missing.length > 1 ? 'ces ordinateurs' : 'cet ordinateur'}. Cette page se met à jour toute seule.
          </p>
          <Button size="sm" disabled={runner.busy} onClick={() => void runner.run(() => call('team.exchangeNow'))}>
            Échanger maintenant
          </Button>
        </div>
      )}
      <div className="team-request-actions">
        <Button variant="primary" type="submit" disabled={missing.length > 0 || runner.busy} aria-describedby={missing.length > 0 ? `${id}-gaps` : undefined}>
          Revenir dans l’équipe
        </Button>
        {missing.length > 0 && (
          <Button disabled={runner.busy} onClick={() => void withoutWaiting()}>
            Continuer sans attendre…
          </Button>
        )}
        <Button variant="ghost" disabled={runner.busy} onClick={giveUp}>
          Renoncer…
        </Button>
      </div>
    </form>
  );
}

/** `onMove` : ouvre le choix d'un autre dossier. */
export function TeamRescue({ rescue, onMove }: { rescue: TeamRescueView; onMove: () => void }) {
  const runner = useTeamRunner();
  const exchange = useExchange({ id: 'rescue' });
  const spent = rescue.step === 'spent' ? spentText(rescue.why) : null;
  const isAway = spent === null && exchange.data?.place?.kind === 'folder' && exchange.data.problem?.kind === 'unreachable';
  const giveUp = async () => {
    // Une feuille qui ne sert plus ne se perd pas : rien à confirmer, sauf si une réponse est encore attendue.
    if ((spent && !spent.waits) || (await askConfirm(giveUpQuestion(spent !== null)))) await runner.run(() => call('team.cancelJoin'));
  };
  return (
    <>
      {/* Sans panne, « Tout est à jour » contredirait un retour qui n'est pas fini. */}
      {spent === null && (exchange.error || exchange.data?.problem) && <ExchangeLine exchange={exchange} />}
      <section className="card team-joining" data-testid="team-rescue" data-step={rescue.step}>
        <ErrorBanner error={runner.error} />
        {rescue.step === 'reading' && (
          <>
            <h2>Retour dans l’équipe « {rescue.teamName} »</h2>
            <Spinner label="Lecture de l’équipe…" />
            <p>Votre feuille de secours est la bonne. La suite s’affichera ici.</p>
          </>
        )}
        {rescue.step === 'choose' && <LostComputers rescue={rescue} runner={runner} giveUp={() => void giveUp()} />}
        {rescue.step === 'finishing' && (
          <div role="status">
            <h2>Cet ordinateur reprend votre place</h2>
            {isAway ? <p>L’équipe ne répond pas à cet endroit. Si elle a changé de dossier, indiquez le nouveau.</p> : <p>Vous n’avez rien à faire. Laissez Project OS ouvert.</p>}
          </div>
        )}
        {isAway && <Button onClick={onMove}>Changer d’endroit…</Button>}
        {spent && (
          <div role="status">
            <h2>{spent.title}</h2>
            {spent.lines.map((line) => (
              <p key={line}>{line}</p>
            ))}
          </div>
        )}
        <p className="muted small">
          Équipe « {rescue.teamName} », au nom de {rescue.memberName}, pour « {rescue.deviceLabel} ».
        </p>
        {(rescue.step === 'reading' || (rescue.step === 'finishing' && !rescue.signed) || spent) && (
          <Button disabled={runner.busy} onClick={() => void giveUp()}>
            {spent && !spent.waits ? 'Recommencer' : 'Renoncer…'}
          </Button>
        )}
      </section>
    </>
  );
}

/** Retours avec une feuille de secours : dits aux administrateurs jusqu'à leur réponse, et à la personne qui vient de revenir. */
export function ReturnsPart({ team }: { team: TeamActiveView }) {
  const runner = useTeamRunner();
  const { own, others } = returnNotes(team);
  if (own === null && others.length === 0) return null;
  return (
    <section className="team-returns" aria-label="Retours avec une feuille de secours" data-testid="team-returns">
      {own !== null && <p>{own}</p>}
      <ErrorBanner error={runner.error} />
      {others.map(({ deviceId, text }) => (
        <div key={deviceId} className="team-return">
          <p>{text}</p>
          <Button disabled={runner.busy} onClick={() => void runner.run(() => call('team.knowReturn', { deviceId }))}>
            C’est bien cette personne
          </Button>
        </div>
      ))}
      {others.length > 0 && <p className="muted small">Si la personne n’y est pour rien, retirez tout de suite cet ordinateur : dépliez les ordinateurs sur sa ligne, puis « Retirer… ».</p>}
    </section>
  );
}
