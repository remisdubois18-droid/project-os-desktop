/** Programme des travaux longs sur une base (`dist/main/db-program.js`, D-1120) : un travail reçu, une réponse, puis il est arrêté (`apart.ts`). */
import { constants, copyFileSync } from 'node:fs';
import { requireDataIntegrity } from '../workspace/integrity';
import { failureOf, type ApartAnswer, type ApartRequest } from './apart';
import { SqliteDb, configureSqliteBinding, requireSoundDatabase } from './sqlite';

function work(job: ApartRequest): void {
  configureSqliteBinding(job.binding);
  if (job.kind === 'copy') return copyFileSync(job.source, job.target, constants.COPYFILE_EXCL | constants.COPYFILE_FICLONE);
  const db = new SqliteDb(job.kind === 'compact' ? job.source : job.path, { readOnly: true, ...(job.key ? { key: job.key } : {}) });
  try {
    if (job.kind === 'compact') {
      db.run('VACUUM INTO ?', job.target);
      return;
    }
    requireSoundDatabase(db);
    requireDataIntegrity(db, { fullJson: true });
  } finally {
    db.close();
  }
}

function answer(job: ApartRequest): ApartAnswer {
  try {
    work(job);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: failureOf(e) };
  }
}

interface ParentPort {
  on(event: 'message', listener: (e: { data: unknown }) => void): void;
  postMessage(message: unknown): void;
}

const { parentPort } = process as NodeJS.Process & { parentPort?: ParentPort };
if (parentPort) {
  parentPort.on('message', (e) => parentPort.postMessage(answer(e.data as ApartRequest)));
} else {
  process.on('message', (m) => void process.send?.(answer(m as ApartRequest)));
  process.on('disconnect', () => process.exit(0));
}
// L'amorce arrête un programme qui n'a plus rien en cours : celui-ci attend son travail, puis d'être arrêté.
setInterval(() => undefined, 60_000);
