/** Messages entre la partie locale et un programme des dossiers partagés, et forme des erreurs qui les traversent. */
import { PosError, type PosErrorData } from '../../core/contracts/errors';
import type { GestureName } from './gestures';

export type ToProgram = { id: number; do: GestureName; args: unknown } | { id: number; drop: true };
export type FromProgram = { id: number; alive: true; moved?: number } | { id: number; value: unknown } | { id: number; error: WireError };

/** Une erreur du système garde son code et son chemin : l'appelant s'y fie pour séparer « absent » de « injoignable ». */
export type WireError = { pos: PosErrorData } | { message: string; code?: string | undefined; path?: string | undefined };

export function toWire(e: unknown): WireError {
  if (PosError.is(e)) return { pos: e.toData() };
  const { code, path } = (e ?? {}) as NodeJS.ErrnoException;
  return { message: e instanceof Error ? e.message : String(e), code, path };
}

export function fromWire(e: WireError): Error {
  if ('pos' in e) return new PosError(e.pos.code, e.pos.message, e.pos.details);
  return Object.assign(new Error(e.message), e.code === undefined ? {} : { code: e.code }, e.path === undefined ? {} : { path: e.path });
}
