/** Quand l'équipe ne tient qu'à cet ordinateur (D-546) : le risque, et les gestes qui l'écartent. La feuille de secours (D-547) ne demande personne d'autre. */
import { useId, useState, type FormEvent } from 'react';
import type { TeamActiveView, TeamExchangeView } from '../../../core/contracts/api/team';
import { call } from '../../api/client';
import { Button, ErrorBanner, FormField, Modal } from '../../components/ui';
import { InviteDialog } from './InviteDialog';
import { PrintSheetDialog } from './SheetPart';
import { aloneRisk } from './sheet-texts';
import { ADMIN_CAN, sortMembers } from './team-texts';
import { stay, useTeamRunner } from './use-team';

function SecondAdminDialog({ team, onClose }: { team: TeamActiveView; onClose: () => void }) {
  const id = useId();
  const runner = useTeamRunner();
  // Sans ordinateur dans l'équipe, une personne ne pourrait rien faire de ce rôle.
  const choices = sortMembers(team.members).filter((m) => !m.me && m.devices.length > 0);
  const [chosen, setChosen] = useState('');
  const member = choices.find((m) => m.id === chosen);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (member && (await runner.run(() => call('team.setAdmin', { memberId: member.id, admin: true }), `Administrateur de l’équipe : ${member.name}`))) onClose();
  };
  return (
    <Modal
      title="Nommer un second administrateur"
      onClose={runner.busy ? stay : onClose}
      footer={
        <>
          <Button disabled={runner.busy} onClick={onClose}>
            Annuler
          </Button>
          <Button variant="primary" type="submit" form={id} disabled={!member || runner.busy}>
            Nommer administrateur
          </Button>
        </>
      }
    >
      <form id={id} onSubmit={(e) => void submit(e)}>
        <ErrorBanner error={runner.error} />
        <FormField label="Personne" htmlFor={`${id}-person`} required hint={ADMIN_CAN}>
          <select id={`${id}-person`} value={member?.id ?? ''} onChange={(e) => setChosen(e.target.value)} data-autofocus>
            <option value="">Choisir une personne</option>
            {choices.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </FormField>
      </form>
    </Modal>
  );
}

export function AlonePart({ team, place }: { team: TeamActiveView; place: TeamExchangeView['place'] }) {
  const [open, setOpen] = useState<'sheet' | 'admin' | 'device' | null>(null);
  const me = team.members.find((m) => m.me);
  const close = () => setOpen(null);
  // Une fenêtre ouverte reste jusqu'au bout, même si la page relue n'a plus rien à dire.
  const risk = aloneRisk(team);
  if (!me || (risk === 'none' && open === null)) return null;
  if (risk === 'soon' && open === null) return <p className="team-alone" data-testid="team-alone">Votre feuille de secours vous protégera de la perte de cet ordinateur dès le prochain échange.</p>;
  return (
    <section className="team-alone" aria-label="Si cet ordinateur se perd" data-testid="team-alone">
      <p>Si cet ordinateur se perd, plus personne ne pourra inviter ni retirer quelqu’un.</p>
      <div className="team-request-actions">
        <Button size="sm" onClick={() => setOpen('sheet')}>
          Imprimer une feuille de secours…
        </Button>
        <Button size="sm" onClick={() => setOpen('admin')}>
          Nommer un second administrateur…
        </Button>
        <Button size="sm" onClick={() => setOpen('device')}>
          Ajouter un ordinateur…
        </Button>
      </div>
      {open === 'sheet' && <PrintSheetDialog place={place} replacing={me.sheet !== null} onClose={close} />}
      {open === 'admin' && <SecondAdminDialog team={team} onClose={close} />}
      {open === 'device' && <InviteDialog team={team} place={place} member={me} onClose={close} />}
    </section>
  );
}
