/**
 * Modèles de messages de l'Espace de travail (D-624) : mail, Teams ou texte, écrits une fois et proposés dans l'onglet
 * « Communications » de chaque projet. Le projet en prend une copie ; changer le modèle ne change pas les messages déjà pris.
 */
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { COMMUNICATION_FORMAT_LABELS, COMMUNICATION_FORMATS, COMMUNICATION_VARIABLES, EXAMPLE_CONTEXT, renderCommunication, STANDARD_COMMUNICATIONS, type CommunicationFormat } from '../../../core/communications';
import type { MessageTemplate } from '../../../core/contracts/api/communications';
import { COMMUNICATION_BODY_MAX, COMMUNICATION_SUBJECT_MAX, COMMUNICATION_TITLE_MAX } from '../../../core/contracts/api/communications';
import { call } from '../../api/client';
import { useInTeam, useMessageTemplates } from '../../components/message-templates';
import { askConfirm } from '../../components/confirm-dialog';
import { formatDateTime } from '../../components/dates';
import { confirmLeaveGuards, useDirtyGuard } from '../../components/leave-guard';
import { Badge, Button, EmptyState, ErrorBanner, FormField, Modal, Spinner } from '../../components/ui';
import { DraftNotKept, ownCopy, useDraftCopy, WaitingDrafts, type DraftCopy } from '../../components/draft-copy';
import { UndoButtons } from '../../components/undo/UndoButtons';
import { tracked, trackChange, trackStep, type UndoStep } from '../../components/undo/undo-history';
import { useRunner } from '../../components/use-runner';
import { changeEnd, changedField, savedTitle, typedIn, type MessageText as Text } from './message-steps';

const ONLY_HERE = 'Sur cet ordinateur seulement';
const TO_TEAM = 'Proposer à l’équipe…';
/** Le geste ne se reprend pas : la fenêtre dit d'abord à qui le modèle part. */
const askShare = (title: string) =>
  askConfirm({ title: 'Proposer ce modèle à l’équipe ?', message: `« ${title} » sera proposé à toute l’équipe, dans tous ses projets. Ses changements partiront aussi. Un administrateur pourra l’archiver.`, confirmLabel: 'Proposer à l’équipe', cancelLabel: 'Garder pour moi', danger: false });

const EMPTY = 'vide';

/** Objet tel qu'on le lit : « {{projet}} » devient « [Projet] ». */
export const readable = (text: string) => text.replace(/\{\{\s*([a-z_]+)\s*\}\}/g, (whole, name: string) => { const v = COMMUNICATION_VARIABLES.find((x) => x.name === name); return v ? `[${v.label}]` : whole; });

export function CreateMessageDialog({ onClose, onCreated }: { onClose: () => void; onCreated: (t: MessageTemplate) => void }) {
  const [title, setTitle] = useState('');
  const [starter, setStarter] = useState(EMPTY);
  const { run, error, busy } = useRunner({ once: true });
  const inTeam = useInTeam();
  const standard = STANDARD_COMMUNICATIONS.find((s) => s.key === starter);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const made = await run(() => call('communications.createTemplate', { title: title.trim(), subject: standard?.subject ?? '', body: standard?.body ?? '' }), 'Modèle créé');
    if (made) onCreated(made);
  };
  return (
    <Modal
      title="Créer un modèle de message"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" type="submit" form="message-new" disabled={busy || !title.trim()}>Créer et écrire</Button>
        </>
      }
    >
      <ErrorBanner error={error} />
      <form id="message-new" onSubmit={submit}>
        <FormField label="Nom du modèle" htmlFor="message-new-name" required>
          <input id="message-new-name" value={title} maxLength={COMMUNICATION_TITLE_MAX} onChange={(e) => setTitle(e.target.value)} />
        </FormField>
        <FormField label="Point de départ" htmlFor="message-new-starter" hint={standard?.purpose}>
          <select id="message-new-starter" value={starter} onChange={(e) => setStarter(e.target.value)}>
            <option value={EMPTY}>Message vide</option>
            <optgroup label="Exemples fournis">
              {STANDARD_COMMUNICATIONS.map((s) => <option key={s.key} value={s.key}>{s.title}</option>)}
            </optgroup>
          </select>
        </FormField>
        <p className="muted small">Le modèle sera proposé dans l’onglet « Communications » de chaque projet.{inTeam && ' Il reste sur cet ordinateur tant que vous ne le proposez pas à l’équipe.'}</p>
      </form>
    </Modal>
  );
}

export function MessageTemplatesList({ onOpen }: { onOpen: (t: MessageTemplate) => void }) {
  const [archived, setArchived] = useState(false);
  const list = useMessageTemplates(archived);
  const { run, error, busy } = useRunner();
  const inTeam = useInTeam();
  const rows = list.data ?? [];
  // Le bouton « Proposer » disparaît avec son geste : le focus passe à l'autre bouton de la ligne.
  const [proposed, setProposed] = useState<string | null>(null);
  const line = useRef<HTMLLIElement>(null);
  const isGone = rows.some((t) => t.id === proposed && t.shared);
  useEffect(() => {
    if (!isGone || busy) return;
    if (document.activeElement === document.body) line.current?.querySelector<HTMLElement>(':scope > button:last-of-type')?.focus();
    setProposed(null);
  }, [isGone, busy]);
  return (
    <section aria-label="Modèles de messages" data-testid="message-templates">
      <ErrorBanner error={list.error ?? error} />
      {!list.data && list.loading && <Spinner />}
      {list.data && rows.length === 0 && <EmptyState title="Aucun modèle de message">Choisissez « Message » ci-dessus pour écrire le premier.</EmptyState>}
      {rows.length > 0 && (
        <ul className="documents-rows message-rows">
          {rows.map((t) => (
            <li key={t.id} ref={t.id === proposed ? line : undefined} data-message={t.title}>
              <button type="button" className="documents-row" onClick={() => onOpen(t)} disabled={t.archived}>
                <span className="documents-row-title">{t.title} {t.archived && <Badge tone="muted">Archivé</Badge>} {inTeam && !t.shared && <Badge tone="neutral">{ONLY_HERE}</Badge>}</span>
                <span className="documents-row-meta small">{t.subject ? `Objet : ${readable(t.subject)}` : 'Sans objet'} · modifié le {formatDateTime(t.updatedAt)}, {t.updatedBy}</span>
              </button>
              {inTeam && !t.shared && !t.archived && (
                <Button size="sm" disabled={busy} aria-label={`Proposer ${t.title} à l’équipe…`} onClick={() => void askShare(t.title).then((yes) => (yes ? run(() => call('communications.shareTemplate', { id: t.id }).then(() => setProposed(t.id)), 'Modèle proposé à l’équipe') : null))}>
                  {TO_TEAM}
                </Button>
              )}
              <Button size="sm" disabled={busy} aria-label={`${t.archived ? 'Restaurer' : 'Archiver'} ${t.title}`} onClick={() => void run(() => call('communications.archiveTemplate', { id: t.id, archived: !t.archived }), t.archived ? 'Modèle restauré' : 'Modèle archivé')}>
                {t.archived ? 'Restaurer' : 'Archiver'}
              </Button>
            </li>
          ))}
        </ul>
      )}
      <label className="checkbox small">
        <input type="checkbox" checked={archived} onChange={(e) => setArchived(e.target.checked)} /> Afficher les modèles archivés
      </label>
    </section>
  );
}

/** Texte gardé pendant l'écriture (D-673), ou `null` s'il ne se lit pas. */
export function resumedMessage(copy: Pick<DraftCopy, 'content'>): Text | null {
  try {
    const kept = JSON.parse(copy.content) as Partial<Text> | null;
    if (typeof kept?.title !== 'string' || typeof kept.subject !== 'string' || typeof kept.body !== 'string') return null;
    return { title: kept.title, subject: kept.subject, body: kept.body };
  } catch {
    return null;
  }
}

export function MessageTemplateEditor({ template, onClose }: { template: MessageTemplate; onClose: () => void }) {
  const [saved, setSaved] = useState(template);
  const [trace, setTrace] = useState(() => tracked<Text>({ title: template.title, subject: template.subject, body: template.body }));
  const draft = trace.now;
  /** `isTyped` : une frappe suivie dans le même champ ne fait qu'une étape. */
  const edit = (field: keyof Text, value: string, isTyped = true) => {
    const at = Date.now();
    setTrace((t) => trackChange(t, { ...t.now, [field]: value }, isTyped ? typedIn(field, value) : null, at));
  };
  const [format, setFormat] = useState<CommunicationFormat>('mail');
  const inTeam = useInTeam();
  const { run, error, busy } = useRunner();
  /** Dernier enregistrement avant de fermer : rien ne s'écrit pendant ce temps, ce serait perdu. */
  const [ending, setEnding] = useState(false);
  const dirty = draft.title !== saved.title || draft.subject !== saved.subject || draft.body !== saved.body;
  const latest = useRef({ draft, saved, dirty });
  latest.current = { draft, saved, dirty };
  const copy = useDraftCopy({ kind: 'message', subjectId: saved.id, baseVersion: saved.rev, dirty, stamp: draft, read: () => JSON.stringify(latest.current.draft) });
  const [refused, setRefused] = useState(false);
  const resume = (kept: DraftCopy) => {
    const text = resumedMessage(kept);
    setRefused(!text);
    if (!text) return;
    copy.adopt(kept.id);
    setTrace(tracked(text));
  };
  const save = async (): Promise<boolean> => {
    const { draft: sent, saved: base } = latest.current;
    const done = await run(() => call('communications.updateTemplate', { id: base.id, ...sent, rev: base.rev }), 'Modèle enregistré');
    if (!done) return false;
    setSaved(done);
    // Les espaces autour du nom sont retirés par le service ; ce qui s'est tapé pendant l'envoi reste.
    setTrace((t) => savedTitle(t, sent.title, done.title));
    return true;
  };
  useDirtyGuard(dirty, save, 'save');
  const quick = useRef(save);
  quick.current = save;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.repeat || e.key.toLowerCase() !== 's' || document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (latest.current.dirty) void quick.current();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  /* Une valeur se pose dans l'objet ou dans le corps, selon le dernier champ touché. */
  const subject = useRef<HTMLInputElement>(null);
  const body = useRef<HTMLTextAreaElement>(null);
  const title = useRef<HTMLInputElement>(null);
  const [into, setInto] = useState<'subject' | 'body'>('body');
  const put = (where: 'subject' | 'body', change: (value: string, from: number, to: number) => { value: string; at: number }) => {
    const el = where === 'subject' ? subject.current : body.current;
    if (!el) return;
    const next = change(draft[where], el.selectionStart ?? draft[where].length, el.selectionEnd ?? draft[where].length);
    edit(where, next.value, false);
    window.setTimeout(() => {
      el.focus();
      el.setSelectionRange(next.at, next.at);
    }, 0);
  };
  const insert = (text: string) => put(into, (v, from, to) => ({ value: v.slice(0, from) + text + v.slice(to), at: from + text.length }));
  /** Met « ## » ou « - » devant chaque ligne choisie, ou l'enlève si toutes l'ont déjà. */
  const mark = (sign: string) =>
    put('body', (v, from, to) => {
      const start = v.lastIndexOf('\n', from - 1) + 1;
      const end = v.indexOf('\n', to) < 0 ? v.length : v.indexOf('\n', to);
      const lines = v.slice(start, end).split('\n');
      const all = lines.every((l) => l.startsWith(sign));
      const text = lines.map((l) => (all ? l.slice(sign.length) : l.startsWith(sign) ? l : sign + l)).join('\n');
      return { value: v.slice(0, start) + text + v.slice(end), at: start + text.length };
    });
  const step = (kind: UndoStep) => {
    const next = trackStep(trace, kind);
    const field = changedField(draft, next.now);
    setTrace(next);
    const writes = [title, subject, body].some((f) => f.current === document.activeElement);
    const el = field && { title, subject, body }[field].current;
    if (!field || !el || !writes) return;
    // Au clavier, le curseur va là où le texte vient de changer, pas à la fin du message.
    const at = changeEnd(draft[field], next.now[field]);
    window.setTimeout(() => {
      el.focus();
      el.setSelectionRange(at, at);
    }, 0);
  };
  const shown = useMemo(() => renderCommunication(draft, EXAMPLE_CONTEXT, format), [draft, format]);
  const finish = async () => {
    setEnding(true);
    if (latest.current.dirty && !(await save())) return setEnding(false);
    copy.drop();
    onClose();
  };
  const back = async () => {
    if (dirty && !(await confirmLeaveGuards())) return;
    copy.drop();
    onClose();
  };

  return (
    <div className="page template-editor" data-testid="message-editor" {...ownCopy(copy)}>
      <header className="template-editor-head">
        <Button variant="ghost" onClick={() => void back()}>Retour aux modèles</Button>
        <h1>{saved.title}</h1>
        <span className="small muted" role="status">{dirty ? 'Modifications non enregistrées' : 'Tout est enregistré'}{inTeam && ` · ${saved.shared ? 'Toute l’équipe voit ce modèle' : ONLY_HERE}`}</span>
        <UndoButtons className="message-undo" history={trace.history} onStep={step} disabled={ending} fields="#message-title, #message-subject, #message-body" />
      </header>
      {refused && <ErrorBanner error={{ message: 'Ce brouillon ne peut pas être repris : il est abîmé. Le modèle n’a pas changé.' }} />}
      {/* Une saisie en cours n'est jamais remplacée : le brouillon attend qu'elle soit enregistrée. */}
      <WaitingDrafts kind="message" subjectId={saved.id} latestVersion={saved.rev} closed={dirty ? 'Enregistrez d’abord ce que vous écrivez.' : undefined} onResume={resume} />
      <div className="template-editor-body" inert={ending}>
        <div className="template-canvas message-canvas">
          <FormField label="Nom du modèle" htmlFor="message-title" required>
            <input id="message-title" ref={title} value={draft.title} maxLength={COMMUNICATION_TITLE_MAX} onChange={(e) => edit('title', e.target.value)} />
          </FormField>
          <FormField label="Objet" htmlFor="message-subject">
            <input id="message-subject" ref={subject} value={draft.subject} maxLength={COMMUNICATION_SUBJECT_MAX} onFocus={() => setInto('subject')} onChange={(e) => edit('subject', e.target.value)} />
          </FormField>
          <div className="message-marks" role="group" aria-label="Mise en forme du message">
            <Button size="sm" onClick={() => mark('## ')}>Intertitre</Button>
            <Button size="sm" onClick={() => mark('- ')}>Liste à puces</Button>
          </div>
          <FormField label="Message" htmlFor="message-body">
            <textarea id="message-body" ref={body} rows={14} value={draft.body} maxLength={COMMUNICATION_BODY_MAX} onFocus={() => setInto('body')} onChange={(e) => edit('body', e.target.value)} />
          </FormField>
          <section aria-labelledby="message-preview-title">
            <h2 id="message-preview-title">Aperçu, avec un projet imaginaire</h2>
            <div className="message-marks" role="group" aria-label="Format de l’aperçu">
              {COMMUNICATION_FORMATS.map((f) => (
                <Button key={f} size="sm" aria-pressed={f === format} onClick={() => setFormat(f)}>{COMMUNICATION_FORMAT_LABELS[f]}</Button>
              ))}
            </div>
            {shown.unknown.length > 0 && <p className="comm-missing small" role="note">Valeur inconnue : {shown.unknown.map((u) => `« ${u} »`).join(', ')}. Choisissez-la dans la liste à droite.</p>}
            <div className="comm-preview" data-testid="message-preview">
              {shown.html !== null ? (
                // HTML produit par le noyau : tout texte y est échappé, aucune balise active.
                <div dangerouslySetInnerHTML={{ __html: shown.html }} />
              ) : (
                <>
                  {format === 'mail' && shown.subject && <p className="comm-subject">Objet : {shown.subject}</p>}
                  <pre>{format === 'teams' ? shown.text : shown.body}</pre>
                </>
              )}
            </div>
          </section>
        </div>
        <div className="template-side">
          <aside className="template-data" aria-label="Insérer une donnée">
            <h2>Insérer une donnée</h2>
            <p className="small muted">Cliquez dans l’objet ou le message, puis sur la donnée. Elle sera remplie pour chaque projet.</p>
            <ul>
              {COMMUNICATION_VARIABLES.map((v) => (
                <li key={v.name}>
                  <button type="button" className="template-value" title={v.description} aria-label={`Placer : ${v.label}`} onMouseDown={(e) => e.preventDefault()} onClick={() => insert(`{{${v.name}}}`)}>
                    {v.label}
                  </button>
                </li>
              ))}
            </ul>
          </aside>
        </div>
      </div>
      <div className="native-save-bar">
        <div className="native-messages"><ErrorBanner error={error} /></div>
        <DraftNotKept copy={copy} />
        <Button data-shortcut="save" disabled={busy || !dirty || !draft.title.trim()} onClick={() => void save()}>Enregistrer</Button>
        <Button variant="primary" disabled={busy || !draft.title.trim()} onClick={() => void finish()}>{dirty ? 'Enregistrer et terminer' : 'Terminer'}</Button>
      </div>
    </div>
  );
}
