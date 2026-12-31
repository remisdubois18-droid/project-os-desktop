/** « Mettre dans un projet… » (D-637, UC-16) : une tâche personnelle devient un élément d'un projet, à soi, au même jour du plan. */
import { useState } from 'react';
import type { OwnTask } from '../../../core/contracts/api/myday';
import { quickType, type DayLine } from '../../../core/domain/day-plan';
import { projectWritable } from '../../../core/domain/project-writable';
import { withBatch, toApiError } from '../../api/client';
import { refusalText } from '../../api/refusal';
import { useToast } from '../../components/toast';
import { Button, FormField, Modal } from '../../components/ui';
import { tellMyDay } from '../projects/time/my-day-store';
import { publishCardCreated } from '../projects/views/rules-events';
import type { MyWork } from './data';
import { quickFields } from './add-phrase';

export function OwnToProjectDialog({ line, task, work, onOpen, onClose }: { line: DayLine; task: OwnTask; work: MyWork; onOpen: (projectId: string, itemId: string) => void; onClose: () => void }) {
  const toast = useToast();
  // Un projet dont la méthode n'a pas de type à créer d'une phrase demande sa fiche : il n'est pas proposé.
  const homes = work.projects.filter((p) => p.def && projectWritable(p.project) && quickType(p.def));
  const [projectId, setProjectId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const send = async () => {
    const home = homes.find((p) => p.project.id === projectId);
    if (!home?.def || busy) return;
    const type = quickType(home.def)!;
    const { fields, missed } = quickFields(home.def, type, { date: task.dueOn, person: null, high: task.high }, work.me?.name);
    // La répétition d'un élément se règle dans sa fiche, avec les automatismes du projet.
    if (task.repeat) missed.push('la répétition');
    setBusy(true);
    try {
      const { item, seq } = await withBatch(async (call) => {
        const made = await call('items.create', { projectId, typeKey: type.key, title: task.title, fields });
        // Une heure (D-1391) tient à un jour : sans jour choisi, celui de l'échéance.
        const day = line.day ?? (task.start === null ? null : task.dueOn);
        if (day !== null) await call('myday.plan', { day, targets: [{ kind: 'item', id: made.id }] });
        if (day !== null || task.minutes !== null) await call('myday.setTime', { kind: 'item', id: made.id, day, start: day === null ? null : task.start, minutes: task.minutes });
        await call('myday.removeTask', { id: task.id });
        const [last] = await call('history.list', { entityId: made.id, limit: 1 });
        return { item: made, seq: last?.seq };
      });
      const undo = () => void withBatch(async (call) => {
        const now = await call('items.get', { id: item.id });
        const [last] = await call('history.list', { entityId: item.id, limit: 1 });
        if (now.rev !== item.rev || last?.seq !== seq) throw new Error(`${item.ref} a changé depuis dans le projet : ce geste ne s’annule plus.`);
        await call('items.delete', { id: item.id, rev: now.rev });
        await call('myday.addTask', { title: task.title, dueOn: task.dueOn, high: task.high, minutes: task.minutes, day: line.day, start: task.start, repeat: task.repeat });
      }).then(
        () => {
          tellMyDay();
          toast.success('C’est annulé : la tâche est de nouveau dans vos tâches personnelles.');
        },
        (e: unknown) => toast.error('Rien n’a été annulé', [e instanceof Error && !('code' in e) ? e.message : refusalText(toApiError(e))]),
      );
      tellMyDay();
      publishCardCreated(projectId, item.id);
      onClose();
      toast.success([`« ${item.title} » est maintenant dans « ${home.project.name} » (${item.ref}).`, missed.length > 0 ? `Non noté : ${missed.join(', ')}.` : ''].filter(Boolean).join(' '), { actions: [{ label: 'Ouvrir', run: () => onOpen(projectId, item.id) }, { label: 'Annuler', run: undo }] });
    } catch (e) {
      setError(refusalText(toApiError(e)));
      setBusy(false);
    }
  };
  return (
    <Modal
      title="Mettre dans un projet"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" disabled={!projectId || busy} aria-busy={busy} onClick={() => void send()}>
            Mettre dans le projet
          </Button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <p>« {task.title} » quitte vos tâches personnelles et devient visible dans le projet. Vous en êtes responsable.</p>
        {homes.length === 0 ? (
          <p>Aucun projet actif où ajouter une tâche.</p>
        ) : (
          <FormField label="Projet" htmlFor="own-to-project" required>
            <select id="own-to-project" data-autofocus value={projectId} onChange={(e) => setProjectId(e.target.value)}>
              <option value="">Choisir…</option>
              {homes.map((p) => (
                <option key={p.project.id} value={p.project.id}>
                  {p.project.name}
                </option>
              ))}
            </select>
          </FormField>
        )}
        {error && (
          <p className="error small" role="alert">
            {error}
          </p>
        )}
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}
