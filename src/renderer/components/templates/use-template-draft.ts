/** Brouillon d'un modèle ouvert dans son éditeur (D-736) : nom et contenu, enregistrés ensemble ; rien n'est écrit avant « Enregistrer ». */
import { useEffect, useRef, useState } from 'react';
import type { AnyTemplate, TemplateFamily } from '../../../core/templates';
import { ApiError } from '../../api/client';
import { SAME_AS_SAVED, useDraftCopy, type DraftCopy, type DraftCopyState, type DraftSubject } from '../draft-copy';
import { useDirtyGuard } from '../leave-guard';
import { typingSource } from '../undo/typing-source';
import { emptyHistory, tracked, trackChange, trackStep, type History, type UndoStep } from '../undo/undo-history';
import { useRunner } from '../use-runner';
import { copyTitle, createTemplate, saveTemplate, type TemplateHead } from './template-gestures';

export interface TemplateDraft<C> {
  title: string;
  setTitle: (title: string) => void;
  content: C;
  setContent: (next: C | ((now: C) => C)) => void;
  /** « Annuler » et « Rétablir », nom compris (D-1109) ; `null` si le contenu a déjà les siens. */
  undo: { history: History<unknown>; step: (step: UndoStep) => void } | null;
  /** Ce qui est enregistré. */
  saved: TemplateHead;
  isDirty: boolean;
  busy: boolean;
  canSave: boolean;
  error: ApiError | null;
  save: () => Promise<boolean>;
  saveCopy: () => Promise<void>;
  back: () => void;
  /** Copie tenue pendant l'écriture (D-1401), et sa reprise après un arrêt. */
  copy: DraftCopyState;
  copyOf: DraftSubject;
  resume: (kept: DraftCopy) => unknown;
}

const DAMAGED = 'Ce brouillon est abîmé. Le modèle enregistré n’a pas changé.';

function readKept<C>(copy: DraftCopy, like: C): { title: string; content: C } {
  try {
    const kept = JSON.parse(copy.content) as { title?: unknown; content?: unknown } | null;
    if (typeof kept?.title === 'string' && kept.content && typeof kept.content === typeof like) return kept as { title: string; content: C };
  } catch {
    /* Dit plus bas. */
  }
  throw new ApiError('VALIDATION', DAMAGED);
}

export function useTemplateDraft<C>({ family, template, content: first, ready, ownUndo = false, refit, onClose, onCopied }: {
  family: TemplateFamily;
  template: TemplateHead;
  content: C;
  /** Contenu prêt à enregistrer, ou la phrase qui dit ce qui manque ; `clean` : le contenu tel qu'il sera relu. */
  ready: (content: C) => { template: AnyTemplate; clean: C } | { problem: string };
  /** Le contenu défait lui-même ses gestes (la feuille d'une page). */
  ownUndo?: boolean;
  /** Ramène un brouillon repris à ce que l'écran sait montrer (la méthode a pu changer depuis). */
  refit?: (content: C) => C;
  onClose: () => void;
  onCopied: (id: string) => void;
}): TemplateDraft<C> {
  const [base, setBase] = useState(() => ({ head: template, content: first }));
  const [trace, setTrace] = useState(() => tracked({ title: template.title, content: first }));
  const draft = trace.now;
  const change = (next: (d: typeof draft) => typeof draft) => {
    const source = typingSource();
    const at = Date.now();
    setTrace((t) => (ownUndo ? { now: next(t.now), history: emptyHistory() } : trackChange(t, next(t.now), source, at)));
  };
  const { run, error, setError, busy } = useRunner({ once: true });
  const isDirty = draft.title !== base.head.title || draft.content !== base.content;
  const canSave = draft.title.trim() !== '';
  const latest = useRef({ draft, base, isDirty, canSave });
  latest.current = { draft, base, isDirty, canSave };

  const checked = (content: C) => {
    const r = ready(content);
    if (!('problem' in r)) return r;
    setError(new ApiError('VALIDATION', r.problem));
    return null;
  };
  const save = async (): Promise<boolean> => {
    const { draft: sent, base: from } = latest.current;
    const r = checked(sent.content);
    if (!r) return false;
    const head = await run(() => saveTemplate(from.head, sent.title.trim(), r.template), 'Modèle enregistré');
    if (!head) return false;
    setBase({ head: { id: head.id, title: head.title, rev: head.rev, shared: head.shared }, content: r.clean });
    // Ce qui s'est tapé pendant l'envoi reste ; ce qui s'annulait s'annule encore.
    const written = (d: typeof sent) => ({ title: d.title === sent.title ? head.title : d.title, content: d.content === sent.content ? r.clean : d.content });
    setTrace((t) => ({ now: written(t.now), history: { ...t.history, past: t.history.past.map(written), future: t.history.future.map(written) } }));
    return true;
  };
  const saveCopy = async () => {
    const r = checked(draft.content);
    const made = r && (await run(() => createTemplate(copyTitle(draft.title), r.template), 'Copie enregistrée'));
    if (!made) return;
    // Tout est dans la copie qui s'ouvre.
    copy.drop();
    onCopied(made.id);
  };
  const copyOf: DraftSubject = { kind: family === 'project' ? 'project-template' : 'work-template', subjectId: base.head.id };
  const copy = useDraftCopy({ ...copyOf, subjectId: base.head.id, baseVersion: base.head.rev, dirty: isDirty, stamp: draft, dropOnExit: true, read: () => JSON.stringify(latest.current.draft) });
  const resume = (from: DraftCopy): unknown => {
    const { title, content } = readKept(from, first);
    if (JSON.stringify({ title, content }) === JSON.stringify({ title: base.head.title, content: base.content })) return SAME_AS_SAVED;
    const back = { title, content: refit ? refit(content) : content };
    change(() => back);
    copy.adopt(from.id);
    return undefined;
  };
  useDirtyGuard(isDirty, canSave ? save : undefined, 'save', copy);
  const quick = useRef(save);
  quick.current = save;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.repeat || e.key.toLowerCase() !== 's' || document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (latest.current.isDirty && latest.current.canSave) void quick.current();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);
  return {
    title: draft.title,
    setTitle: (title) => change((d) => ({ ...d, title })),
    content: draft.content,
    setContent: (next) => change((d) => ({ ...d, content: typeof next === 'function' ? (next as (now: C) => C)(d.content) : next })),
    undo: ownUndo ? null : { history: trace.history, step: (step) => setTrace((t) => trackStep(t, step)) },
    saved: base.head,
    isDirty,
    busy,
    canSave,
    error,
    save,
    saveCopy,
    // Revenir à la liste change d'écran : la garde pose la question, une seule fois.
    back: onClose,
    copy,
    copyOf,
    resume,
  };
}
