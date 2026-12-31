/**
 * Fenêtre « le même message à chacune de ces personnes » (D-1113), pour inviter et pour convoquer. Une personne, un message : les adresses ne se
 * voient pas entre elles. Rien ne part sans l'aperçu exact et l'accord ; l'écran appelant note l'envoi, personne par personne.
 */
import { useEffect, useId, useRef, useState } from 'react';
import { NO_ROUTE_MESSAGE, sendBlock, type SendRoute } from '../../../core/connectors/send-choice';
import { isAddress } from '../../../core/domain/mail-lines';
import { useQuery } from '../../api/hooks';
import { plural } from '../text';
import { Button, ErrorBanner, FormField, Modal, Spinner } from '../ui';
import { useRunner } from '../use-runner';
import type { SendInput } from './consent';
import { ExactPreview } from './ExactPreview';
import { loadSendRoutes, routesNotice } from './routes';
import { allTold, eachKey, nextBatch, previewEach, SEND_EACH_MAX, sendEach, targetsOf, type EachPerson, type EachPreview, type EachResult, type ListedPerson } from './send-each';
import './send-by-mail.css';

export interface SendEachProps {
  projectId: string;
  title: string;
  /** Une personne déjà prévenue, ou sans adresse, n'est pas cochée d'avance. */
  people: readonly ListedPerson[];
  subject: string;
  body: string;
  /** Moment à mettre dans l'agenda de chaque personne ; `null` : l'horaire ne se lit pas. */
  event: { start: string; end: string; timeZone: string; location: string } | null;
  /** Ce que deviennent les adresses saisies ici. */
  addressNote: string;
  onSent: (id: string, email: string) => Promise<void>;
  onClose: () => void;
}

const listed = (names: readonly string[]) => names.join(', ');

export function sendEachResult(r: EachResult): string {
  return [
    r.sent.length > 0 && `${plural(r.sent.length, 'message envoyé', 'messages envoyés')}.`,
    r.unsure.length > 0 && `Peut-être parti pour ${listed(r.unsure.flatMap((t) => t.names))} : le serveur n’a pas confirmé. Vérifiez avant de recommencer.`,
    ...r.failed.map((f) => `Pas envoyé à ${listed(f.target.names)} : ${f.error.message}`),
    r.left.length > 0 && `Envoi arrêté avant ${listed(r.left.flatMap((t) => t.names))}.`,
    r.unmarked.length > 0 && `Message parti, mais la date n’a pas pu être notée pour ${listed(r.unmarked.flatMap((t) => t.names))}.`,
  ]
    .filter(Boolean)
    .join(' ');
}

export function SendEach(props: SendEachProps) {
  const uid = useId();
  const routes = useQuery(() => loadSendRoutes(props.projectId), [props.projectId], routesNotice);
  const [chosen, setChosen] = useState('');
  const [on, setOn] = useState<ReadonlySet<string>>(() => nextBatch(props.people, new Map(), false));
  /** Personnes servies dans cette fenêtre, et ce qui s'en dit. */
  const [done, setDone] = useState<ReadonlyMap<string, string>>(new Map());
  /** Tout le monde était déjà prévenu : seulement alors, un bouton coche de nouveau ces personnes. */
  const [again] = useState(() => allTold(props.people));
  /** Décochées exprès : ni l'envoi suivant ni une adresse corrigée ne les cochent de nouveau. */
  const [refused, setRefused] = useState<ReadonlySet<string>>(new Set());
  /** Sans adresse à l'ouverture : à part, sans changer de place pendant la frappe. */
  const [without] = useState<ReadonlySet<string>>(() => new Set(props.people.filter((p) => !isAddress(p.email.trim())).map((p) => p.id)));
  const [emails, setEmails] = useState<Readonly<Record<string, string>>>({});
  const [subject, setSubject] = useState(props.subject);
  const [body, setBody] = useState(props.body);
  const [agenda, setAgenda] = useState(props.event !== null);
  const [preview, setPreview] = useState<EachPreview | null>(null);
  const [consent, setConsent] = useState(false);
  const [step, setStep] = useState(0);
  const [result, setResult] = useState<EachResult | null>(null);
  const { run, error, busy } = useRunner({ once: true });

  const keyOf = (r: SendRoute) => `${r.kind}:${r.accountId}`;
  const list = routes.data?.routes ?? null;
  const route = list?.find((r) => keyOf(r) === chosen) ?? list?.[0] ?? null;
  const emailOf = (p: EachPerson) => emails[p.id] ?? p.email;
  const people = props.people.map((p) => ({ ...p, email: emailOf(p).trim() }));
  const picked = people.filter((p) => on.has(p.id));
  const bad = picked.filter((p) => !isAddress(p.email));
  const targets = targetsOf(picked.filter((p) => isAddress(p.email)));
  const able = people.filter((p) => !done.has(p.id) && isAddress(p.email));
  const pool = able.filter((p) => (again || !p.note) && !refused.has(p.id));
  const batch = nextBatch(people, done, again, refused);
  const waiting = pool.filter((p) => !on.has(p.id)).length;
  const tick = (id: string, yes: boolean) => {
    const marked = (set: ReadonlySet<string>, add: boolean) => new Set(add ? [...set, id] : [...set].filter((x) => x !== id));
    setOn((o) => marked(o, yes));
    setRefused((r) => marked(r, !yes));
  };
  const write = (p: ListedPerson, email: string) => {
    // Écrire l'adresse d'une personne qui n'en avait pas, c'est vouloir la prévenir.
    if (without.has(p.id) && !p.note && !refused.has(p.id) && !isAddress(emailOf(p).trim()) && isAddress(email.trim())) tick(p.id, true);
    setEmails((m) => ({ ...m, [p.id]: email }));
  };
  const withEvent = agenda && props.event !== null && route?.kind === 'smtp';
  const parts = targets.map((target) => {
    // La fiche de la personne : effacée, elle emporte la trace de l'envoi ; renvoyé, le même rendez-vous est mis à jour dans son agenda.
    const base = { id: route?.accountId ?? '', to: [target.email], subject: subject.trim(), body, meetingId: target.ids[0]! };
    const what: SendInput =
      route?.kind === 'outlook'
        ? { kind: 'outlook', input: { ...base, projectId: props.projectId } }
        : { kind: 'smtp', input: { ...base, ...(withEvent ? { invitation: { start: props.event!.start, end: props.event!.end, timeZone: props.event!.timeZone, ...(props.event!.location ? { location: props.event!.location } : {}) } } : {}) } };
    return { target, what };
  });
  const key = eachKey(parts);
  const current = useRef(key);
  current.current = key;
  // Toute saisie changée vide l'aperçu et l'accord, pour de bon.
  useEffect(() => {
    setPreview((p) => (p && p.key !== key ? null : p));
    setConsent(false);
  }, [key]);
  const block =
    picked.length === 0
      ? able.length === 0 && done.size === 0
        ? 'Écrivez l’adresse d’au moins une personne.'
        : 'Cochez au moins une personne.'
      : bad.length > 0
        ? `Adresse à saisir ou à corriger : ${listed(bad.map((p) => p.name))}.`
        : targets.length > SEND_EACH_MAX
          ? `${SEND_EACH_MAX} personnes au plus par envoi : décochez-en ${targets.length - SEND_EACH_MAX}.`
          : sendBlock({ subject, body, pending: [] }, targets.slice(0, 1).map((t) => t.email));

  const look = () =>
    run(async () => {
      setResult(null);
      setPreview(null);
      setConsent(false);
      const next = await previewEach(parts);
      if (next.key === current.current) setPreview(next);
    });
  const send = () =>
    run(async () => {
      if (!preview || preview.key !== key || !consent) return;
      const r = await sendEach(preview, async (t) => {
        for (const id of t.ids) await props.onSent(id, t.email);
      }, setStep);
      setStep(0);
      setPreview(null);
      setConsent(false);
      setResult(r);
      const served = new Map([...r.sent.flatMap((t) => t.ids.map((id) => [id, 'envoyé'] as const)), ...r.unsure.flatMap((t) => t.ids.map((id) => [id, 'peut-être parti'] as const))]);
      setDone((d) => new Map([...d, ...served]));
      setOn((o) => new Set([...o].filter((id) => !served.has(id))));
    });

  const line = (p: ListedPerson) => {
    const note = done.get(p.id) ?? p.note;
    return (
      <li key={p.id} data-send-each={p.id}>
        <label className="checkbox">
          <input type="checkbox" checked={on.has(p.id)} onChange={(e) => tick(p.id, e.target.checked)} /> {p.name}
          {note && <span className="small muted"> ({note})</span>}
        </label>
        <input type="email" autoComplete="off" aria-label={`Adresse de ${p.name}`} placeholder="adresse de courriel" value={emailOf(p)} onChange={(e) => write(p, e.target.value)} />
      </li>
    );
  };
  const content = () => {
    if (routes.loading && !list) return <Spinner label="Lecture des messageries reliées…" />;
    if (routes.error && !list) return <ErrorBanner error={routes.error} title="Les messageries reliées n’ont pas pu être lues." />;
    if (!route) return <p role="status">{NO_ROUTE_MESSAGE}</p>;
    return (
      <>
        <p className="small">Chaque personne reçoit son propre message et ne voit pas les autres adresses. Rien ne part sans l’aperçu et votre accord.</p>
        <fieldset className="send-each-people" disabled={busy}>
          <legend>Personnes ({picked.length} sur {props.people.length})</legend>
          {props.people.length > 1 && (
            <div className="send-each-tools">
              {batch.size > 0 && (
                <Button size="sm" onClick={() => setOn(batch)}>
                  {batch.size === able.length ? 'Tout cocher' : `Cocher ${plural(batch.size, 'personne', 'personnes')}`}
                </Button>
              )}
              <Button size="sm" variant="ghost" disabled={on.size === 0} onClick={() => setOn(new Set())}>
                Tout décocher
              </Button>
              <span className="small muted" role="status" data-send-each-waiting="">
                {waiting > 0 && (targetsOf(pool).length > SEND_EACH_MAX || done.size > 0) && `${plural(waiting, 'personne reste', 'personnes restent')} pour l’envoi suivant (${SEND_EACH_MAX} au plus à la fois).`}
              </span>
            </div>
          )}
          {without.size < props.people.length && <ul>{props.people.filter((p) => !without.has(p.id)).map(line)}</ul>}
          {without.size > 0 && (
            <>
              <p className="small" id={`${uid}-without`}>
                <strong>Sans adresse de courriel ({without.size})</strong> : une personne se coche dès que son adresse est écrite.
              </p>
              <ul aria-labelledby={`${uid}-without`}>{props.people.filter((p) => without.has(p.id)).map(line)}</ul>
            </>
          )}
          <p className="small muted">{props.addressNote}</p>
        </fieldset>
        {list!.length > 1 ? (
          <FormField label="Envoyer par" htmlFor={`${uid}-route`}>
            <select id={`${uid}-route`} value={keyOf(route)} disabled={busy} onChange={(e) => setChosen(e.target.value)}>
              {list!.map((r) => (
                <option key={keyOf(r)} value={keyOf(r)}>
                  {r.label}
                </option>
              ))}
            </select>
          </FormField>
        ) : (
          <p className="small">Envoi par : {route.label}</p>
        )}
        <FormField label="Objet" htmlFor={`${uid}-subject`}>
          <input id={`${uid}-subject`} value={subject} disabled={busy} onChange={(e) => setSubject(e.target.value)} />
        </FormField>
        <FormField label="Texte" htmlFor={`${uid}-body`} hint="Le même pour tout le monde.">
          <textarea id={`${uid}-body`} rows={8} value={body} disabled={busy} onChange={(e) => setBody(e.target.value)} />
        </FormField>
        {props.event && route.kind === 'smtp' ? (
          <label className="send-mail-check">
            <input type="checkbox" checked={agenda} disabled={busy} onChange={(e) => setAgenda(e.target.checked)} /> Proposer le rendez-vous à l’agenda de chaque personne
          </label>
        ) : (
          <p className="small muted">{props.event ? 'Par Outlook, le message part sans rendez-vous d’agenda.' : 'Sans un seul jour, avec une heure de début et une heure de fin, le message part sans rendez-vous d’agenda.'}</p>
        )}
        {block && (
          <p className="small send-mail-block" role="note" data-send-mail-block>
            {block}
          </p>
        )}
        {preview && preview.key === key && preview.parts[0]?.state.shown && (
          <ExactPreview preview={preview.parts[0].state.shown} others={preview.parts.slice(1).map((p) => p.target.email)} consent={consent} busy={busy} onConsent={setConsent} onSend={() => void send()} />
        )}
        <p role="status" className="small" data-send-each-result>
          {step > 0 ? `Envoi ${step} sur ${targets.length}…` : result ? sendEachResult(result) : ''}
        </p>
        <ErrorBanner error={error} />
      </>
    );
  };
  return (
    <Modal
      title={props.title}
      // Fermer pendant l'envoi laisserait croire qu'il s'arrête.
      onClose={() => {
        if (step === 0) props.onClose();
      }}
      footer={
        <>
          <Button disabled={step > 0} onClick={props.onClose}>
            Fermer
          </Button>
          {route && (
            <Button variant="primary" disabled={busy || block !== null} onClick={() => void look()}>
              Voir le message exact
            </Button>
          )}
        </>
      }
    >
      {content()}
    </Modal>
  );
}
