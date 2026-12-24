/** En tête de page quand cet ordinateur n'a pas ses clés de l'équipe : base remise d'un autre ordinateur, ou coffre vidé ou abîmé (D-546). Un code le relie, ou une feuille de secours (D-547). */
import { useState } from 'react';
import type { TeamActiveView } from '../../../core/contracts/api/team';
import { call } from '../../api/client';
import { askConfirm } from '../../components/confirm-dialog';
import { Button, ErrorBanner } from '../../components/ui';
import { JoinDialog, UseSheetDialog } from './TeamStart';
import { keepOutQuestion, relinkText } from './team-texts';
import { useTeamRunner } from './use-team';

export function RelinkPart({ team, toCheck }: { team: TeamActiveView; toCheck: number }) {
  const runner = useTeamRunner();
  const [open, setOpen] = useState<'join' | 'sheet' | null>(null);
  const close = () => setOpen(null);
  const { title, lines } = relinkText(team);
  const keepOut = async () => {
    if (await askConfirm(keepOutQuestion(toCheck))) await runner.run(() => call('team.close'), 'Cette copie est hors de l’équipe');
  };
  return (
    <section className="team-relink" aria-label="Relier cet ordinateur" data-testid="team-relink">
      <ErrorBanner error={runner.error} />
      <h2>{title}</h2>
      {lines.map((line) => (
        <p key={line}>{line}</p>
      ))}
      <div className="team-request-actions">
        <Button variant="primary" onClick={() => setOpen('join')}>
          J’ai reçu un code…
        </Button>
        <Button onClick={() => setOpen('sheet')}>J’ai une feuille de secours…</Button>
        <Button variant="ghost" disabled={runner.busy} onClick={() => void keepOut()}>
          Garder cette copie hors de l’équipe…
        </Button>
      </div>
      {open === 'join' && <JoinDialog onClose={close} />}
      {open === 'sheet' && <UseSheetDialog onClose={close} />}
    </section>
  );
}
