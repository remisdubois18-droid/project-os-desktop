/** Message qu'un automatisme prépare (D-707) : objet et texte, écrits ici ou repris d'un modèle. Rien n'est envoyé. */
import { useId, useRef, useState } from 'react';
import { COMMUNICATION_VARIABLES, STANDARD_COMMUNICATIONS } from '../../../core/communications';
import { FLOW_MESSAGE_MAX, FLOW_TITLE_MAX, type FlowAction } from '../../../core/contracts/api/flows';
import { useMessageTemplates } from '../../components/message-templates';
import { FormField } from '../../components/ui';

type Message = Extract<FlowAction, { kind: 'message' }>;

const OWN = 'modele:';

export function FlowMessage({ a, marks, onChange }: { a: Message; /** Ce que deviennent les repères. */ marks: string; onChange(a: Message): void }) {
  const id = useId();
  const own = useMessageTemplates().data ?? [];
  const body = useRef<HTMLTextAreaElement>(null);
  const [tooLong, setTooLong] = useState(false);
  const start = (key: string) => {
    const t = key.startsWith(OWN) ? own.find((x) => x.id === key.slice(OWN.length)) : STANDARD_COMMUNICATIONS.find((x) => x.key === key);
    if (!t) return;
    // Un texte coupé passerait pour entier : il n'est pas repris.
    const fits = t.subject.length <= FLOW_TITLE_MAX && t.body.length <= FLOW_MESSAGE_MAX;
    setTooLong(!fits);
    if (fits) onChange({ ...a, subject: t.subject, body: t.body });
  };
  const insert = (name: string) => {
    const el = body.current;
    const at = el?.selectionStart ?? a.body.length;
    onChange({ ...a, body: `${a.body.slice(0, at)}{{${name}}}${a.body.slice(el?.selectionEnd ?? at)}`.slice(0, FLOW_MESSAGE_MAX) });
    el?.focus();
  };
  return (
    <>
      <FormField label="Partir d’un modèle" htmlFor={`${id}-start`} error={tooLong ? 'Ce modèle est trop long pour un automatisme.' : undefined}>
        <select id={`${id}-start`} value="" onChange={(e) => start(e.target.value)}>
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
      <FormField label="Objet" htmlFor={`${id}-subject`}>
        <input id={`${id}-subject`} type="text" value={a.subject} maxLength={FLOW_TITLE_MAX} onChange={(e) => onChange({ ...a, subject: e.target.value })} />
      </FormField>
      <FormField label="Texte du message" htmlFor={`${id}-body`} hint={marks}>
        <textarea id={`${id}-body`} ref={body} rows={7} value={a.body} maxLength={FLOW_MESSAGE_MAX} onChange={(e) => onChange({ ...a, body: e.target.value })} />
      </FormField>
      <FormField label="Insérer une valeur du projet" htmlFor={`${id}-value`} hint="Elle est remplie quand vous ouvrez le message.">
        <select id={`${id}-value`} value="" onChange={(e) => e.target.value && insert(e.target.value)}>
          <option value="">Choisir…</option>
          {COMMUNICATION_VARIABLES.map((v) => <option key={v.name} value={v.name} title={v.description}>{v.label}</option>)}
        </select>
      </FormField>
      <span className="small muted">Le message vous attend dans « Communications ». Il n’est jamais envoyé tout seul.</span>
    </>
  );
}
