/**
 * Test du micro avant la séance (mandat D-288, tranche r3-micro ; RD-1b, partie micro ; décision D-304 du propriétaire).
 *
 * Un bouton **Tester le micro** ouvre le micro pour 30 secondes au plus, **sans accord d'enregistrement** : rien n'est
 * enregistré ni écrit (`recordings.testMicrophone`, aucune ligne, aucun fichier, aucun événement) ; seul le niveau du son
 * est montré (barre, avec son état écrit : « Bon », « Faible », « Aucun son » ; règle unique `mic-level.ts`). Un voyant
 * dit que le micro est ouvert ; un compte à rebours dit l'arrêt automatique ; **Arrêter le test** le termine avant. Le
 * micro est libéré à l'arrêt, à l'échéance et au démontage du composant (pistes arrêtées, analyseur fermé, garde
 * désarmée). Refus dits en français : micro absent, refusé par le système, occupé ; capture en cours (indisponible).
 *
 * Réutilisable : le bloc « Avant la séance » (tranche r3-avant) placera `<MicrophoneTest meetingId disabledReason />`
 * tel quel. La logique est dans `createMicrophoneTest` (sans React, essayée avec de faux périphériques), l'affichage dans
 * `MicrophoneTestView` (pur).
 */
import { useEffect, useId, useRef, useState, useSyncExternalStore, type Ref } from 'react';
import { MICROPHONE_TEST_MAX_MS, type MicrophoneTestState } from '../../../core/contracts/api/recordings';
import { MIC_LEVEL_LABELS, MIC_LEVEL_SENTENCES, micLevelOf, micLevelPercent, rmsOf, type MicLevel } from '../../../core/recordings/mic-level';
import { call, toApiError } from '../../api/client';
import { plural } from '../../components/text';
import './microphone-test.css';

export type MicTestPhase = 'idle' | 'starting' | 'running' | 'ended';

export interface MicTestView {
  phase: MicTestPhase;
  /** Secondes avant l'arrêt automatique (pendant le test). */
  remaining: number;
  /** Niveau affiché (RMS tenu, de 0 à 1). */
  level: number;
  state: MicLevel;
  error: string | null;
  /** Annonce unique pour les lecteurs d'écran : début, puis fin du test (jamais le compte à rebours). */
  announce: string;
}

export const MIC_TEST_IDLE: MicTestView = { phase: 'idle', remaining: 0, level: 0, state: 'aucun son', error: null, announce: '' };

export const MIC_TEST_TEXTS = {
  button: 'Tester le micro',
  stop: 'Arrêter le test',
  hint: 'Rien n’est enregistré : seul le niveau du son est montré, 30 secondes au plus. Aucun accord n’est demandé pour un test.',
  indicator: 'Micro ouvert pour un test — rien n’est enregistré',
  started: 'Test du micro commencé : rien n’est enregistré. Il s’arrête seul au bout de 30 secondes.',
  ended: 'Test du micro terminé : le micro est libéré, rien n’a été enregistré.',
  expired: 'Test du micro terminé au bout de 30 secondes : le micro est libéré, rien n’a été enregistré.',
  trackEnded: 'Le micro s’est arrêté pendant le test (débranché ou coupé par le système) : le test est terminé.',
} as const;

/** Refus de repli, quand le système ne dit pas pourquoi. */
export const MIC_UNAVAILABLE = 'Le micro est indisponible sur ce poste : vérifiez qu’il est branché et autorisé, puis réessayez.';

/** Refus du micro par le système, dit en français (nom de l'erreur de `getUserMedia`). */
export function microphoneRefusal(e: unknown): string {
  const name = e && typeof e === 'object' && 'name' in e ? String((e as { name: unknown }).name) : '';
  if (name === 'NotAllowedError' || name === 'SecurityError' || name === 'PermissionDeniedError')
    return 'Le micro est refusé par le système : autorisez l’accès au micro pour Project OS dans les réglages de confidentialité, puis réessayez.';
  if (name === 'NotFoundError' || name === 'OverconstrainedError' || name === 'DevicesNotFoundError') return 'Aucun micro n’est branché ou reconnu sur ce poste.';
  if (name === 'NotReadableError' || name === 'TrackStartError' || name === 'AbortError') return 'Le micro ne répond pas ou est déjà utilisé par une autre application.';
  // Repli : une phrase fixe, jamais le message brut du navigateur (souvent en anglais).
  return MIC_UNAVAILABLE;
}

/**
 * État du test du micro pour toute la fenêtre (relance 1, R1) : un test est-il en cours (départ compris), depuis
 * n'importe quel `<MicrophoneTest>` (panneau Transcription, bloc « Avant la séance ») ? « Démarrer l'enregistrement » le lit
 * pour rester indisponible pendant un test, où qu'il soit lancé. Chaque contrôleur y tient sa propre entrée ; sa fin, son
 * échec et son démontage la retirent (le bouton n'est jamais laissé grisé).
 */
export interface MicTestStore {
  set(owner: object, active: boolean): void;
  isActive(): boolean;
  subscribe(listener: () => void): () => void;
}

export function createMicTestStore(): MicTestStore {
  const owners = new Set<object>();
  const listeners = new Set<() => void>();
  return {
    set(owner, active) {
      const had = owners.has(owner);
      if (active === had) return;
      if (active) owners.add(owner);
      else owners.delete(owner);
      for (const l of [...listeners]) l();
    },
    isActive: () => owners.size > 0,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/** Magasin de la fenêtre (un par interface). */
export const microphoneTestStore: MicTestStore = createMicTestStore();

/** Vrai pendant un test du micro lancé depuis n'importe quel composant de la fenêtre. */
export function useMicrophoneTestActive(store: MicTestStore = microphoneTestStore): boolean {
  // Même lecture au rendu statique (aucun rendu serveur dans l'application ; les essais d'écran en dépendent).
  return useSyncExternalStore(store.subscribe, store.isActive, store.isActive);
}

/** Raison dite près de « Démarrer l'enregistrement » pendant un test (une seule phrase, pour tous les emplacements). */
export const MIC_TEST_BLOCKS_CAPTURE = 'Arrêtez le test du micro avant de démarrer l’enregistrement.';

interface StreamLike {
  getTracks(): { stop(): void; addEventListener?(type: 'ended', fn: () => void): void }[];
}

export interface MicTestDeps {
  start(): Promise<MicrophoneTestState>;
  stop(testId: string): Promise<unknown>;
  getUserMedia(): Promise<StreamLike>;
  /** Analyseur du son : RMS du dernier bloc ; `close` le libère. Jamais relié à une sortie (rien n'est rejoué). */
  analyse(stream: StreamLike): { rms(): number; close(): void };
  now(): number;
  every(ms: number, fn: () => void): () => void;
  onChange(view: MicTestView): void;
  /** État de la fenêtre (par défaut : celui du module). */
  store?: MicTestStore;
}

/** Pas du rafraîchissement du niveau et du compte à rebours. */
export const MIC_TEST_TICK_MS = 100;
/** Retombée du niveau tenu à chaque pas (le niveau monte aussitôt, redescend doucement : lisible). */
const HOLD_DECAY = 0.85;

export interface MicTestController {
  start(): Promise<void>;
  stop(): Promise<void>;
  /** Démontage : micro libéré, sans annonce. */
  dispose(): void;
  view(): MicTestView;
}

export function createMicrophoneTest(deps: MicTestDeps): MicTestController {
  let view: MicTestView = MIC_TEST_IDLE;
  let disposed = false;
  const store = deps.store ?? microphoneTestStore;
  const owner = {};
  let live: { testId: string; stream: StreamLike; analyser: { rms(): number; close(): void }; untilMs: number; cancel: () => void; held: number } | null = null;
  const set = (next: Partial<MicTestView>) => {
    view = { ...view, ...next };
    // Départ et test en cours : actif pour toute la fenêtre ; fin, échec, démontage : rendu au repos.
    store.set(owner, !disposed && (view.phase === 'starting' || view.phase === 'running'));
    if (!disposed) deps.onChange(view);
  };
  /** Micro libéré : pistes arrêtées, analyseur fermé, minuterie retirée, garde désarmée (erreur de l'arrêt ignorée : l'échéance désarme). */
  const release = async (): Promise<boolean> => {
    const l = live;
    if (!l) return false;
    live = null;
    l.cancel();
    for (const t of l.stream.getTracks()) t.stop();
    l.analyser.close();
    await deps.stop(l.testId).catch(() => undefined);
    return true;
  };
  const finish = async (announce: string, error: string | null = null) => {
    if (await release()) set({ phase: 'ended', remaining: 0, level: 0, state: 'aucun son', announce, error });
  };
  const tick = () => {
    const l = live;
    if (!l) return;
    const left = l.untilMs - deps.now();
    if (left <= 0) {
      void finish(MIC_TEST_TEXTS.expired);
      return;
    }
    l.held = Math.max(rmsOf([l.analyser.rms()]), l.held * HOLD_DECAY);
    set({ remaining: Math.ceil(left / 1000), level: Math.min(1, l.held), state: micLevelOf(l.held) });
  };
  return {
    view: () => view,
    async start() {
      if (live || view.phase === 'starting' || disposed) return;
      set({ ...MIC_TEST_IDLE, phase: 'starting' });
      let started: MicrophoneTestState;
      try {
        started = await deps.start();
      } catch (e) {
        set({ phase: 'idle', error: toApiError(e).message });
        return;
      }
      if (disposed) {
        // Démonté pendant la réponse du service : le micro du système n'est jamais demandé.
        await deps.stop(started.testId).catch(() => undefined);
        return;
      }
      let stream: StreamLike;
      try {
        stream = await deps.getUserMedia();
      } catch (e) {
        await deps.stop(started.testId).catch(() => undefined);
        set({ phase: 'idle', error: microphoneRefusal(e) });
        return;
      }
      const t0 = deps.now();
      // Échéance : celle du service, jamais au-delà de 30 secondes après l'ouverture du micro ici.
      const untilMs = Math.min(Date.parse(started.until) || t0 + MICROPHONE_TEST_MAX_MS, t0 + MICROPHONE_TEST_MAX_MS);
      let analyser: { rms(): number; close(): void };
      try {
        analyser = deps.analyse(stream);
      } catch (e) {
        for (const t of stream.getTracks()) t.stop();
        await deps.stop(started.testId).catch(() => undefined);
        set({ phase: 'idle', error: microphoneRefusal(e) });
        return;
      }
      live = { testId: started.testId, stream, analyser, untilMs, cancel: () => undefined, held: 0 };
      if (disposed) {
        await release();
        return;
      }
      const mine = live;
      for (const t of stream.getTracks()) t.addEventListener?.('ended', () => { if (live === mine) void finish(MIC_TEST_TEXTS.ended, MIC_TEST_TEXTS.trackEnded); });
      mine.cancel = deps.every(MIC_TEST_TICK_MS, tick);
      set({ phase: 'running', remaining: Math.ceil((untilMs - t0) / 1000), announce: MIC_TEST_TEXTS.started, error: null });
    },
    stop: () => finish(MIC_TEST_TEXTS.ended),
    dispose() {
      disposed = true;
      store.set(owner, false);
      void release();
    },
  };
}

/** Analyseur réel (Web Audio) : source du flux → analyseur, sans sortie (le son n'est ni rejoué ni gardé). */
function webAudioAnalyser(stream: StreamLike): { rms(): number; close(): void } {
  const ctx = new AudioContext();
  const source = ctx.createMediaStreamSource(stream as MediaStream);
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 2048;
  source.connect(analyser);
  const buf = new Float32Array(analyser.fftSize);
  void ctx.resume().catch(() => undefined);
  return {
    rms: () => {
      analyser.getFloatTimeDomainData(buf);
      return rmsOf(buf);
    },
    close: () => {
      source.disconnect();
      void ctx.close().catch(() => undefined);
    },
  };
}

export interface MicrophoneTestViewProps {
  view: MicTestView;
  /** Raison d'indisponibilité dite près du bouton (capture en cours, projet clôturé, droit manquant), ou `null`. */
  disabledReason: string | null;
  onStart(): void;
  onStop(): void;
  startRef?: Ref<HTMLButtonElement>;
  stopRef?: Ref<HTMLButtonElement>;
}

export function MicrophoneTestView({ view, disabledReason, onStart, onStop, startRef, stopRef }: MicrophoneTestViewProps) {
  const running = view.phase === 'running';
  // Identifiants propres à chaque instance (r3-avant peut en placer une seconde sur le même écran).
  const uid = useId();
  const hintId = `${uid}-mic-test-hint`;
  const levelId = `${uid}-mic-test-level`;
  // Barre en dBFS, de −60 à 0 (`micLevelPercent`) : une voix normale remplit la barre à moitié ou plus.
  const percent = micLevelPercent(view.level);
  return (
    <div className="mic-test" data-mic-test={view.phase}>
      {!running && (
        <div className="mic-test-start">
          {/* Bouton natif (mêmes classes que `Button`) : il prend une référence pour rendre le focus. */}
          <button type="button" className="btn btn-secondary" ref={startRef} onClick={onStart} disabled={!!disabledReason || view.phase === 'starting'} aria-describedby={hintId}>
            {MIC_TEST_TEXTS.button}
          </button>
          <span id={hintId} className="small muted">
            {disabledReason ?? MIC_TEST_TEXTS.hint}
          </span>
        </div>
      )}
      {running && (
        <div className="mic-test-live">
          <p className="mic-test-indicator" data-mic-test-indicator>
            <span className="mic-test-dot" aria-hidden="true" />
            {MIC_TEST_TEXTS.indicator}
          </p>
          <div className="mic-test-level">
            <span id={levelId}>Niveau du son</span>
            <div
              className="mic-test-bar"
              role="meter"
              aria-labelledby={levelId}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={percent}
              aria-valuetext={MIC_LEVEL_LABELS[view.state]}
              data-mic-level-value={percent}
            >
              <span className={`mic-test-fill mic-test-fill-${view.state === 'aucun son' ? 'none' : view.state}`} style={{ width: `${percent}%` }} />
            </div>
            <strong data-mic-level={view.state}>{MIC_LEVEL_LABELS[view.state]}</strong>
          </div>
          <p className="small">{MIC_LEVEL_SENTENCES[view.state]}</p>
          <p className="small muted" data-mic-countdown={view.remaining}>
            Arrêt automatique dans {plural(view.remaining, 'seconde', 'secondes')}.
          </p>
          <button type="button" className="btn btn-secondary" ref={stopRef} onClick={onStop}>
            {MIC_TEST_TEXTS.stop}
          </button>
        </div>
      )}
      {view.error && (
        <p className="small mic-test-error" role="alert" data-mic-test-error>
          {view.error}
        </p>
      )}
      <p className="sr-only" aria-live="polite" data-mic-test-announce>
        {view.announce}
      </p>
    </div>
  );
}

/** Composant réutilisable (panneau Transcription ; bloc « Avant la séance » de r3-avant). */
export function MicrophoneTest({ meetingId, disabledReason }: { meetingId: string; disabledReason: string | null }) {
  const [view, setView] = useState<MicTestView>(MIC_TEST_IDLE);
  const ctl = useRef<MicTestController | null>(null);
  const startRef = useRef<HTMLButtonElement>(null);
  const stopRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const c = createMicrophoneTest({
      start: () => call('recordings.testMicrophone', { meetingId, action: 'start' }),
      stop: (testId) => call('recordings.testMicrophone', { meetingId, action: 'stop', testId }),
      getUserMedia: () => navigator.mediaDevices.getUserMedia({ audio: true, video: false }),
      analyse: webAudioAnalyser,
      now: () => Date.now(),
      every: (ms, fn) => {
        const h = setInterval(fn, ms);
        return () => clearInterval(h);
      },
      onChange: setView,
    });
    ctl.current = c;
    // Page rechargée ou fermée pendant le test : le démontage de React n'a pas lieu ; le micro est libéré ici aussi
    // (l'échéance de 30 secondes de la garde reste la borne si l'appel n'arrive pas).
    const onHide = () => c.dispose();
    window.addEventListener('pagehide', onHide);
    return () => {
      window.removeEventListener('pagehide', onHide);
      c.dispose();
      ctl.current = null;
      // Changement de réunion pendant un test : la vue revient au repos (le test de l'autre réunion est arrêté ci-dessus).
      setView(MIC_TEST_IDLE);
    };
  }, [meetingId]);
  // Clavier complet : quand le bouton qui avait le focus disparaît (début ou fin du test), le focus passe au bouton
  // qui le remplace, jamais ailleurs (aucun vol du focus si la personne est déjà dans un autre champ).
  const phase = view.phase;
  const previous = useRef<MicTestPhase>(phase);
  useEffect(() => {
    const before = previous.current;
    previous.current = phase;
    if (before === phase) return; // montage : aucun focus déplacé
    const lost = !document.activeElement || document.activeElement === document.body;
    if (!lost) return;
    if (phase === 'running') stopRef.current?.focus();
    else if (phase === 'ended' || (phase === 'idle' && before === 'starting')) startRef.current?.focus();
  }, [phase]);
  return <MicrophoneTestView view={view} disabledReason={disabledReason} onStart={() => void ctl.current?.start()} onStop={() => void ctl.current?.stop()} startRef={startRef} stopRef={stopRef} />;
}
