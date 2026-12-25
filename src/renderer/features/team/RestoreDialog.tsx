/** Un poste qui a appris un retrait en retard ne sait pas ce qui a été écrit après : la personne répond d'abord à la question du vol. */
import { useId, useState } from 'react';
import type { TeamRestorableView } from '../../../core/contracts/api/team';
import { call } from '../../api/client';
import { Button, ErrorBanner, Modal } from '../../components/ui';
import { lateRestoreText } from './team-texts';
import { useTeamRunner } from './use-team';

export function RestoreDialog({ person, work, onClose }: { person: string; work: TeamRestorableView; onClose: () => void }) {
  const id = useId();
  const runner = useTeamRunner();
  const [answer, setAnswer] = useState<'lost' | 'safe' | null>(null);
  const text = lateRestoreText(person, work.projects.map((p) => p.name));
  const go = async () => {
    if (answer === 'lost') return onClose();
    if ((await runner.run(() => call('team.removeDevice', { deviceId: work.deviceId, notStolen: true }), `Le travail de « ${work.label} » revient`)) !== undefined) onClose();
  };
  return (
    <Modal
      title={`« ${work.label} » a-t-il été perdu ou volé ?`}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" disabled={answer === null || runner.busy} onClick={() => void go()}>
            {answer === 'safe' ? 'Rendre tout ce travail' : 'Continuer'}
          </Button>
        </>
      }
    >
      <ErrorBanner error={runner.error} />
      <p>{text.intro}</p>
      <fieldset className="team-place-kinds" disabled={runner.busy}>
        <legend>Votre réponse</legend>
        {(['lost', 'safe'] as const).map((k) => (
          <label key={k} className="checkbox">
            <input type="radio" name={`${id}-stolen`} checked={answer === k} onChange={() => setAnswer(k)} />
            <span>
              {text[k].label}
              <br />
              <span className="muted small">{text[k].effect}</span>
            </span>
          </label>
        ))}
      </fieldset>
    </Modal>
  );
}
