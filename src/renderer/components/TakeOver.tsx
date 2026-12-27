/**
 * Reprise du travail prévu d'un membre qui n'a pas accès au projet (D-278, D-539) : dite dans l'onglet « Ressources » et sous les accès du projet, tant que
 * personne ne l'a repris. Les temps passés restent à son nom.
 */
import { useId, useState, type FormEvent } from 'react';
import type { LeftoverWork } from '../../core/contracts/api/resources';
import { ofPerson, plural } from './text';
import { call, toApiError, type ApiError } from '../api/client';
import { useQuery } from '../api/hooks';
import { useLockGuard } from './leave-guard';
import { useToast } from './toast';
import { Button, ErrorBanner, FormField, Modal } from './ui';
import './take-over.css';

type ProjectRef = { id: string; name: string };

/** D-278 : ce qui attend une reprise, dit sans jugement sur la personne. */
export function leftoverText(w: LeftoverWork): string {
  const parts = [w.items > 0 ? plural(w.items, 'élément ouvert', 'éléments ouverts') : '', w.assignments > 0 ? plural(w.assignments, 'affectation', 'affectations') : ''].filter(Boolean);
  return `${w.name} n’a pas accès à ce projet et y garde du travail prévu : ${parts.join(' et ')}.`;
}

function TakeOverDialog({ project, work, without, onClose, onDone }: { project: ProjectRef; work: LeftoverWork; without: readonly string[]; onClose: () => void; onDone: () => void }) {
  const id = useId();
  const toast = useToast();
  const people = useQuery(() => call('people.list', undefined), []);
  const [to, setTo] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  useLockGuard(to !== '', 'refuse');
  const choices = (people.data?.people ?? []).filter((p) => !p.profile && !without.includes(p.id));
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (to === '') return;
    setBusy(true);
    setError(null);
    try {
      await call('resources.takeOver', { projectId: project.id, from: work.personId, to });
      toast.success(`Travail prévu ${ofPerson(work.name)} repris par ${choices.find((p) => p.id === to)?.name ?? ''}`);
      onDone();
      onClose();
    } catch (err) {
      setError(toApiError(err));
      setBusy(false);
    }
  };
  return (
    <Modal
      title={`Qui reprend le travail ${ofPerson(work.name)} ?`}
      onClose={() => !busy && onClose()}
      footer={
        <>
          <Button disabled={busy} onClick={onClose}>
            Annuler
          </Button>
          <Button variant="primary" type="submit" form={id} disabled={busy || to === ''}>
            Donner ce travail
          </Button>
        </>
      }
    >
      <form id={id} onSubmit={(e) => void submit(e)}>
        <ErrorBanner error={error ?? people.error} title="Rien n’a changé." />
        <p>
          Dans « {project.name} », la responsabilité et les affectations des éléments ouverts changent de personne. Les heures déjà faites restent au nom {ofPerson(work.name)}.
        </p>
        <FormField label="Personne qui reprend" htmlFor={`${id}-to`} required>
          <select id={`${id}-to`} value={to} disabled={busy} onChange={(e) => setTo(e.target.value)} data-autofocus>
            <option value="">Choisir une personne</option>
            {choices.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </FormField>
      </form>
    </Modal>
  );
}

/** `reread` : change quand un accès vient d'être réglé. */
export function TakeOverNotice({ project, writable, reread }: { project: ProjectRef; writable: boolean; reread?: unknown }) {
  const q = useQuery(
    () => call('resources.leftovers', { projectId: project.id }),
    [project.id, reread],
    (n) => n.some((x) => x.projectId === project.id || x.entityKind === 'workspace' || x.entityKind.startsWith('team')),
  );
  const [chosen, setChosen] = useState<LeftoverWork | null>(null);
  const work = q.data ?? [];
  if (work.length === 0) return null;
  return (
    <div className="take-over" role="note" data-resources="reprise">
      {work.map((w) => (
        <p key={w.personId}>
          <span>{leftoverText(w)}</span>
          {writable && (
            <Button size="sm" onClick={() => setChosen(w)} aria-label={`Choisir qui reprend le travail ${ofPerson(w.name)}`}>
              Choisir qui reprend…
            </Button>
          )}
        </p>
      ))}
      {chosen && <TakeOverDialog project={project} work={chosen} without={work.map((w) => w.personId)} onClose={() => setChosen(null)} onDone={q.reload} />}
    </div>
  );
}
