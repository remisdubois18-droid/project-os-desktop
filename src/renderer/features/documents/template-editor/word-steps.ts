/**
 * « Annuler » et « Rétablir » de la page, de l'allure, de l'en-tête et du pied d'un modèle Word (D-1161). Le texte a sa propre pile, dans
 * l'éditeur de page. Chaque réglage retient combien d'étapes de texte le précédaient : les deux piles se défont ainsi dans l'ordre des gestes.
 */
import { useMemo, useRef, useState, type MutableRefObject } from 'react';
import type { TemplateContent, TemplatePage, TemplateRunning } from '../../../../core/contracts/api/documents-template-editor';
import { jsonEqual } from '../../../../core/domain/canonical';
import type { PageEditorApi, PageSteps } from '../../../components/rich-editor/page/PageEditorCore';
import { typingSource } from '../../../components/undo/typing-source';
import { emptyHistory, tracked, trackChange, trackStep, type Depths, type Tracked, type UndoStep } from '../../../components/undo/undo-history';

export interface WordSettings {
  running: TemplateRunning | undefined;
  page: TemplatePage | null;
  aspect: TemplateContent['aspect'];
}
/** Réglages, et nombre d'étapes de texte au moment où ils ont été choisis. */
export interface PlacedSettings {
  value: WordSettings;
  at: number;
}

export function settingsChanged(t: Tracked<PlacedSettings>, value: WordSettings, at: number, source: unknown, time: number): Tracked<PlacedSettings> {
  if (jsonEqual(value, t.now.value)) return t;
  const next = trackChange(t, { value, at }, source, time);
  const { past } = next.history;
  // Une frappe revenue à son départ ne laisse pas d'étape, quel que soit le texte écrit avant elle.
  const start = past === t.history.past ? past.at(-1) : undefined;
  return start && jsonEqual(value, start.value) ? { now: start, history: { ...next.history, past: past.slice(0, -1), lastSource: null } } : next;
}

/** Vrai si le dernier geste à défaire, ou le prochain à remettre, est un réglage et non du texte. */
export function settingsTurn(t: Tracked<PlacedSettings>, step: UndoStep, textSteps: number): boolean {
  return step === 'undo' ? t.history.past.length > 0 && t.now.at >= textSteps : t.history.future.at(-1)?.at === textSteps;
}

/** Vrai si le fichier enregistré peut encore reprendre ces réglages : un en-tête écrit dans Word, une fois remplacé, n'y est plus. */
const edgesReturn = (x: WordSettings, saved: WordSettings): boolean => (['headerElsewhere', 'footerElsewhere'] as const).every((k) => x.running?.[k] === undefined || x.running[k] === saved.running?.[k]);
const lookReturns = (x: WordSettings, saved: WordSettings): boolean => jsonEqual(x.aspect ?? null, saved.aspect ?? null) || !!(x.aspect?.accent && x.aspect.second);

/**
 * Après un enregistrement : ce qui a été envoyé prend la forme relue du fichier, ce qui a changé depuis reste. La pile part si l'un de ses
 * états ne peut plus revenir : « Annuler » montrerait un en-tête que le fichier n'a plus.
 */
export function settingsSaved(t: Tracked<PlacedSettings>, sent: WordSettings, saved: WordSettings): Tracked<PlacedSettings> {
  const { value, at } = t.now;
  const mixed: WordSettings = {
    running: saved.running && value.running === sent.running ? saved.running : value.running,
    page: value.page === sent.page ? saved.page : value.page,
    aspect: value.aspect === sent.aspect ? saved.aspect : value.aspect,
  };
  const now = { value: { ...mixed, ...(edgesReturn(mixed, saved) ? {} : { running: saved.running }), ...(lookReturns(mixed, saved) ? {} : { aspect: saved.aspect }) }, at };
  const kept = [...t.history.past, ...t.history.future].every((x) => edgesReturn(x.value, saved) && lookReturns(x.value, saved));
  return { now, history: kept ? t.history : emptyHistory() };
}

export function useWordSettings(start: WordSettings, page: MutableRefObject<PageEditorApi | null>, held: boolean) {
  const [trace, setTrace] = useState(() => tracked<PlacedSettings>({ value: start, at: 0 }));
  const [text, setText] = useState({ undo: 0, redo: 0 });
  /** `held` : rien ne se défait (une image se prépare, l'éditeur se ferme). À jour entre deux dessins : le texte prévient pendant ses propres gestes. */
  const live = useRef({ trace, text, held });
  live.current.held = held;
  const put = (next: Tracked<PlacedSettings>) => {
    live.current.trace = next;
    setTrace(next);
  };
  const steps = useMemo<PageSteps>(() => ({
    step: (kind) => {
      const { trace: t, text: depth } = live.current;
      if (live.current.held) return true;
      if (!settingsTurn(t, kind, depth.undo)) return false;
      put(trackStep(t, kind));
      return true;
    },
    onText: (depth, stepped) => {
      const isNew = !stepped && depth.undo > live.current.text.undo;
      live.current.text = depth;
      setText(depth);
      // Du texte neuf : les réglages annulés ne se rétablissent plus.
      const { trace: t } = live.current;
      if (isNew && t.history.future.length > 0) put({ now: t.now, history: { ...t.history, future: [] } });
    },
  }), []);
  const history: Depths = { past: { length: trace.history.past.length + text.undo }, future: { length: trace.history.future.length + text.redo } };
  return {
    value: trace.now.value,
    history,
    steps,
    change: (part: Partial<WordSettings>) => {
      const { trace: t, text: depth } = live.current;
      const next = settingsChanged(t, { ...t.now.value, ...part }, depth.undo, typingSource(), Date.now());
      if (next === t) return;
      put(next);
      page.current?.newStep();
    },
    /** « Annuler » ou « Rétablir » : l'éditeur de page demande d'abord `steps`, puis défait son texte. */
    step: (kind: UndoStep) => {
      if (page.current) page.current[kind]();
      else steps.step(kind);
    },
    settle: (sent: WordSettings, saved: WordSettings) => put(settingsSaved(live.current.trace, sent, saved)),
  };
}
