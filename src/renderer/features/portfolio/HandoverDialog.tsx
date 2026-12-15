/**
 * Relève d'une personne indisponible (mandat D-288, tranche l4-5 ; S12-a à S12-d), ouverte depuis la charge partagée : « Relève… » sur la ligne de
 * la personne, ou « Relève d'une personne… » en tête pour une personne sans charge.
 *
 * 1. Actions ouvertes dont la personne est responsable, dans les projets actifs que le compte lit (règle unique du noyau, `handoverPlan`), cochées ;
 *    à part : actions où elle n'est citée que dans un autre champ « personne » (à revoir dans la fiche, non cochables), actions des projets clos,
 *    archivés ou copies (comptées), parts d'affectation (dites, jamais changées : Q17).
 * 2. Personne qui reprend : `PersonInput` et liste des personnes (`people.list`, droit lu sans trace) ; un nom hors de la liste est permis, mais
 *    signalé (`personOutsideUnit`) ; liste illisible : saisie libre, avec avertissement.
 * 3. « Réaffecter » (`reassignActions`) : contrôles de chaque projet avant toute écriture, puis écriture élément par élément sans arrêt au premier
 *    refus ; « N réaffectées, M refusées » et pourquoi ; « repris par … » sur chaque ligne écrite. Un seul « Annuler » défait le tout.
 * 4. « Préparer le message… » : un texte à copier par projet (`communications.copy` avec ce projet) ; rien n'est envoyé (Q7).
 */
import { useEffect, useRef, useState } from 'react';
import { handoverMessages, type HandoverMessage } from '../../../core/communications/handover-message';
import { toIsoDate } from '../../../core/domain/dates';
import {
  HANDOVER_INTRO,
  HANDOVER_NONE,
  partsText,
  candidatesLegend,
  closeText,
  reviewText,
  skippedText,
  takenOverText,
  type HandoverCandidate,
  type HandoverPlan,
} from '../../../core/resources/handover';
import { atomicWhy, call, undoNotSavedSentence, withBatch, type Atomic } from '../../api/client';
import { PersonInput } from '../../components/PersonInput';
import type { PersonChoice } from '../../components/people-context';
import { decisionFor } from '../../components/permissions';
import { Button, Modal, Spinner } from '../../components/ui';
import { readScreenScope } from '../projects/views/use-current-person';
import { failedText, LOAD_FAILED, partialText, loadHandover, loadPeopleNames, screenHandoverReads, type HandoverLoad } from './handover-load';
import { copyHandoverMessage, reassignActions, undoHandover, type HandoverCall, type HandoverUndo } from './handover-writes';
import { personOutsideUnit, reassignChoices } from './WorkloadScenarioDialog';
import './handover.css';

/** Ce que la fenêtre rend à la charge partagée après une relève (ou `null` après « Annuler ») : la ligne de la personne qui reprend le dit. */
export interface HandoverDone {
  from: string;
  to: string;
  written: HandoverCandidate[];
}

/** Relève faite et non annulée : elle se complète (même personne), jamais remplacée ; un seul « Annuler » la défait en entier. */
interface DoneState {
  plan: HandoverPlan;
  from: string;
  to: string;
  written: HandoverCandidate[];
  refused: { candidate: HandoverCandidate; why: string }[];
  undo: HandoverUndo | null;
}

/**
 * Relève complétée par une nouvelle écriture (par exemple une action refusée puis réaffectée) : actions écrites ajoutées, refus remplacés par
 * ceux de la nouvelle écriture, écritures ajoutées à la même annulation, actions du plan réunies (pour le message).
 */
export function mergeDone(prev: DoneState | null, next: DoneState): DoneState {
  if (!prev) return next;
  const steps = [...(prev.undo?.steps ?? []), ...(next.undo?.steps ?? [])];
  const labels = { ...(prev.undo?.labels ?? {}), ...(next.undo?.labels ?? {}) };
  const ids = new Set(prev.plan.candidates.map((c) => c.itemId));
  return {
    ...next,
    plan: { ...next.plan, candidates: [...prev.plan.candidates, ...next.plan.candidates.filter((c) => !ids.has(c.itemId))] },
    written: [...prev.written, ...next.written],
    refused: next.refused,
    undo: steps.length > 0 ? { steps, labels } : null,
  };
}

export const otherReplacement = (to: string): string =>
  `Rien n’est écrit : la relève par ${to} peut encore être annulée. Reprenez par ${to}, ou annulez d’abord cette relève.`;

/** Actions cochées après une relecture : toutes les actions à reprendre, sauf celles que la personne a décochées (C2). */
export function checkedAfterReload(candidates: readonly Pick<HandoverCandidate, 'itemId'>[], unchecked: ReadonlySet<string>): Set<string> {
  return new Set(candidates.map((c) => c.itemId).filter((id) => !unchecked.has(id)));
}

export const HANDOVER_PENDING = 'Une relève est en cours dans cette fenêtre : annulez-la ou fermez la fenêtre avant d’afficher une autre personne.';

export const PEOPLE_UNREAD = 'La liste des personnes ne se lit pas : saisie libre. Vérifiez le nom avant de réaffecter.';

/** Avertissement sous « Reprise par » : liste illisible, ou nom hors de la liste (permis, mais signalé). `null` sinon. */
export function replacementWarning(typed: string, focus: string, choices: readonly PersonChoice[], unread: boolean): string | null {
  if (unread) return PEOPLE_UNREAD;
  const out = personOutsideUnit(typed, focus, choices);
  return out === null ? null : `« ${out} » n’est pas dans la liste des personnes : la relève l’écrira tel quel. Vérifiez le nom ou ajoutez la personne à la liste.`;
}

const appCall = call as unknown as HandoverCall;
const decide = async (method: string, projectId: string) => ({ permission: (await decisionFor(method, projectId)).permission });

/** Compte rendu ligne à ligne : réaffectées (« repris par … »), refusées et pourquoi. */
export function HandoverOutcomeView({ to, written, refused }: { to: string; written: readonly HandoverCandidate[]; refused: readonly { candidate: HandoverCandidate; why: string }[] }) {
  return (
    <ul className="handover-outcome" data-handover="compte-rendu">
      {written.map((c) => (
        <li key={c.itemId} data-handover="repris" data-item-ref={c.ref}>
          {c.ref} {c.title} ({c.projectName}) : {takenOverText(to, 1)}
        </li>
      ))}
      {refused.map((x) => (
        <li key={x.candidate.itemId} data-handover="refusee" data-item-ref={x.candidate.ref}>
          <span className="handover-flag">Refusée</span> {x.candidate.ref} {x.candidate.title} ({x.candidate.projectName}) : refusée — {x.why}
        </li>
      ))}
    </ul>
  );
}

/** Actions à reprendre (cochées), à revoir, non proposées, parts gardées. */
function PlanView({
  plan,
  failed,
  partial,
  checked,
  onToggle,
  disabled,
}: {
  plan: HandoverPlan;
  failed: number;
  partial: number;
  checked: ReadonlySet<string>;
  onToggle: (id: string) => void;
  disabled: boolean;
}) {
  const skipped = skippedText(plan.skipped);
  const parts = partsText(plan.person, plan.parts);
  const unread = [failedText(failed), partialText(partial)].filter((t): t is string => t !== null).join(' ');
  return (
    <section data-handover="actions" aria-label={`Actions de ${plan.person}`}>
      {plan.candidates.length === 0 ? (
        <p className="muted" data-handover="aucune">
          {HANDOVER_NONE}
        </p>
      ) : (
        <fieldset className="handover-list">
          <legend>{candidatesLegend(plan.person, plan.candidates.length)}</legend>
          {plan.candidates.map((c) => (
            <label key={c.itemId} data-handover="candidate" data-item-ref={c.ref}>
              <input type="checkbox" checked={checked.has(c.itemId)} disabled={disabled} onChange={() => onToggle(c.itemId)} /> {c.ref} {c.title}{' '}
              <span className="muted small">({c.projectName})</span>
            </label>
          ))}
        </fieldset>
      )}
      {plan.review.length > 0 && (
        <div data-handover="a-revoir">
          <h4>À revoir dans la fiche</h4>
          <ul>
            {plan.review.map((r) => (
              <li key={r.itemId}>{reviewText(r, plan.person)}</li>
            ))}
          </ul>
        </div>
      )}
      {plan.close.length > 0 && (
        <ul className="muted small" data-handover="approchants">
          {closeText(plan.close).map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      )}
      {skipped && (
        <p className="muted small" data-handover="non-proposees">
          {skipped}
        </p>
      )}
      {parts && (
        <p className="muted small" data-handover="parts">
          {parts}
        </p>
      )}
      {unread !== '' && (
        <p className="muted small" data-handover="non-lus">
          {unread}
        </p>
      )}
    </section>
  );
}

/** Un message par projet : texte sélectionnable et « Copier » ; le résultat de la copie est dit. */
function MessagesView({ messages, copied, onCopy }: { messages: readonly HandoverMessage[]; copied: Record<string, { ok: boolean; text: string }>; onCopy: (m: HandoverMessage) => void }) {
  return (
    <section data-handover="messages" aria-label="Messages à copier">
      <p className="muted small">Un message par projet, à copier puis coller dans votre messagerie. Rien n’est envoyé ni enregistré.</p>
      {messages.map((m) => (
        <div key={m.projectId} className="handover-message" data-handover-message={m.projectName}>
          <label htmlFor={`handover-message-${m.projectId}`}>Message pour « {m.projectName} »</label>
          <textarea id={`handover-message-${m.projectId}`} readOnly rows={Math.min(14, m.text.split('\n').length + 1)} value={m.text} />
          <Button size="sm" onClick={() => onCopy(m)} aria-label={`Copier le message pour « ${m.projectName} »`}>
            Copier
          </Button>
          {copied[m.projectId] && (
            <p role="status" className={copied[m.projectId]!.ok ? 'small' : 'small handover-error'} data-handover="copie">
              {copied[m.projectId]!.text}
            </p>
          )}
        </div>
      ))}
    </section>
  );
}

export function HandoverDialog({ person, people, onClose, onDone }: { person: string | null; people: readonly string[]; onClose: () => void; onDone?: (d: HandoverDone | null) => void }) {
  const [typed, setTyped] = useState(person ?? '');
  const [focus, setFocus] = useState<string | null>(person);
  const [load, setLoad] = useState<HandoverLoad | null>(null);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [names, setNames] = useState<string[] | null | undefined>(undefined);
  const [to, setTo] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [done, setDone] = useState<DoneState | null>(null);
  const [messages, setMessages] = useState<HandoverMessage[] | null>(null);
  const [copied, setCopied] = useState<Record<string, { ok: boolean; text: string }>>({});
  const generation = useRef(0);
  // Actions décochées par la personne (C2) : gardées d'une relecture à l'autre, remises à zéro quand la personne choisie change.
  const unchecked = useRef<Set<string>>(new Set());
  // Génération des messages : « Annuler » ou une nouvelle écriture écarte un message préparé pour une relève qui n'est plus la même.
  const messageGeneration = useRef(0);

  const reload = async (who: string) => {
    const g = ++generation.current;
    setLoad(null);
    const r = await loadHandover(screenHandoverReads(), who);
    if (g !== generation.current) return;
    setLoad(r);
    // C2 : une action décochée par la personne ne se recoche jamais à une relecture (après « Réaffecter » ou « Annuler »).
    setChecked(checkedAfterReload(r.kind === 'ok' ? r.plan.candidates : [], unchecked.current));
  };
  useEffect(() => {
    void loadPeopleNames().then(setNames);
  }, []);
  useEffect(() => {
    if (focus !== null) void reload(focus);
  }, [focus]);

  // Personnes proposées : liste des personnes, sinon celles de la charge partagée ; jamais la personne indisponible.
  const choices = reassignChoices(names ?? people, focus ?? '');
  const warning = focus !== null && to.trim() !== '' ? replacementWarning(to, focus, choices, names === null) : null;
  const plan = load?.kind === 'ok' ? load.plan : null;
  const selected = plan ? plan.candidates.filter((c) => checked.has(c.itemId)) : [];

  const reassign = async () => {
    if (!plan || focus === null) return;
    if (done?.undo && to.trim() !== done.to) {
      setMessage(otherReplacement(done.to));
      return;
    }
    setBusy(true);
    setMessage(null);
    messageGeneration.current += 1;
    setMessages(null);
    setCopied({});
    const r = await reassignActions(appCall, decide, { from: focus, to, candidates: selected }, withBatch as unknown as Atomic<HandoverCall>);
    setBusy(false);
    setMessage(r.text);
    if (!r.ok) return;
    // Même personne qui reprend : la nouvelle écriture complète la relève (un seul « Annuler »). Une autre personne n'est acceptée qu'une fois la
    // relève annulée (`otherReplacement`) ou sans rien à annuler : aucune annulation n'est jamais perdue.
    const next: DoneState = { plan, from: focus, to: to.trim(), written: r.written, refused: r.refused, undo: r.undo };
    const merged = mergeDone(done?.undo ? done : null, next);
    setDone(merged);
    onDone?.(merged.written.length > 0 ? { from: focus, to: merged.to, written: merged.written } : null);
    void reload(focus);
  };
  const undo = async () => {
    if (!done?.undo || focus === null) return;
    setBusy(true);
    messageGeneration.current += 1;
    let u: Awaited<ReturnType<typeof undoHandover>>;
    try {
      // « Annuler » en un seul lot (DATA-01, D-351) : une coupure ne remet rien à moitié.
      const pending = done.undo;
      u = await withBatch((c) => undoHandover(c as unknown as HandoverCall, pending));
    } catch (e) {
      setBusy(false);
      setMessage(undoNotSavedSentence(atomicWhy(e)));
      return;
    }
    setBusy(false);
    setMessage(`Relève annulée. ${u.text}`);
    setDone(null);
    setMessages(null);
    onDone?.(null);
    void reload(focus);
  };
  const prepare = async () => {
    if (!done) return;
    const g = ++messageGeneration.current;
    const scope = await readScreenScope();
    if (g !== messageGeneration.current) return;
    setMessages(handoverMessages(done.plan, done.written.map((c) => c.itemId), { from: done.from, to: done.to, date: toIsoDate(new Date()), author: scope.me }));
  };
  const copy = async (m: HandoverMessage) => {
    const r = await copyHandoverMessage(appCall, m);
    setCopied((c) => ({ ...c, [m.projectId]: r }));
  };

  return (
    // « Fermer » (bouton, croix, Échap) inactif pendant l'écriture : « Annuler » n'est jamais perdu.
    <Modal
      title={focus ? `Relève de ${focus}` : 'Relève d’une personne'}
      onClose={() => {
        if (!busy) onClose();
      }}
      wide
      footer={
        <Button onClick={onClose} disabled={busy}>
          Fermer
        </Button>
      }
    >
      <div className="handover" data-handover="fenetre">
        <p className="muted small">{HANDOVER_INTRO}</p>
        {person === null && (
          <form
            className="handover-row"
            onSubmit={(e) => {
              e.preventDefault();
              const t = typed.trim();
              if (t) {
                setDone(null);
                setMessage(null);
                setMessages(null);
                unchecked.current = new Set();
                setFocus(t);
              }
            }}
          >
            <label htmlFor="handover-from">Personne indisponible</label>
            <PersonInput id="handover-from" value={typed} onChange={setTyped} choices={reassignChoices(names ?? people, '')} disabled={busy || done?.undo != null} />
            <Button type="submit" size="sm" disabled={busy || typed.trim() === '' || done?.undo != null}>
              Afficher ses actions
            </Button>
          </form>
        )}
        {person === null && done?.undo != null && (
          <p className="muted small" data-handover="en-cours">
            {HANDOVER_PENDING}
          </p>
        )}
        {focus !== null && load === null && <Spinner label="Lecture des projets…" />}
        {load?.kind === 'failed' && (
          <p role="alert" className="handover-error">
            {LOAD_FAILED}
          </p>
        )}
        {plan && (
          <PlanView
            plan={plan}
            failed={load?.kind === 'ok' ? load.failed : 0}
            partial={load?.kind === 'ok' ? load.partial : 0}
            checked={checked}
            disabled={busy}
            onToggle={(id) =>
              setChecked((s) => {
                const n = new Set(s);
                if (n.has(id)) {
                  n.delete(id);
                  unchecked.current.add(id);
                } else {
                  n.add(id);
                  unchecked.current.delete(id);
                }
                return n;
              })
            }
          />
        )}
        {plan && plan.candidates.length > 0 && focus !== null && (
          <div className="handover-row" data-handover="reprise">
            <label htmlFor="handover-to">Reprise par</label>
            <PersonInput id="handover-to" value={to} onChange={setTo} choices={choices} disabled={busy} />
            <Button onClick={() => void reassign()} disabled={busy || selected.length === 0 || to.trim() === ''}>
              Réaffecter
            </Button>
          </div>
        )}
        {warning && (
          <p className="handover-warning small" role="note" data-handover="hors-liste">
            {warning}
          </p>
        )}
        {busy && <Spinner label="Écriture…" />}
        {message && (
          <p role="status" data-handover="message">
            {message}
          </p>
        )}
        {done && (
          <>
            <HandoverOutcomeView to={done.to} written={done.written} refused={done.refused} />
            <div className="handover-row">
              {done.undo && (
                <Button onClick={() => void undo()} disabled={busy}>
                  Annuler
                </Button>
              )}
              {done.written.length > 0 && (
                <Button onClick={() => void prepare()} disabled={busy}>
                  Préparer le message…
                </Button>
              )}
            </div>
          </>
        )}
        {messages && <MessagesView messages={messages} copied={copied} onCopy={(m) => void copy(m)} />}
      </div>
    </Modal>
  );
}
