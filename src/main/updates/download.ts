/**
 * Lecture d'un téléchargement qui peut se figer ou être annulé (audit du 30/12/2026, D-1306) : ni un serveur muet, ni un partage coupé, ni un
 * disque plein ne laissent l'écran attendre sans fin. Sans Electron : `updater.ts` s'en sert pour un dossier comme pour une adresse.
 */
import { open, statfs } from 'node:fs/promises';

/** Sans une donnée pendant ce temps, la source est tenue pour figée. Une connexion lente mais vivante n'est jamais coupée. */
export const SILENCE_MS = 60_000;
/** Avant la toute première donnée, un proxy d'entreprise peut lire le fichier entier : l'attente est trois fois plus longue. */
const FIRST_WAIT = 3;

/** « Annuler » pendant le téléchargement. */
export class DownloadCancelled extends Error {}

/** `work`, sauf si `ms` passent d'abord (`late`) ou si `signal` est levé (sa raison). */
async function before<T>(work: Promise<T>, ms: number, late: () => Error, signal: AbortSignal): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  let stop: (() => void) | undefined;
  try {
    return await Promise.race([
      work,
      new Promise<never>((_, reject) => {
        stop = () => reject(signal.reason as Error);
        if (signal.aborted) return stop();
        signal.addEventListener('abort', stop, { once: true });
        timer = setTimeout(() => reject(late()), ms);
      }),
    ]);
  } finally {
    clearTimeout(timer);
    if (stop) signal.removeEventListener('abort', stop);
    work.catch(() => {}); // Réponse arrivée après coup : plus personne ne l'attend.
  }
}

/** Les morceaux de `chunks`, tant qu'il en arrive un au moins toutes les `silenceMs` (le premier : trois fois ce temps). */
export async function* watched(chunks: AsyncIterable<Uint8Array>, silenceMs: number, late: () => Error, signal: AbortSignal): AsyncGenerator<Uint8Array> {
  const it = chunks[Symbol.asyncIterator]();
  let wait = silenceMs * FIRST_WAIT;
  try {
    for (;;) {
      const r = await before(it.next(), wait, late, signal);
      if (r.done) return;
      wait = silenceMs;
      yield r.value;
    }
  } finally {
    // Sans attendre : une lecture figée ne rendrait jamais la main. C'est `signal`, levé par l'appelant, qui coupe la source.
    void Promise.resolve(it.return?.()).catch(() => {});
  }
}

/** Écrit les morceaux dans `dest`, un par un : une erreur d'écriture (disque plein) est rendue à l'appelant, fichier refermé. */
export async function writeChunks(chunks: AsyncIterable<Uint8Array>, dest: string): Promise<void> {
  const file = await open(dest, 'w');
  try {
    for await (const chunk of chunks) await file.writeFile(chunk);
  } finally {
    await file.close();
  }
}

/** Place libre du disque de `dir` pour cette personne, en octets ; `null` si le système ne le dit pas. */
export async function freeBytes(dir: string): Promise<number | null> {
  try {
    const s = await statfs(dir);
    return s.bavail * s.bsize;
  } catch {
    return null;
  }
}

/** Ce que l'on demande à une réponse https d'Electron. */
export interface ResponseEvents {
  on(event: 'data', listener: (chunk: Buffer) => void): unknown;
  on(event: 'end' | 'aborted', listener: () => void): unknown;
  on(event: 'error', listener: (e: Error) => void): unknown;
}

/** Morceaux du corps d'une réponse ; `signal` levé : la lecture s'arrête avec sa raison, et `cut` ferme la connexion. */
export async function* bodyOf(res: ResponseEvents, signal: AbortSignal, cut: () => void): AsyncGenerator<Uint8Array> {
  const queue: Buffer[] = [];
  let done = false;
  let error: Error | null = null;
  let wake: (() => void) | null = null;
  const poke = () => {
    wake?.();
    wake = null;
  };
  const fail = (e: Error) => {
    error ??= e;
    poke();
  };
  const stop = () => {
    fail(signal.reason as Error);
    cut();
  };
  res.on('data', (chunk) => {
    queue.push(chunk);
    poke();
  });
  res.on('end', () => {
    done = true;
    poke();
  });
  res.on('error', fail);
  res.on('aborted', () => fail(new Error('téléchargement interrompu')));
  if (signal.aborted) stop();
  else signal.addEventListener('abort', stop, { once: true });
  try {
    for (;;) {
      if (error) throw error;
      if (queue.length) yield queue.shift()!;
      else if (done) return;
      else await new Promise<void>((r) => (wake = r));
    }
  } finally {
    signal.removeEventListener('abort', stop);
    if (!done) cut();
  }
}
