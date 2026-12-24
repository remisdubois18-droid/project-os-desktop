/** Changer le nom de l'équipe, d'une personne ou d'un ordinateur (D-549). */
import { useId, useState, type FormEvent } from 'react';
import type { TeamActiveView } from '../../../core/contracts/api/team';
import { call } from '../../api/client';
import { useLockGuard } from '../../components/leave-guard';
import { Button, ErrorBanner, FormField, Modal } from '../../components/ui';
import { stay, useTeamRunner } from './use-team';

export type Renamed = { kind: 'team' } | { kind: 'member' | 'device'; id: string };

const TEXTS = {
  team: { title: 'Renommer l’équipe', label: 'Nom de l’équipe', hint: 'Toute l’équipe verra ce nom.', done: 'Équipe renommée' },
  member: { title: 'Renommer cette personne', label: 'Nom', hint: 'Le nom change aussi sur sa fiche et dans les projets partagés. Ce qui lui a été demandé sous l’ancien nom reste à cette personne.', done: 'Nom changé' },
  device: { title: 'Renommer cet ordinateur', label: 'Nom de l’ordinateur', hint: 'Toute l’équipe verra ce nom.', done: 'Ordinateur renommé' },
} as const;

const nameOf = (team: TeamActiveView, target: Renamed): string => {
  if (target.kind === 'team') return team.name;
  if (target.kind === 'member') return team.members.find((m) => m.id === target.id)?.name ?? '';
  return team.members.flatMap((m) => m.devices).find((d) => d.id === target.id)?.label ?? '';
};

export function RenameDialog({ team, target, onClose }: { team: TeamActiveView; target: Renamed; onClose: () => void }) {
  const id = useId();
  const runner = useTeamRunner();
  const [before] = useState(() => nameOf(team, target));
  const [name, setName] = useState(before);
  const texts = TEXTS[target.kind];
  const ready = name.trim() !== '' && name.trim() !== before;
  useLockGuard(name !== before, 'refuse');
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (ready && (await runner.run(() => call('team.rename', { target: target.kind === 'team' ? { kind: 'team' } : { kind: target.kind, id: target.id }, name: name.trim() }), texts.done))) onClose();
  };
  return (
    <Modal
      title={texts.title}
      onClose={runner.busy ? stay : onClose}
      footer={
        <>
          <Button disabled={runner.busy} onClick={onClose}>
            Annuler
          </Button>
          <Button variant="primary" type="submit" form={id} disabled={!ready || runner.busy}>
            Changer le nom
          </Button>
        </>
      }
    >
      <form id={id} onSubmit={(e) => void submit(e)}>
        <ErrorBanner error={runner.error} />
        <FormField label={texts.label} htmlFor={`${id}-name`} required>
          <input id={`${id}-name`} value={name} maxLength={200} onChange={(e) => setName(e.target.value)} aria-describedby={`${id}-hint`} data-autofocus />
        </FormField>
        <p id={`${id}-hint`} className="muted small">
          {texts.hint}
        </p>
      </form>
    </Modal>
  );
}
