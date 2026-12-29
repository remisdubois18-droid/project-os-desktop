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

/** Un travail, puis la fin : arrêté par l'appelant d'ordinaire ; seul s'il a disparu, pour ne pas garder la clé. */
const IDLE_MS = 60_000;
const LEAVE_MS = 10_000;
const leave = (ms: number): NodeJS.Timeout => setTimeout(() => process.exit(0), ms);
const idle = leave(IDLE_MS);
function serve(job: ApartRequest, reply: (a: ApartAnswer) => void): void {
  clearTimeout(idle);
  reply(answer(job));
  leave(LEAVE_MS);
}

const { parentPort } = process as NodeJS.Process & { parentPort?: ParentPort };
if (parentPort) {
  parentPort.on('message', (e) => serve(e.data as ApartRequest, (a) => parentPort.postMessage(a)));
} else {
  process.on('message', (m) => serve(m as ApartRequest, (a) => void process.send?.(a)));
  process.on('disconnect', () => process.exit(0));
}
