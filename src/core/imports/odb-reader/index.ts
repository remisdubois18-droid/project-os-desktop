/** Entrée du lecteur de bases LibreOffice de Project OS (D-751) : des octets, jamais un chemin ; une issue fermée, jamais un texte partiel. */
import type { IntegratedOdbResult } from '../odb';
import { OdbReadError, type OdbReadErrorKey } from './errors';
import { readFirebird } from './firebird';
import { readHsqldb, type HsqldbFiles } from './hsqldb';
import type { OdbRequest } from './table';

export type OdbReadInput = OdbRequest & ({ engine: 'hsqldb'; files: HsqldbFiles } | { engine: 'firebird'; backup: Uint8Array });
export type OdbReadOutcome = { ok: true; result: IntegratedOdbResult } | { ok: false; error: OdbReadErrorKey };

export async function readOdbBytes(input: OdbReadInput): Promise<OdbReadOutcome> {
  try {
    return { ok: true, result: input.engine === 'hsqldb' ? await readHsqldb(input.files, input) : readFirebird(input.backup, input) };
  } catch (error) {
    // Toute autre erreur vient d'un fichier que le lecteur n'avait pas prévu.
    return { ok: false, error: error instanceof OdbReadError ? error.key : 'corrupt' };
  }
}
