/** Brouillon d'un modèle ouvert dans son éditeur (D-736) : nom et contenu, enregistrés ensemble ; rien n'est écrit avant « Enregistrer ». */
import { useEffect, useRef, useState } from 'react';
import type { AnyTemplate } from '../../../core/templates';
import { ApiError } from '../../api/client';
import { confirmLeaveGuards, useDirtyGuard } from '../leave-guard';
import { useRunner } from '../use-runner';
import { copyTitle, createTemplate, saveTemplate, type TemplateHead } from './template-gestures';

export interface TemplateDraft<C> {
  title: string;
  setTitle: (title: string) => void;
  content: C;
  setContent: (next: C | ((now: C) => C)) => void;
  /** Ce qui est enregistré. */
  saved: TemplateHead;
  isDirty: boolean;
  busy: boolean;
  canSave: boolean;
  error: ApiError | null;
  save: () => Promise<boolean>;
  saveCopy: () => Promise<void>;
  back: () => Promise<void>;
}

export function useTemplateDraft<C>({ template, content: first, ready, onClose, onCopied }: {
  template: TemplateHead;
  content: C;
  /** Contenu prêt à enregistrer, ou la phrase qui dit ce qui manque ; `clean` : le contenu tel qu'il sera relu. */
  ready: (content: C) => { template: AnyTemplate; clean: C } | { problem: string };
  onClose: () => void;
  onCopied: (id: string) => void;
}): TemplateDraft<C> {
  const [base, setBase] = useState(() => ({ head: template, content: first }));
  const [draft, setDraft] = useState(() => ({ title: template.title, content: first }));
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
    // Ce qui s'est tapé pendant l'envoi reste.
    setDraft((d) => ({ title: d.title === sent.title ? head.title : d.title, content: d.content === sent.content ? r.clean : d.content }));
    return true;
  };
  const saveCopy = async () => {
    const r = checked(draft.content);
    const made = r && (await run(() => createTemplate(copyTitle(draft.title), r.template), 'Copie enregistrée'));
    if (made) onCopied(made.id);
  };
  useDirtyGuard(isDirty, canSave ? save : undefined, 'save');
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
    setTitle: (title) => setDraft((d) => ({ ...d, title })),
    content: draft.content,
    setContent: (next) => setDraft((d) => ({ ...d, content: typeof next === 'function' ? (next as (now: C) => C)(d.content) : next })),
    saved: base.head,
    isDirty,
    busy,
    canSave,
    error,
    save,
    saveCopy,
    back: async () => {
      if (!isDirty || (await confirmLeaveGuards())) onClose();
    },
  };
}
