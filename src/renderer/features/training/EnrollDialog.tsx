/** « Inscrire des personnes » (D-802) : choisies dans la liste ou collées, dans une session ou en attente d'une place. Rien n'est écrit avant « Inscrire ». */
import { useMemo, useState } from 'react';
import { busyElsewhere, enroll, namesFrom, peopleFrom, planRegistrations, type CourseRow, type TrainingConfig, type TrainingOverview } from '../../../core/training';
import { withBatch } from '../../api/client';
import { formatDate } from '../../components/dates';
import { PeopleInput } from '../../components/PeopleInput';
import { usePeople } from '../../components/people-context';
import { plural } from '../../components/text';
import { Button, ErrorBanner, FormField, Modal } from '../../components/ui';
import { useRunner } from '../../components/use-runner';
import type { ProjectContext } from '../types';

/** Personnes au plus par geste : le lot reste court. */
export const ENROLL_MAX = 200;

export function EnrollDialog({ ctx, config, overview, course, session, onClose }: { ctx: ProjectContext; config: TrainingConfig; overview: TrainingOverview; course: CourseRow; session: string; onClose: () => void }) {
  const [sessionId, setSessionId] = useState(session);
  const [chosen, setChosen] = useState<string[]>([]);
  const [pasted, setPasted] = useState('');
  const choices = usePeople();
  const { run, error, busy } = useRunner({ once: true });
  // Les noms de ce projet d'abord : c'est à eux que l'inscription se rattache.
  const known = useMemo(() => [...overview.people.map((p) => p.person), ...(choices ?? []).map((c) => c.name)], [overview, choices]);
  const read = useMemo(() => peopleFrom(pasted, [...chosen, ...known]), [pasted, chosen, known]);
  const names = useMemo(() => namesFrom([...chosen, ...read.names].join('\n'), known), [chosen, read, known]);
  const keepsMail = config.registrations.emailField !== undefined;
  const target = course.sessions.find((s) => s.id === sessionId);
  const plan = { ...planRegistrations(overview, course.id, sessionId || null, names), emails: read.emails };
  const registered = plan.place.length + plan.create.filter((p) => p.placed).length;
  const waiting = plan.create.filter((p) => !p.placed).length;
  const busyNames = sessionId ? busyElsewhere(overview, sessionId, names.filter((n) => !plan.skipped.includes(n))) : [];
  const tooMany = names.length > ENROLL_MAX;
  const say = [
    ...(registered > 0 ? [`${plural(registered, 'personne inscrite', 'personnes inscrites')} à la session`] : []),
    ...(waiting > 0 ? [`${plural(waiting, 'personne à placer', 'personnes à placer')}${target ? ', faute de place' : ''}`] : []),
    ...(read.unnamed.length > 0 ? [`adresse sans nom, laissée de côté : ${read.unnamed.join(', ')}`] : []),
    ...(plan.skipped.length > 0 ? [`sans changement : ${plan.skipped.join(', ')}`] : []),
  ].join(' ; ');
  const send = async () => {
    const done = await run(
      () => withBatch((c) => enroll(c, config, ctx.items, plan, course, sessionId || null, ctx.project.id)),
      (r) => [r.registered > 0 ? `${plural(r.registered, 'personne inscrite', 'personnes inscrites')}.` : '', r.waiting > 0 ? `${plural(r.waiting, 'personne à placer', 'personnes à placer')}.` : ''].filter(Boolean).join(' '),
    );
    if (done) onClose();
  };
  return (
    <Modal
      title={`Inscrire à « ${course.title} »`}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" disabled={busy || tooMany || registered + waiting === 0} onClick={() => void send()}>
            Inscrire
          </Button>
        </>
      }
    >
      <FormField label="Session" htmlFor="training-session" hint="Au-delà des places, les personnes attendent une autre session.">
        <select id="training-session" value={sessionId} onChange={(e) => setSessionId(e.target.value)}>
          <option value="">Pas encore de session : à placer</option>
          {course.sessions
            .filter((s) => !s.cancelled)
            .map((s) => (
              <option key={s.id} value={s.id}>
                {s.date ? formatDate(s.date) : 'Sans date'}
                {s.place ? `, ${s.place}` : ''} ({s.left === null ? 'places non limitées' : s.left > 0 ? plural(s.left, 'place libre', 'places libres') : 'complet'}){s.past ? ', passée' : ''}
              </option>
            ))}
        </select>
      </FormField>
      <FormField label="Personnes" htmlFor="training-people">
        <PeopleInput id="training-people" label="Personnes" labelledBy={undefined} describedBy={undefined} invalid={undefined} disabled={busy} required={false} value={chosen} onChange={setChosen} choices={choices} />
      </FormField>
      <FormField label="Ou collez une liste" htmlFor="training-paste" hint={`Un nom par ligne${keepsMail ? ', suivi si possible de son adresse de courriel' : ''}. Un nom nouveau entre dans la liste des personnes.`} error={tooMany ? `On n’inscrit pas plus de ${ENROLL_MAX} personnes à la fois.` : undefined}>
        <textarea id="training-paste" rows={4} value={pasted} onChange={(e) => setPasted(e.target.value)} />
      </FormField>
      <p className="small" role="status" data-training-plan="">
        {say && `${say.charAt(0).toUpperCase()}${say.slice(1)}.`}
      </p>
      {busyNames.length > 0 && (
        <p className="small" role="status" data-training-busy="">
          <strong>À vérifier :</strong> {busyNames.map((b) => (b.leads ? `${b.person} forme dans cette session` : `${b.person} a déjà ${b.ref} ${b.sure ? 'en même temps' : 'le même jour'}`)).join(', ')}. L’inscription reste possible.
        </p>
      )}
      <ErrorBanner error={error} title="Personne n’a été inscrit." />
    </Modal>
  );
}
