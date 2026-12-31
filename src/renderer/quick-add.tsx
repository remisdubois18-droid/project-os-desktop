/**
 * Petite fenêtre d'ajout (D-747), ouverte par le raccourci devant n'importe quel logiciel. Page à part : elle n'importe pas `App` et n'a aucun
 * pont vers les données. Elle montre comment la phrase est comprise, l'envoie, et dit la réponse.
 */
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import './couches.css';
import '@fontsource-variable/inter/wght.css';
import './features/my-work/day-plan.css';
import './quick-add-window.css';
import { toIsoDate } from '../core/domain/dates';
import { parseQuickAdd } from '../core/domain/quick-add';
import { QUICK_TEXT_MAX, type FromQuickWindow, type QuickContextView, type ToQuickWindow } from '../core/ui/quick-window';
import { useMinute } from './components/use-minute';
import { needsProject } from './features/my-work/phrase';
import { QuickAddRead } from './features/my-work/QuickAddRead';

declare global {
  interface Window {
    quickAddWindow?: { onMessage(cb: (message: unknown) => void): void; send(message: FromQuickWindow): void };
  }
}
const send = (message: FromQuickWindow) => window.quickAddWindow?.send(message);

/** Temps de lire « ajouté » avant que la fenêtre se cache. */
const CLOSE_AFTER_MS = 1600;
/** Sans réponse, la tâche a pu être créée : on le dit au lieu d'inviter à recommencer. */
const ANSWER_WAIT_MS = 15_000;

type Said = { tone: 'ok' | 'error'; text: string } | null;

function QuickAddWindow() {
  const [known, setKnown] = useState<QuickContextView | null>(null);
  const [text, setText] = useState('');
  const [refused, setRefused] = useState<string[]>([]);
  const [said, setSaid] = useState<Said>(null);
  const [sent, setSent] = useState<number | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const seq = useRef(0);
  /** Dernière phrase envoyée : une réponse tardive ne vide pas un texte récrit depuis. */
  const asked = useRef('');
  /** « Non noté » affiché : la personne ferme elle-même, après avoir lu. */
  const toRead = useRef(false);
  const closing = useRef<number | undefined>(undefined);
  const state = useRef({ text, sent });
  state.current = { text, sent };

  const write = (next: string) => {
    toRead.current = false;
    window.clearTimeout(closing.current);
    setText(next);
    setSaid(null);
    // Un refus ne vaut que pour les mots encore écrits.
    setRefused((r) => r.filter((x) => next.includes(x)));
    send({ kind: 'text', text: next });
  };

  useEffect(() => {
    window.quickAddWindow?.onMessage((raw) => {
      const m = raw as ToQuickWindow;
      window.clearTimeout(closing.current);
      if (m.kind === 'show') {
        document.documentElement.dataset.theme = m.context.theme;
        document.documentElement.style.colorScheme = m.context.theme;
        if (m.context.textSize && m.context.textSize !== 'normale') document.documentElement.dataset.textSize = m.context.textSize;
        else delete document.documentElement.dataset.textSize;
        setKnown(m.context);
        toRead.current = false;
        // Un refus arrivé fenêtre cachée se lit encore, tant que la phrase n'a pas changé.
        setSaid((s) => (s?.tone === 'error' ? s : null));
        // Fenêtre refaite ou écran de l'application rechargé : chacun rend à l'autre la phrase en cours.
        const kept = state.current.text || m.context.draft;
        setText(kept);
        send({ kind: 'text', text: kept });
        input.current?.focus();
        return;
      }
      // Même après le délai d'attente : la tâche existe peut-être, il faut le dire.
      if (m.done.id !== seq.current) return;
      setSent(null);
      if (!m.done.ok) return setSaid({ tone: 'error', text: `Rien n’a été ajouté. ${m.done.why}` });
      const { missed } = m.done;
      const rewritten = state.current.text !== asked.current;
      if (!rewritten) {
        setText('');
        setRefused([]);
        send({ kind: 'text', text: '' });
      }
      setSaid({ tone: 'ok', text: [m.done.text, missed.length > 0 ? `Non noté : ${missed.join(', ')}.` : ''].filter(Boolean).join(' ') });
      toRead.current = missed.length > 0;
      if (missed.length === 0 && !rewritten) closing.current = window.setTimeout(() => send({ kind: 'close' }), CLOSE_AFTER_MS);
    });
    // Rien d'écrit : un clic ailleurs suffit à la fermer. Une phrase commencée reste devant.
    const away = () => {
      if (state.current.text.trim() === '' && state.current.sent === null && !toRead.current) send({ kind: 'close' });
    };
    window.addEventListener('blur', away);
    send({ kind: 'ready' });
    return () => window.removeEventListener('blur', away);
  }, []);

  useEffect(() => {
    if (sent === null) return;
    const t = window.setTimeout(() => {
      setSent(null);
      setSaid({ tone: 'error', text: 'Project OS n’a pas répondu. Regardez dans Project OS si la tâche y est avant de recommencer.' });
    }, ANSWER_WAIT_MS);
    return () => window.clearTimeout(t);
  }, [sent]);

  const today = known?.today ?? toIsoDate(new Date());
  const now = useMinute(text !== '');
  const read = parseQuickAdd(text, { today, now, projects: known?.projects ?? [], people: known?.people ?? [], refused });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!known || !read.title || sent !== null) return;
    // La raison est déjà écrite sous la phrase.
    if (needsProject(read)) return setSaid({ tone: 'error', text: 'Rien n’a été ajouté.' });
    const id = ++seq.current;
    asked.current = text;
    setSaid(null);
    setSent(id);
    send({ kind: 'add', id, text, refused });
  };
  return (
    <main className="quick-window" onKeyDown={(e) => { if (e.key === 'Escape') send({ kind: 'close' }); }}>
      <div className="quick-window-head">
        <h1>Ajouter une tâche</h1>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => send({ kind: 'close' })}>Fermer</button>
      </div>
      <form className="quick-add" onSubmit={submit}>
        <div className="quick-add-line">
          <input ref={input} type="text" autoFocus maxLength={QUICK_TEXT_MAX} autoComplete="off" readOnly={sent !== null} aria-label="Ajouter une tâche" aria-describedby="quick-window-read" placeholder="Appeler Paul demain à 14 h #projet" value={text} onChange={(e) => write(e.target.value)} />
          <button type="submit" className="btn btn-primary" disabled={!read.title || sent !== null}>Ajouter</button>
        </div>
        <QuickAddRead id="quick-window-read" text={text} read={read} today={today} onRefuse={(words) => { setRefused([...refused, words]); input.current?.focus(); }} />
      </form>
      <p role="status" className={`quick-window-said${said ? ` is-${said.tone}` : ' muted'}`}>{said?.text ?? (sent !== null ? 'Ajout en cours…' : 'Entrée : ajouter. Échap : fermer, sans perdre votre phrase.')}</p>
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<QuickAddWindow />);
