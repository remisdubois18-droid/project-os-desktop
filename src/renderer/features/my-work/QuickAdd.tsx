/**
 * Ajout rapide (D-563, UC-16) : une phrase, ce qui en est compris montré dessous, Entrée. Un morceau mal compris se retire d'un clic et
 * redevient du texte. Avec « #projet », la tâche va dans le projet ; sans, elle est personnelle et reste sur ce poste.
 */
import { useRef, useState, type FormEvent } from 'react';
import type { FieldValue } from '../../../core/contracts/entities';
import type { MethodDefinition, ObjectTypeDef } from '../../../core/contracts/method';
import { highPriority, quickType } from '../../../core/domain/day-plan';
import { minutesText, parseQuickAdd, type QuickPart } from '../../../core/domain/quick-add';
import { dueKey } from '../../../core/domain/work-due';
import { call, toApiError } from '../../api/client';
import { refusalText } from '../../api/refusal';
import { notAddedText, useAddQueue } from '../../components/add-queue';
import { dayInWords } from '../../components/dates';
import { Sign } from '../../components/icons';
import { useToast } from '../../components/toast';
import { Button } from '../../components/ui';
import { tooLongPaste } from '../projects/tasks/add-titles';
import { writeMyDay } from '../projects/time/my-day-store';
import { publishCardCreated } from '../projects/views/rules-events';
import type { MyWork } from './data';

const WORDS: Record<QuickPart['kind'], string> = { date: 'Échéance', project: 'Projet', person: 'Responsable', priority: 'Priorité', minutes: 'Durée' };
const valueOf = (p: QuickPart): string => (p.kind === 'date' ? dayInWords(p.date) : p.kind === 'minutes' ? minutesText(p.minutes) : p.kind === 'priority' ? 'haute' : p.name);

const NEEDS_PROJECT = 'Une tâche personnelle n’a pas de responsable : ajoutez « # » et le nom d’un projet.';
/** Champs de l'élément créé d'une phrase ; `missed` : ce que son type ne sait pas noter. Sans personne écrite, il est à `me`. */
export function quickFields(def: MethodDefinition, type: ObjectTypeDef, read: { date: string | null; person: string | null; high: boolean }, me: string | undefined): { fields: Record<string, FieldValue>; missed: string[] } {
  const fields: Record<string, FieldValue> = {};
  const missed: string[] = [];
  const put = (key: string | undefined, value: FieldValue, what: string) => (key ? void (fields[key] = value) : void missed.push(what));
  if (read.date) put(dueKey(def, type.key), read.date, 'l’échéance');
  if (read.person) put(type.roles?.assignee, read.person, 'le responsable');
  else if (type.roles?.assignee && me) fields[type.roles.assignee] = me;
  if (read.high) {
    const high = highPriority(type);
    put(high?.key, high?.value ?? null, 'la priorité');
  }
  return { fields, missed };
}

export function QuickAdd({ work, people, today, onOpen }: { work: MyWork; people: readonly string[]; today: string; onOpen: (projectId: string, itemId: string) => void }) {
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState('');
  const [refused, setRefused] = useState<readonly string[]>([]);
  const usable = work.projects.filter((p) => p.def && !p.project.copy);
  const read = parseQuickAdd(text, { today, people, refused, projects: usable.map(({ project }) => ({ id: project.id, name: project.name, code: project.code })) });
  const part = <K extends QuickPart['kind']>(kind: K) => read.parts.find((p): p is Extract<QuickPart, { kind: K }> => p.kind === kind);
  const date = part('date')?.date ?? null;
  const minutes = part('minutes')?.minutes ?? null;
  const person = part('person')?.name ?? null;
  const target = part('project');
  const alone = person !== null && !target;

  const add = async (): Promise<string | null> => {
    // Pour aujourd'hui, ou sans date : la tâche entre dans le plan du jour. Pour plus tard, elle attend son jour.
    const day = date === null || date <= today ? today : null;
    if (!target) {
      await writeMyDay('myday.addTask', { title: read.title, dueOn: date, high: !!part('priority'), minutes, day });
      return null;
    }
    const home = usable.find((p) => p.project.id === target.id);
    const def = home?.def;
    const type = def ? quickType(def) : null;
    if (!home || !def || !type) return `Une tâche de « ${target.name} » demande d’autres informations : créez-la dans le projet.`;
    const { fields, missed } = quickFields(def, type, { date, person, high: !!part('priority') }, work.me?.name);
    const item = await call('items.create', { projectId: home.project.id, typeKey: type.key, title: read.title, fields });
    publishCardCreated(home.project.id, item.id);
    const mine = person === null || person === work.me?.name;
    // La tâche existe : un refus du plan ne doit pas la faire créer deux fois.
    try {
      if (minutes !== null) await writeMyDay('myday.setMinutes', { kind: 'item', id: item.id, minutes });
      if (day && mine) await writeMyDay('myday.plan', { day, targets: [{ kind: 'item', id: item.id }] });
    } catch (e) {
      missed.push(`votre plan du jour (${toApiError(e).message.replace(/\.$/, '')})`);
    }
    toast.success([`${item.ref} ajouté dans « ${home.project.name} ».`, missed.length > 0 ? `Non noté : ${missed.join(', ')}.` : ''].filter(Boolean).join(' '), { actions: [{ label: 'Ouvrir', run: () => onOpen(home.project.id, item.id) }] });
    return null;
  };
  const push = useAddQueue({ value: text, setValue: setText, notAdded: (texts) => toast.error(notAddedText(texts)) });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!read.title) return;
    // Refus connu d'avance : la phrase reste telle quelle.
    if (alone) return void toast.error('Rien n’a été ajouté', [NEEDS_PROJECT]);
    setRefused([]);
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
          placeholder="Ajouter une tâche : appeler Paul demain 30 min #projet"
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
      </div>
      <div id="quick-add-read" className="quick-add-read" aria-live="polite">
        {text.trim() !== '' && (
          <>
            {read.parts.map((p) => (
              <button key={p.kind} type="button" className="quick-add-part" data-part={p.kind} aria-label={`${WORDS[p.kind]} : ${valueOf(p)}. Ne pas comprendre « ${text.slice(p.start, p.end).trim()} » ainsi`} title="Laisser ces mots dans le titre" onClick={() => { setRefused([...refused, text.slice(p.start, p.end)]); input.current?.focus(); }}>
                {WORDS[p.kind]} : <strong>{valueOf(p)}</strong> <Sign kind="no" />
              </button>
            ))}
            {!target && (alone ? <span className="small quick-add-unknown">{NEEDS_PROJECT}</span> : <span className="muted small">Tâche personnelle, visible de vous seul</span>)}
            {read.unknown.map((u) => (
              <span key={u} className="small quick-add-unknown">
                « {u} » ne désigne pas un seul {u.startsWith('#') ? 'projet' : 'nom'} : précisez.
              </span>
            ))}
          </>
        )}
      </div>
    </form>
  );
}
