/**
 * Mise à l'abri de ce qui est en train d'être écrit, avant que l'espace se verrouille tout seul (FDP-04, D-465).
 *
 * L'ordre compte : relever les champs, quitter le champ actif (certains n'enregistrent qu'à la sortie), attendre les appels en
 * cours, enregistrer ce qui sait s'enregistrer (`LockChoice`), écrire les copies de secours des réunions, puis garder tout le reste
 * dans la base chiffrée (`ui.keepUnsaved`), une copie par fiche (V-13). Une saisie connue qu'on ne sait pas garder : réponse `failed`, l'espace
 * reste ouvert et l'écran le dit. Rien n'est créé ni envoyé à la place de la personne.
 *
 * Le même registre nourrit le filet commun (`typing-net.ts`, D-1400) : une copie toutes les quelques secondes, pour un arrêt brutal.
 */
import type { UnsavedAboutRef } from '../../core/contracts/api/ui';
import { call, onAppEvent, watchCalls } from '../api/client';
import { registerBeforeClose, registerSpaceExit, runWrites } from './before-close';
import { askLeaveForm, closeAccepted, guardsForLock, presenterRefusesLock, type DirtyGuard } from './leave-guard';
import { fieldAt, fieldsAround, nearGesture, trackedField } from './typing-fields';
import { isSelfSaving, nextRank, TypingLedger, type KeptField, type Sending, type Snapshot } from './typing-ledger';
import { byRecord, recordKey, TypingNet, typingNet } from './typing-net';
import { afterLeaveAnswer, leaveField, typingWatch } from './window-typing';

export type ShelterAnswer = 'ok' | 'busy' | 'failed';

/** Durée au plus de la mise à l'abri ; au-delà l'écran renonce et rend la main (avant le délai du processus principal). */
export const SHELTER_TIMEOUT_MS = 10_000;
/** Voile au plus : le processus principal répond toujours avant. */
const VEIL_MAX_MS = 40_000;
/** Attente au plus de la fin des appels en cours. */
const QUIET_WAIT_MS = 5000;
/** Au-delà de `SHELTER_TIMEOUT_MS`, pour retirer les copies devenues inutiles. */
const DROP_WAIT_MS = 2000;

/** Écran affiché, pour dire d'où vient la saisie et y revenir. */
export interface TypingPlace {
  name: string;
  route: Record<string, string> | null;
  projectId: string | null;
}

export interface ShelterSteps {
  ledger: TypingLedger;
  guards: () => DirtyGuard[];
  /** Écran qui interdit de fermer (urne d'un vote ouverte). */
  refuses: () => boolean;
  leaveField: () => void;
  /** Attend que l'écran soit au calme (rendu fait, plus d'appel en cours) ; faux s'il ne l'est pas à temps. */
  quiet: () => Promise<boolean>;
  flush: () => Promise<void>;
  /** Garde les saisies d'une même fiche (`null` : page sans fiche) ; rend la copie écrite. */
  keep: (fields: KeptField[], about: UnsavedAboutRef | null) => Promise<string>;
}

export interface Sheltered {
  answer: ShelterAnswer;
  /** Copies écrites, à retirer si l'espace finalement ne se verrouille pas ; une par fiche, vide s'il n'y a rien à garder. */
  copyIds: readonly string[];
  /** Vrai si un champ relevé a disparu de l'écran : la copie est alors la seule trace, elle reste. */
  onlyTrace: boolean;
  /** Saisies des copies. */
  keys: readonly object[];
}

const saves = (g: DirtyGuard): boolean => g.onLock === 'save';
const result = (answer: ShelterAnswer, copyIds: readonly string[] = [], onlyTrace = false, keys: readonly object[] = []): Sheltered => ({ answer, copyIds, onlyTrace, keys });

/** Rang du plus ancien formulaire modifié, parmi ceux dont les champs se copient ; `null` : aucun. */
function oldestForm(guards: readonly DirtyGuard[]): number | null {
  const since = guards.filter((g) => !saves(g)).map((g) => g.since ?? 0);
  return since.length ? Math.min(...since) : null;
}

export async function shelterTyping(s: ShelterSteps): Promise<Sheltered> {
  if (s.refuses()) return result('failed');
  const oldest = (): number | null => oldestForm(s.guards());
  const before = s.ledger.collect(oldest());
  s.leaveField();
  if (!(await s.quiet())) return result('busy');
  for (const g of s.guards().filter(saves)) {
    // Enregistré entre-temps par le précédent (même écran déclaré deux fois) : rien à refaire.
    if (!g.dirty()) continue;
    if (!g.save || !(await g.save())) return result('failed');
    if (!(await s.quiet())) return result('busy');
  }
  await s.flush();
  if (!(await s.quiet())) return result('busy');
  const rest = s.guards().filter((g) => !saves(g));
  // Un formulaire modifié sans aucun champ relevé : la modification vient d'ailleurs (bouton, glisser), une copie la perdrait.
  if (rest.some((g) => g.onLock === 'refuse' || !s.ledger.knows(g.since ?? 0))) return result('failed');
  const after = s.ledger.collect(oldest());
  const seen = new Set(after.map((x) => x.key));
  // Relevé avant la sortie du champ, plus là ensuite et pas enregistré : l'éditeur s'est refermé en l'abandonnant.
  const lost: Snapshot[] = before.filter((x) => !seen.has(x.key) && !s.ledger.isKept(x.key) && !s.ledger.isConnected(x.key));
  const all = [...after, ...lost];
  const ids: string[] = [];
  const kept: Snapshot[] = [];
  const done = (answer: ShelterAnswer): Sheltered => result(answer, ids, kept.some((x) => !s.ledger.isConnected(x.key)), kept.map((x) => x.key));
  try {
    for (const group of byRecord(all)) {
      ids.push(await s.keep(group.flatMap((x) => x.fields), group[0]!.about));
      kept.push(...group);
    }
    return done('ok');
  } catch {
    return done('failed');
  }
}

/* ------------------------------------------------------------------ branchement à la page */

interface LockBridge {
  /** `closing` : l'application va se fermer (D-1425), l'espace ne se verrouille pas. */
  onShelter(listener: (id: number, closing: boolean) => void): () => void;
  answer(id: number, word: ShelterAnswer): void;
  onRefused(listener: (why: 'busy' | 'failed' | 'later') => void): () => void;
  now(): void;
}
const lockBridge = (): LockBridge | undefined => (globalThis as { projectOsLock?: LockBridge }).projectOsLock;

/** Bouton « Verrouiller » (D-888) : même chemin que le verrouillage automatique, saisie mise à l'abri d'abord. */
export const lockWorkspaceNow = (): void => lockBridge()?.now();

/**
 * L'espace n'a pas pu se verrouiller, jusqu'à ce que la personne ferme le message : écran où la saisie est restée (`at`), ou travail en
 * cours alors qu'elle demandait elle-même le verrouillage (`later`).
 */
export type LockNotice = { why: 'failed'; at: string } | { why: 'later' };
let notice: LockNotice | null = null;
const noticeListeners = new Set<() => void>();
function setNotice(next: LockNotice | null): void {
  notice = next;
  noticeListeners.forEach((l) => l());
}
export const lockNotice = {
  get: (): LockNotice | null => notice,
  close: (): void => setNotice(null),
  subscribe(listener: () => void): () => void {
    noticeListeners.add(listener);
    return () => void noticeListeners.delete(listener);
  },
};

/** Une copie est restée alors que l'espace est toujours ouvert : le bandeau la relit. */
const copyListeners = new Set<() => void>();
export function onCopyLeft(listener: () => void): () => void {
  copyListeners.add(listener);
  return () => void copyListeners.delete(listener);
}

/** Attente au plus des écritures lancées en quittant un champ, avant de demander ou de fermer. */
const LEAVE_WAIT_MS = 1500;

/** Lectures qui portent le texte saisi sans rien garder (doublons, aperçu, recherche) : elles ne comptent pas comme une écriture. */
const READS = /\.(get|list|search|find|preview|check|similar|suggest|inspect|validate|estimate|compare|read)[A-Z]?/;
/** Appels qui ne valent pas un envoi non plus : essai d'une connexion, copie faite pour un verrouillage qui peut être refusé. */
const TRIES = /\.(test|verify|keepUnsaved|discardUnsaved)/;
/** Copies de saisie : jamais la preuve que la saisie est enregistrée. */
const COPIES = /^ui\.(keep|discard)(Unsaved|Draft)$/;
const sends = (method: string): boolean => !READS.test(method) && !TRIES.test(method);

/** Voile posé pendant la mise à l'abri : plus aucune frappe ne peut arriver après le relevé. */
function veil(closing: boolean): () => void {
  const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const box = document.createElement('dialog');
  box.className = 'typing-veil';
  box.setAttribute('aria-label', closing ? 'Fermeture de Project OS' : 'Verrouillage de l’Espace de travail');
  box.textContent = `Votre saisie est mise à l’abri avant ${closing ? 'la fermeture de Project OS' : 'le verrouillage de l’Espace de travail'}…`;
  // Échap ne le ferme pas : ni le geste prévenu, ni l'insistance (Chromium ferme d'office une fenêtre après plusieurs appuis).
  box.setAttribute('closedby', 'none');
  box.addEventListener('cancel', (e) => e.preventDefault());
  const again = (): void => void (box.isConnected && !box.open && box.showModal());
  box.addEventListener('close', again);
  document.body.append(box);
  active?.blur();
  box.showModal();
  return () => {
    box.removeEventListener('close', again);
    box.close();
    box.remove();
    if (active?.isConnected) active.focus();
  };
}

/**
 * Suit les champs de la page et répond aux demandes de mise à l'abri, tant que l'espace est ouvert ; rend l'arrêt, qui oublie tout.
 */
export function installTypingShelter(place: () => TypingPlace): () => void {
  const ledger = new TypingLedger();
  const off: (() => void)[] = [];
  let running = 0;
  const idle: (() => void)[] = [];
  let writes = 0;
  let lift: (() => void) | null = null;
  let turn = 0;
  let last: Sheltered | null = null;

  const net = new TypingNet({
    waiting: () => ledger.collect(oldestForm(guardsForLock()), 'net'),
    keep: async (id, fields, about) => {
      const at = place();
      return (await call('ui.keepUnsaved', { ...(id ? { id } : {}), running: true, place: at.name, route: at.route, projectId: at.projectId, about, fields })).id;
    },
    discard: (id) => call('ui.discardUnsaved', { id }),
    left: () => copyListeners.forEach((l) => l()),
  });
  typingNet.set(net);
  off.push(() => typingNet.set(null));
  // Changement d'Espace de travail accepté par la personne : ses copies partent avec sa saisie.
  off.push(registerSpaceExit(() => net.forget().then(() => true)));

  const unveil = (): void => {
    lift?.();
    lift = null;
  };
  const listen = (type: string, fn: (e: Event) => void): void => {
    document.addEventListener(type, fn, true);
    off.push(() => document.removeEventListener(type, fn, true));
  };
  const watched = new WeakSet<HTMLElement>();
  const redraws = new MutationObserver((records) => {
    for (const el of new Set(records.map((r) => fieldAt(r.target instanceof HTMLElement ? r.target : r.target.parentElement)))) if (el) {
      ledger.redrawn(el);
      net.touched();
    }
  });
  off.push(() => redraws.disconnect());
  /** Avant un geste : valeur de départ du champ et de ceux du même formulaire (un bouton peut les remplir). */
  const visit = (e: Event): void => {
    const el = fieldAt(e.target);
    if (e.type !== 'beforeinput') {
      ledger.prune(guardsForLock().length > 0);
      for (const f of fieldsAround(e.target)) if (f !== el) ledger.visit(f, () => trackedField(f));
    }
    if (!el) return;
    ledger.visit(el, () => trackedField(el));
    // L'éditeur riche écrit lui-même dans la page et retient l'événement `input` : ses frappes se voient à son contenu.
    if (el.isContentEditable && !watched.has(el)) {
      watched.add(el);
      redraws.observe(el, { childList: true, characterData: true, subtree: true });
    }
  };
  const touch = (e: Event): void => {
    const el = fieldAt(e.target);
    if (!el) return;
    ledger.touch(el, () => trackedField(el));
    net.touched();
  };
  listen('focusin', visit);
  listen('pointerdown', visit);
  listen('beforeinput', visit);
  listen('input', touch);
  listen('change', touch);
  /** Dernier geste de la personne : un envoi porte les champs du formulaire où il a eu lieu. */
  let gesture: Element | null = null;
  const act = (e: Event): void => {
    if (e.target instanceof Element && (e.type !== 'focusout' || fieldAt(e.target))) gesture = e.target;
  };
  for (const type of ['keydown', 'click', 'input', 'change', 'focusout']) listen(type, act);

  off.push(onAppEvent('data.changed', () => void writes++));
  // Une fenêtre du système laissée ouverte (`shell.*`) n'est pas un appel à attendre.
  interface Started extends Sending {
    method: string;
    writes: number;
  }
  const pending = new Map<string, Started[]>();
  /** Appels réussis dans un lot pas encore validé, par lot : rien n'est gardé s'il est annulé. */
  const held = new Map<string, Started[]>();
  /** L'appel a abouti pour de bon. */
  const landedIn = (s: Started): void => {
    if (COPIES.test(s.method)) return;
    if (sends(s.method)) ledger.passed(s);
    if (s.method === 'meetings.saveRecovery') ledger.saved(s.params, 'copy', s.at);
    // « Ma journée » écrit sans l'annoncer à l'écran.
    else if ((writes > s.writes || s.method.startsWith('myday.')) && !READS.test(s.method)) ledger.saved(s.params, 'write', s.at, s);
  };
  watchCalls({
    started(method, params) {
      if (!method.startsWith('shell.')) running++;
      const s: Started = { method, writes, at: nextRank(), params, own: isSelfSaving(params), near: nearGesture(gesture) };
      pending.set(method, [...(pending.get(method) ?? []), s]);
    },
    ended(method, params, ok, batch) {
      if (!method.startsWith('shell.')) running--;
      if (running === 0) for (const r of idle.splice(0)) r();
      const from = pending.get(method)?.shift() ?? { method, writes, at: 0, params };
      if (!pending.get(method)?.length) pending.delete(method);
      if (method === 'batch.commit' || method === 'batch.abort') {
        const { id } = params as { id: string };
        const inside = held.get(id) ?? [];
        held.delete(id);
        if (ok && method === 'batch.commit') inside.forEach(landedIn);
      }
      if (!ok) return;
      if (sends(method) && !COPIES.test(method)) net.settled();
      if (batch === undefined) landedIn(from);
      else held.set(batch, [...(held.get(batch) ?? []), from]);
    },
  });
  off.push(() => watchCalls(null));

  const pause = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
  const quiet = async (): Promise<boolean> => {
    const late = pause(QUIET_WAIT_MS).then(() => 'late' as const);
    const settled = async (): Promise<'calm'> => {
      // Deux allers-retours de suite sans autre appel : un geste en plusieurs appels laisse un creux entre deux. Aucune minuterie
      // en boucle : Chromium les espace d'une minute quand la fenêtre est cachée (zone de notification, session verrouillée).
      for (let calm = 0; calm < 2; ) {
        while (running > 0) await new Promise<void>((r) => void idle.push(r));
        await call('workspace.current');
        calm = running === 0 ? calm + 1 : 0;
      }
      return 'calm';
    };
    return (await Promise.race([settled().catch(() => 'late' as const), late])) === 'calm';
  };
  /** Écritures et envois en route (jamais une lecture : elle ne garde rien). */
  const flying = (): Sending[] => [...pending.values(), ...held.values()].flat().filter((s) => sends(s.method));
  const landed = async (): Promise<void> => {
    // Au tour suivant : une file d'enregistrement n'envoie pas à l'instant même.
    await pause(0);
    if (flying().length > 0) await Promise.race([quiet(), pause(LEAVE_WAIT_MS)]);
  };
  typingWatch.set({
    typedIn: (frame) => ledger.typedIn((el) => frame.contains(el as Node), flying()),
    leave: async (stillLost, close) => {
      // Champ quitté à l'instant : rien n'est demandé si son écriture suffit.
      await landed();
      if (!stillLost() || (await askLeaveForm())) afterLeaveAnswer(close);
    },
  });
  off.push(() => typingWatch.set(null));
  // Application qui se ferme : le champ où est le curseur est quitté comme par un clic, et l'on attend la fin des écritures.
  off.push(
    registerBeforeClose(async () => {
      leaveField();
      await landed();
      // La personne a répondu à la question, ou rien n'était à perdre : ses copies partent. Sinon (arrêt demandé par l'application), elles
      // l'attendent à la réouverture.
      await (closeAccepted() ? net.forget() : net.now());
    }),
  );

  /** L'espace reste ouvert : les copies faites ne servent plus, sauf si une partie de la saisie n'est plus à l'écran. */
  const release = (d: Sheltered): void => {
    if (d.copyIds.length === 0) return;
    if (!d.onlyTrace) {
      for (const id of d.copyIds) void call('ui.discardUnsaved', { id }).catch(() => undefined);
      return;
    }
    // Les copies restent, le bandeau les montre tout de suite.
    ledger.copied(d.keys);
    copyListeners.forEach((l) => l());
  };

  const run = async (closing: boolean): Promise<ShelterAnswer> => {
    const mine = ++turn;
    const at = place();
    unveil();
    last = null;
    // Un seul délai pour tout : le processus principal n'attend pas plus (`SHELTER_ANSWER_TIMEOUT_MS`).
    const end = performance.now() + SHELTER_TIMEOUT_MS;
    const left = (more = 0): Promise<void> => pause(Math.max(0, end + more - performance.now()));
    const held = await Promise.race([net.handOver(), pause(QUIET_WAIT_MS).then(() => new Map<string, string>())]);
    const steps: ShelterSteps = {
      ledger,
      guards: guardsForLock,
      refuses: presenterRefusesLock,
      leaveField: () => {
        // Relevé fait, plus aucune frappe ensuite ; le voile part de lui-même si aucune réponse ne vient.
        const remove = veil(closing);
        const forgotten = setTimeout(unveil, VEIL_MAX_MS);
        lift = () => {
          clearTimeout(forgotten);
          remove();
        };
      },
      quiet,
      flush: runWrites,
      keep: async (fields, about) => {
        // La copie faite pendant l'écriture devient celle du verrouillage.
        const id = held.get(recordKey(about));
        held.delete(recordKey(about));
        return (await call('ui.keepUnsaved', { ...(id ? { id } : {}), place: at.name, route: at.route, projectId: at.projectId, about, fields })).id;
      },
    };
    /** Copies faites pendant l'écriture, sans objet désormais : tout est enregistré, ou la copie du verrouillage les remplace. */
    const dropRest = (): Promise<unknown> => Promise.allSettled([...held.values()].map((id) => call('ui.discardUnsaved', { id })));
    const work = shelterTyping(steps).catch(() => result('failed'));
    const done = await Promise.race([work, left().then(() => null)]);
    if (turn !== mine) return 'busy';
    await Promise.race([dropRest(), left(DROP_WAIT_MS)]);
    if (done?.answer === 'ok') {
      last = done;
      return 'ok';
    }
    net.resume();
    // Refusé, ou trop long : une copie déjà faite, ou qui arriverait encore, ne sert plus.
    if (done) release(done);
    else void work.then(release);
    unveil();
    // Trop long ou écran occupé : à refaire ; le processus principal renonce après quelques essais et le fait dire.
    if (!done || done.answer === 'busy') return 'busy';
    // Fermeture demandée : la question ordinaire vient ensuite, elle suffit.
    if (!closing) setNotice({ why: 'failed', at: at.name });
    return 'failed';
  };

  const bridge = lockBridge();
  if (bridge) {
    off.push(bridge.onShelter((id, closing) => void run(closing).then((answer) => bridge.answer(id, answer))));
    off.push(
      bridge.onRefused((why) => {
        unveil();
        if (last) release(last);
        last = null;
        net.resume();
        if (why === 'failed') setNotice(notice?.why === 'failed' ? notice : { why, at: place().name });
        if (why === 'later') setNotice({ why });
      }),
    );
  }

  return () => {
    turn++;
    net.stop();
    for (const f of off.splice(0)) f();
    unveil();
    ledger.clear();
    setNotice(null);
  };
}
