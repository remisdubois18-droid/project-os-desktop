/** « Emporter ma journée » (D-1130, UC-16) : une page à relire sur un téléphone, sans réseau. Elle ne se met pas à jour et ne rend rien. */
import { useState } from 'react';
import type { MyDay } from '../../../core/contracts/api/myday';
import { call } from '../../api/client';
import { plural } from '../../components/text';
import { Button, ErrorBanner, Modal } from '../../components/ui';
import { useRunner } from '../../components/use-runner';
import { dayPageOf, type MeetingMore } from './carry-day';
import { weekDays, type MyWork } from './data';
import { weekMeetings } from './MyWorkWeek';

async function moreAbout(ids: readonly string[], from: string, to: string): Promise<Map<string, MeetingMore>> {
  if (ids.length === 0) return new Map();
  const rooms = (await call('bookings.list', { from: `${from}T00:00`, to: `${to}T23:59` })).filter((b) => b.thingKind === 'room');
  return new Map(
    await Promise.all(
      ids.map(async (meetingId) => {
        const m = await call('meetings.get', { meetingId });
        const place = [...new Set(rooms.filter((b) => b.itemId === meetingId).map((b) => b.thingName))].join(', ');
        return [meetingId, { place, link: m.accessLink ?? null, agenda: m.agenda.map((a) => a.title) }] as const;
      }),
    ),
  );
}

export function CarryDayDialog({ work, meetings, day, onClose }: { work: MyWork; meetings: MyWork; day: MyDay; onClose: () => void }) {
  const [week, setWeek] = useState(false);
  const [details, setDetails] = useState(true);
  const { run, error, busy } = useRunner({ once: true });
  const days = weekDays(work.today);
  const here = weekMeetings(meetings).filter(({ m }) => m.date !== null && (week ? days.includes(m.date) : m.date === work.today));
  const page = dayPageOf(work, meetings, day, week, new Map());
  const tasks = page.days.reduce((n, d) => n + d.tasks.length, page.late.length);
  const save = async () => {
    const path = await run(async () => {
      const target = await call('shell.chooseSaveTarget', { title: 'Enregistrer la page à emporter', defaultPath: `${week ? 'Mes prochains jours' : 'Ma journée'} ${work.today}.html`, filters: [{ name: 'Page à lire', extensions: ['html'] }] });
      if (!target) return null;
      const more = details ? await moreAbout(here.map(({ m }) => m.item.id), work.today, week ? days.at(-1)! : work.today) : new Map<string, MeetingMore>();
      return (await call('myday.exportPage', { page: dayPageOf(work, meetings, day, week, more), targetPath: target.path, overwrite: target.replaceConfirmed })).path;
    }, (saved) => (saved ? `Page enregistrée : ${saved}` : ''));
    if (path) onClose();
  };
  return (
    <Modal
      title="Emporter ma journée"
      onClose={onClose}
      footer={
        <>
          <Button disabled={busy} onClick={onClose}>
            Annuler
          </Button>
          <Button variant="primary" disabled={busy} onClick={() => void save()}>
            Enregistrer la page
          </Button>
        </>
      }
    >
      <ErrorBanner error={error} title="La page n’a pas été enregistrée." />
      <p>Une page à lire sur votre téléphone, même sans réseau.</p>
      <fieldset className="carry-day">
        <legend>Que voulez-vous emporter ?</legend>
        <label>
          <input type="radio" name="carry-day" checked={!week} onChange={() => setWeek(false)} /> Aujourd’hui
        </label>
        <label>
          <input type="radio" name="carry-day" checked={week} onChange={() => setWeek(true)} /> Les sept prochains jours
        </label>
      </fieldset>
      <label className="carry-day-more">
        <input type="checkbox" checked={details} onChange={(e) => setDetails(e.target.checked)} /> Avec la salle, l’adresse à distance et l’ordre du jour des réunions
      </label>
      <p role="status">
        Dans la page : {plural(here.length, 'réunion', 'réunions', 'aucune réunion')}, {plural(tasks, 'tâche', 'tâches', 'aucune tâche')}.
      </p>
      <p className="small muted">Copiez ensuite le fichier sur le téléphone, par câble ou par message, puis touchez-le. Il n’est pas protégé : toute personne qui l’a peut le lire. Il ne se met pas à jour.</p>
    </Modal>
  );
}
