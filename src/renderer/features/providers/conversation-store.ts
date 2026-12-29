/**
 * Conversations avec l'assistant IA, gardées en mémoire hors des écrans : quitter une rubrique pendant ou après une réponse ne perd
 * ni les échanges, ni l'aperçu accepté, ni la demande en cours. Une conversation par portée (un projet, ou « Tous mes projets ») et
 * par connexion ; le texte tapé et la connexion choisie suivent la portée.
 *
 * Rien n'est écrit sur le disque ni dans le stockage de la page. Tout est oublié quand l'Espace de travail change ou se ferme ; une
 * conversation l'est aussi quand une de ses réponses est effacée (les aperçus suivants la citent). Une réponse qui arrive après ne
 * retrouve pas sa conversation : elle n'est montrée nulle part.
 */
import { useEffect, useRef, useSyncExternalStore } from 'react';
import type { AskInput, AskPreview, AskResult, AskSendInput, ProviderAnswer, ProviderConfig } from '../../../core/contracts/api/providers';
import { ASK_HISTORY_MAX, ASK_QUESTION_MAX, type AskTaskKey } from '../../../core/providers/ask';
import { localFirst } from '../../../core/providers/local-first';
import { onAssistantQuestion, takeAssistantQuestion } from '../../shell/menu/assistant-request';
import { call, onAppEvent, toApiError, type ApiError } from '../../api/client';

type ConversationInput = Extract<AskInput, { assistant: 'project' | 'portfolio' }>;

export interface Turn {
  key: number;
  question: string;
  /** Aperçu de ce qui est parti ; `null` pour une réponse gardée, reprise. */
  preview: AskPreview | null;
  /** `null` tant que la réponse n'est pas revenue. */
  result: AskResult | null;
  /** Changements proposés par une réponse gardée, reprise : ils se relisent par leurs identifiants. */
  proposalIds?: readonly string[];
}

export interface Conversation {
  /** Numéro : un envoi parti d'une conversation oubliée ne touche pas la suivante. 0 : pas encore commencée. */
  id: number;
  turns: readonly Turn[];
  /** Aperçu en attente de la confirmation, avec la demande qu'il décrit. */
  pending: { question: string; input: ConversationInput; preview: AskPreview } | null;
  /**
   * Ce que la personne a vu et accepté (connexion, destination, modèle, données) : tant que l'aperçu d'une question suivante dit la
   * même chose, elle part directement ; sinon l'aperçu est remontré.
   */
  approved: string | null;
  busy: boolean;
  error: ApiError | null;
  /** Numéro d'arrivée de la dernière réponse : l'écran affiché à ce moment-là y porte le focus. */
  arrived: number;
}

interface ScopeState {
  draft: string;
  configId: string;
  byConfig: Readonly<Record<string, Conversation>>;
}

const NOT_STARTED: Conversation = { id: 0, turns: [], pending: null, approved: null, busy: false, error: null, arrived: 0 };
const EMPTY: ScopeState = { draft: '', configId: '', byConfig: {} };

const scopes = new Map<string, ScopeState>();
/** Ce que la rubrique « Assistant IA » interroge : au retour, c'est la conversation quittée qui se montre. */
interface AskTarget {
  scope: 'all' | 'one';
  projectId: string;
}
const ALL: AskTarget = { scope: 'all', projectId: '' };
let target = ALL;
/** Dernière question recopiée depuis « Rechercher ou demander ». */
let copied = '';
const listeners = new Set<() => void>();
/** Dernier numéro donné (conversation, échange, arrivée) : jamais repris, même après un oubli. */
let last = 0;
let watching = false;

const scopeOf = (scope: string): ScopeState => scopes.get(scope) ?? EMPTY;
const tell = (): void => listeners.forEach((l) => l());

function subscribe(listener: () => void): () => void {
  if (!watching) {
    watching = true;
    onAppEvent('workspace.changed', () => {
      scopes.clear();
      target = ALL;
      copied = '';
      tell();
    });
    onAppEvent('data.changed', (notices) => {
      if (notices.some((n) => n.entityKind === 'provider')) dropWaitingPreviews();
    });
  }
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

function change(scope: string, patch: Partial<ScopeState>): void {
  scopes.set(scope, { ...scopeOf(scope), ...patch });
  tell();
}

/** Choix « Tous mes projets » ou « Un projet » de la rubrique, gardé comme les conversations. */
export function useAskTarget(): [AskTarget, (patch: Partial<AskTarget>) => void] {
  const read = () => target;
  return [
    useSyncExternalStore(subscribe, read, read),
    (patch) => {
      target = { ...target, ...patch };
      tell();
    },
  ];
}

/**
 * S8 (D-444) : question écrite dans « Rechercher ou demander », avant l'affichage de la rubrique ou pendant. Elle est recopiée en entier
 * pour « Tous mes projets », et cette conversation s'affiche ; rien ne part seul. Un texte tapé par la personne est gardé à la suite ; une
 * question recopiée de même et laissée telle quelle est remplacée.
 */
export function useAssistantQuestion(): void {
  useEffect(() => {
    const receive = (question: string) => {
      target = { ...target, scope: 'all' };
      const { draft } = scopeOf('portfolio');
      writeDraft('portfolio', draft.trim() && draft !== copied && draft !== question ? `${question}\n\n${draft}` : question);
      copied = question;
    };
    const asked = takeAssistantQuestion();
    if (asked !== null) receive(asked);
    return onAssistantQuestion(receive);
  }, []);
}

/** Texte du champ de la question d'une portée. */
export const writeDraft = (scope: string, draft: string): void => change(scope, { draft });

/** D'où un geste est parti ; sa suite ne s'écrit que si cette conversation existe toujours. */
interface Place {
  scope: string;
  configId: string;
  id: number;
}

const at = ({ scope, configId, id }: Place): Conversation | null => {
  const c = scopeOf(scope).byConfig[configId];
  return c?.id === id ? c : null;
};

function update(place: Place, patch: Partial<Conversation>): void {
  const c = at(place);
  if (c) change(place.scope, { byConfig: { ...scopeOf(place.scope).byConfig, [place.configId]: { ...c, ...patch } } });
}

/** Commence une conversation à la place de celle de cette connexion. */
function start(scope: string, configId: string, from: Partial<Conversation> = {}): Place {
  const id = ++last;
  change(scope, { byConfig: { ...scopeOf(scope).byConfig, [configId]: { ...NOT_STARTED, ...from, id } } });
  return { scope, configId, id };
}

/** Un geste à la fois par conversation : la garde est posée avant tout rendu, un double clic ne part qu'une fois. */
async function gesture(scope: string, configId: string, fn: (place: Place) => Promise<void>): Promise<void> {
  const c = scopeOf(scope).byConfig[configId];
  if (c?.busy) return;
  const place = c ? { scope, configId, id: c.id } : start(scope, configId);
  update(place, { busy: true, error: null });
  try {
    await fn(place);
  } catch (e) {
    update(place, { error: toApiError(e) });
  } finally {
    update(place, { busy: false });
  }
}

/** Question restée sans réponse : elle revient dans le champ. Un texte tapé entre-temps n'est jamais écrasé. */
function giveBack(scope: string, question: string, stillShown: boolean): void {
  const { draft } = scopeOf(scope);
  if (!draft.trim()) writeDraft(scope, question);
  // L'échange a disparu de l'écran : la question précède ce qui a été tapé, sinon elle serait perdue.
  else if (!stillShown) writeDraft(scope, `${question}\n\n${draft}`);
}

/** Réglage de l'IA ou connexion modifiés : un aperçu qui attend ne dit plus ce qui partirait. Il s'en va, sa question revient dans le champ. */
function dropWaitingPreviews(): void {
  for (const [scope, s] of [...scopes])
    for (const [configId, c] of Object.entries(s.byConfig)) {
      if (!c.pending) continue;
      update({ scope, configId, id: c.id }, { pending: null });
      giveBack(scope, c.pending.question, true);
    }
}

/** Envoi d'une demande dont l'aperçu vient d'être fait (jamais sans aperçu : l'empreinte l'exige). */
async function send(place: Place, question: string, input: ConversationInput, preview: AskPreview): Promise<void> {
  const before = at(place);
  if (!before) return;
  const key = ++last;
  update(place, { pending: null, turns: [...before.turns, { key, question, preview, result: null }] });
  if (scopeOf(place.scope).draft.trim() === question) writeDraft(place.scope, '');
  let result: AskResult;
  try {
    result = await call('providers.ask', { ...input, fingerprint: preview.fingerprint } as AskSendInput);
  } catch (e) {
    // Refus avant tout envoi (aperçu périmé, accord retiré…) : le tour disparaît, la question revient dans le champ.
    const now = at(place);
    if (now) {
      update(place, { turns: now.turns.filter((t) => t.key !== key) });
      giveBack(place.scope, question, false);
    }
    throw e;
  } finally {
    askEnded.forEach((l) => l());
  }
  const now = at(place);
  if (!now) return;
  update(place, { turns: now.turns.map((t) => (t.key === key ? { ...t, result } : t)), approved: previewSignature(preview), arrived: ++last });
  if (!result.answer) giveBack(place.scope, question, true);
}

const askEnded = new Set<() => void>();
/** Une question n'écrit rien au Journal : ce qui en dépend (réponses gardées, consommation) se relit à la fin de toute demande. */
export function useAskEnded(reload: () => void): void {
  useEffect(() => {
    askEnded.add(reload);
    return () => void askEnded.delete(reload);
  }, [reload]);
}

const holds = (c: Conversation, answer: ProviderAnswer): boolean => c.turns.some((t) => t.result?.run.id === answer.runId);

/** Efface une réponse gardée, et oublie les conversations qui la montrent. */
export async function eraseAnswer(answer: ProviderAnswer): Promise<void> {
  await call('providers.deleteAnswer', { id: answer.id });
  for (const [scope, s] of [...scopes]) change(scope, { byConfig: Object.fromEntries(Object.entries(s.byConfig).filter(([, c]) => !holds(c, answer))) });
}

/** Échanges précédents joints à une demande : les réponses reçues, du plus ancien au plus récent, bornés en nombre. */
export function conversationHistory(turns: readonly Turn[]): NonNullable<ConversationInput['history']> {
  return turns
    .filter((t) => t.result?.answer)
    .map((t) => {
      const { text, sources } = t.result!.answer!;
      const cited = sources.flatMap((s) => (s.verified && s.label ? [{ ref: s.ref, label: s.label }] : []));
      return { question: t.question, answer: text, ...(cited.length ? { sources: cited } : {}) };
    })
    .slice(-ASK_HISTORY_MAX);
}

/** Ce qui, dans un aperçu, a été accepté une fois pour la conversation : un changement redemande l'aperçu. */
export function previewSignature(p: AskPreview): string {
  const c = p.config;
  return JSON.stringify([c.id, c.destination, c.model, c.sendsOutside, p.dataKinds.map((k) => k.label), p.classes]);
}

/** Longueur comptée comme le serveur la compte (les espaces du début et de la fin ne partent pas). */
export const questionTooLong = (question: string): boolean => question.trim().length > ASK_QUESTION_MAX;

/**
 * Conversation d'une portée (identifiant d'un projet, ou `portfolio`) avec la connexion choisie. `inputFor` décrit la demande ; les échanges précédents y sont ajoutés ici.
 * `region` reçoit le focus quand une réponse arrive ou est reprise pendant que l'écran est affiché, jamais au retour sur l'écran.
 */
export function useConversation(scope: string, connections: readonly ProviderConfig[], inputFor: (configId: string, question: string, task: AskTaskKey) => ConversationInput) {
  const read = () => scopeOf(scope);
  const state = useSyncExternalStore(subscribe, read, read);
  const chosen = connections.find((c) => c.id === state.configId) ?? localFirst(connections);
  const configId = chosen?.id ?? '';
  const conversation = state.byConfig[configId] ?? NOT_STARTED;
  const { turns, pending, approved, busy, error, arrived } = conversation;

  const region = useRef<HTMLDivElement>(null);
  const seen = useRef(last);
  useEffect(() => {
    if (arrived <= seen.current) return;
    seen.current = arrived;
    region.current?.focus();
  }, [arrived]);

  return {
    chosen,
    turns,
    pending,
    /** Ce qui part n'est plus ce que l'aperçu accepté dans cette conversation disait. */
    changedSince: approved !== null && pending !== null && approved !== previewSignature(pending.preview),
    busy,
    error,
    region,
    draft: state.draft,
    setDraft: (draft: string) => writeDraft(scope, draft),
    choose: (id: string) => change(scope, { configId: id }),
    ask: (question: string, task: AskTaskKey) => {
      const text = question.trim();
      if (!chosen || !text || questionTooLong(text)) return;
      void gesture(scope, configId, async (place) => {
        const input = { ...inputFor(configId, text, task), ...(turns.length ? { history: conversationHistory(turns) } : {}) };
        const preview = await call('providers.askPreview', input);
        if (!preview.mustShow && at(place)?.approved === previewSignature(preview)) await send(place, text, input, preview);
        else update(place, { pending: { question: text, input, preview } });
      });
    },
    confirm: () => void (pending && gesture(scope, configId, (place) => send(place, pending.question, pending.input, pending.preview))),
    cancel: () => update({ scope, configId, id: conversation.id }, { pending: null }),
    restart: () => void start(scope, configId),
    /** Reprend une réponse gardée (D-582) : elle ouvre une nouvelle conversation, dont la première question remontre l'aperçu. */
    resume: (a: ProviderAnswer) => {
      if (!a.answer || a.question === null) return;
      const run = { id: a.runId, errorKind: null } as AskResult['run'];
      const result: AskResult = { run, answer: a.answer, error: null, warnings: a.warnings, proposals: [] };
      start(scope, configId, { turns: [{ key: ++last, question: a.question, preview: null, result, proposalIds: a.proposalIds }], arrived: ++last });
    },
    /** La conversation affichée montre cette réponse gardée. */
    shows: (a: ProviderAnswer) => holds(conversation, a),
  };
}
