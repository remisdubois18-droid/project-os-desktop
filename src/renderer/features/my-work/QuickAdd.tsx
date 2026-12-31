/**
 * Ajout rapide (D-563, UC-16) : une phrase, ce qui en est compris montré dessous, Entrée. Un morceau mal compris se retire d'un clic et
 * redevient du texte. Avec « #projet », la tâche va dans le projet ; sans, elle est personnelle et reste sur ce poste.
 */
import { useRef, useState, type FormEvent } from 'react';
import { formatDateFr } from '../../../core/domain/dates';
import { parseQuickAdd } from '../../../core/domain/quick-add';
import { call, toApiError } from '../../api/client';
import { refusalText } from '../../api/refusal';
import { notAddedText, useAddQueue } from '../../components/add-queue';
import { useToast } from '../../components/toast';
import { Button } from '../../components/ui';
import { useMinute } from '../../components/use-minute';
import { tooLongPaste } from '../projects/tasks/add-titles';
import { addPhrase, dateOf, NEEDS_PROJECT, needsProject, partOf } from './add-phrase';
import type { MyWork } from './data';
import { Dictation } from './Dictation';
import { QuickAddRead } from './QuickAddRead';

export function QuickAdd({ work, people, today, onOpen }: { work: MyWork; people: readonly string[]; today: string; onOpen: (projectId: string, itemId: string) => void }) {
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState('');
  /** Une tâche personnelle paraît dans la liste sans message : un lecteur d'écran l'entend ici (D-1518). */
  const [said, setSaid] = useState('');
  const [refused, setRefused] = useState<readonly string[]>([]);
  const usable = work.projects.filter((p) => p.def && !p.project.copy);
  const now = useMinute(text !== '');
  const read = parseQuickAdd(text, { today, people, refused, now, projects: usable.map(({ project }) => ({ id: project.id, name: project.name, code: project.code })) });
  const alone = needsProject(read);

  const add = async (): Promise<string | null> => {
    const home = usable.find((p) => p.project.id === partOf(read, 'project')?.id);
    const done = await addPhrase(read, { today, me: work.me?.name, methodOf: () => Promise.resolve(home?.def ?? null), create: (p) => call('items.create', p) });
    if (!done.ok) return done.why;
    const item = done.item;
    if (item) toast.success([`${item.ref} ajouté dans « ${item.projectName} ».`, done.missed.length > 0 ? `Non noté : ${done.missed.join(', ')}.` : ''].filter(Boolean).join(' '), { actions: [{ label: 'Ouvrir', run: () => onOpen(item.projectId, item.id) }] });
    const day = dateOf(read);
    setSaid(item ? '' : day && day > today ? `« ${read.title} » ajoutée à vos tâches, pour le ${formatDateFr(day)}.` : `« ${read.title} » ajoutée à votre plan.`);
    return null;
  };
  const push = useAddQueue({ value: text, setValue: setText, notAdded: (texts) => toast.error(notAddedText(texts)) });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!read.title) return;
    // Refus connu d'avance : la phrase reste telle quelle.
    if (alone) return void toast.error('Rien n’a été ajouté', [NEEDS_PROJECT]);
    setRefused([]);
    setSaid('');
    void push(text, async () => {
      try {
        const why = await add();
        if (!why) return true;
        toast.error('Rien n’a été ajouté', [why]);
      } catch (err) {
        toast.error('Rien n’a été ajouté', [refusalText(toApiError(err))]);
      }
      setRefused(refused);
      return false;
    });
    input.current?.focus();
  };
  return (
    <form className="quick-add" onSubmit={(e) => void submit(e)}>
      <div className="quick-add-line">
        <input
          ref={input}
          type="text"
          maxLength={500}
          autoComplete="off"
          aria-label="Ajouter une tâche"
          aria-describedby="quick-add-read"
          placeholder="Ajouter une tâche : appeler Paul demain à 14 h #projet"
          value={text}
          onPaste={(e) => {
            const why = tooLongPaste(e);
            if (!why) return;
            e.preventDefault();
            toast.error('Rien n’a été collé', [`${why} Ajoutez une tâche à la fois.`]);
          }}
          onChange={(e) => {
            setText(e.target.value);
            // Un refus ne vaut que pour les mots encore écrits.
            setRefused((r) => r.filter((x) => e.target.value.includes(x)));
          }}
        />
        <Button type="submit" size="sm" disabled={!read.title}>
          Ajouter
        </Button>
        <Dictation onText={(words) => { setText((t) => [t.trim(), words].filter(Boolean).join(' ').slice(0, 500)); input.current?.focus(); }} />
      </div>
      <QuickAddRead id="quick-add-read" text={text} read={read} today={today} onRefuse={(words) => { setRefused([...refused, words]); input.current?.focus(); }} />
      <p className="sr-only" role="status">{said}</p>
    </form>
  );
}
