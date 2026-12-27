/** Message qu'un automatisme prépare (D-707) : objet et texte, écrits ici ou repris d'un modèle. Rien n'est envoyé. */
import { useId, useRef, useState } from 'react';
import { COMMUNICATION_VARIABLES, STANDARD_COMMUNICATIONS } from '../../../core/communications';
import { FLOW_MESSAGE_MAX, FLOW_TITLE_MAX, type FlowAction } from '../../../core/contracts/api/flows';
import { useMessageTemplates } from '../../components/message-templates';
import { Button, FormField } from '../../components/ui';

type Message = Extract<FlowAction, { kind: 'message' }>;

const OWN = 'modele:';

export function FlowMessage({ a, marks, onChange }: { a: Message; /** Ce que deviennent les repères. */ marks: string; onChange(a: Message): void }) {
  const id = useId();
  const own = useMessageTemplates().data ?? [];
  const body = useRef<HTMLTextAreaElement>(null);
  const [picked, setPicked] = useState('');
  /** Ce que le modèle a remplacé. */
  const [before, setBefore] = useState<Message | null>(null);
  const [startError, setStartError] = useState<string | undefined>();
  const [insertError, setInsertError] = useState<string | undefined>();
  const start = () => {
    const t = picked.startsWith(OWN) ? own.find((x) => x.id === picked.slice(OWN.length)) : STANDARD_COMMUNICATIONS.find((x) => x.key === picked);
    if (!t) return setStartError('Choisissez d’abord un modèle.');
    // Un texte coupé passerait pour entier : il n'est pas repris.
    if (t.subject.length > FLOW_TITLE_MAX || t.body.length > FLOW_MESSAGE_MAX) return setStartError('Ce modèle est trop long pour un automatisme.');
    setStartError(undefined);
    setBefore(a.subject || a.body ? a : null);
    onChange({ ...a, subject: t.subject, body: t.body });
  };
  const insert = (name: string) => {
    const el = body.current;
    const at = el?.selectionStart ?? a.body.length;
    const next = `${a.body.slice(0, at)}{{${name}}}${a.body.slice(el?.selectionEnd ?? at)}`;
    if (next.length > FLOW_MESSAGE_MAX) return setInsertError(`Le texte est trop long : ${FLOW_MESSAGE_MAX} caractères au plus.`);
    setInsertError(undefined);
    onChange({ ...a, body: next });
    el?.focus();
  };
  return (
    <>
      <FormField label="Partir d’un modèle" htmlFor={`${id}-start`} error={startError}>
        <select id={`${id}-start`} value={picked} onChange={(e) => setPicked(e.target.value)}>
          <option value="">Choisir…</option>
          {own.length > 0 && (
            <optgroup label="Vos modèles">
              {own.map((t) => <option key={t.id} value={`${OWN}${t.id}`}>{t.title}</option>)}
            </optgroup>
          )}
          <optgroup label="Fournis avec Project OS">
            {STANDARD_COMMUNICATIONS.map((t) => <option key={t.key} value={t.key}>{t.title}</option>)}
          </optgroup>
        </select>
      </FormField>
      <Button size="sm" onClick={start}>Reprendre ce modèle</Button>
      {before && <Button size="sm" variant="ghost" onClick={() => { onChange(before); setBefore(null); }}>Remettre mon texte</Button>}
      <FormField label="Objet" htmlFor={`${id}-subject`}>
        <input id={`${id}-subject`} type="text" value={a.subject} maxLength={FLOW_TITLE_MAX} onChange={(e) => onChange({ ...a, subject: e.target.value })} />
      </FormField>
      <FormField label="Texte du message" htmlFor={`${id}-body`} hint={marks}>
        <textarea id={`${id}-body`} ref={body} rows={7} value={a.body} maxLength={FLOW_MESSAGE_MAX} onChange={(e) => onChange({ ...a, body: e.target.value })} />
      </FormField>
      <FormField label="Insérer une valeur du projet" htmlFor={`${id}-value`} hint="Elle est remplie quand vous ouvrez le message." error={insertError}>
        <select id={`${id}-value`} value="" onChange={(e) => e.target.value && insert(e.target.value)}>
          <option value="">Choisir…</option>
          {COMMUNICATION_VARIABLES.map((v) => <option key={v.name} value={v.name} title={v.description}>{v.label}</option>)}
        </select>
      </FormField>
      <span className="small muted">Le message vous attend dans « Communications ». Il n’est jamais envoyé tout seul.</span>
    </>
  );
}
