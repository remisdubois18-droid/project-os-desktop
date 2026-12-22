// Empreinte de la construction (OPS-N01, audit du 2026-12-16, chantier B8) : commit court, copie de travail modifiée ou non,
// date et heure de la construction. Inscrite dans le processus principal par scripts/build.mjs (remplacement de
// `process.env.POS_APP_COMMIT`, `POS_APP_DIRTY`, `POS_APP_BUILT_AT`), montrée dans « Aide > À propos » et rendue par app.info.
// Sans git (archive du code), le commit vaut « inconnu ».
//
// EFC-01 (audit du 21/12/2026) : la date est celle du commit pour une copie propre, afin que deux constructions du même
// commit donnent des fichiers identiques (construction reproductible). `SOURCE_DATE_EPOCH` (secondes, convention des
// constructions reproductibles) la fixe explicitement ; une copie modifiée, ou un commit sans date lisible, garde l'heure
// de la construction (ces constructions-là ne se remettent pas).
import { spawnSync } from 'node:child_process';

const ok = (r) => r && r.status === 0 && r.error == null;

/**
 * Date inscrite dans la construction : SOURCE_DATE_EPOCH, sinon date du commit (copie propre), sinon maintenant.
 * @param {{ git: (args: string[]) => { status: number | null, stdout?: string, error?: unknown }, now: () => Date, env: Record<string, string | undefined>, clean: boolean }} a
 * @returns {Date}
 */
export function stampDate({ git, now, env, clean }) {
  const epoch = env.SOURCE_DATE_EPOCH;
  if (epoch !== undefined && epoch !== '') {
    if (!/^\d{1,12}$/.test(epoch)) throw new Error(`SOURCE_DATE_EPOCH invalide (${epoch}) : nombre de secondes attendu.`);
    return new Date(Number(epoch) * 1000);
  }
  if (clean) {
    const log = git(['log', '-1', '--format=%cI', 'HEAD']);
    const when = ok(log) ? new Date(String(log.stdout ?? '').trim()) : new Date(Number.NaN);
    if (!Number.isNaN(when.getTime())) return when;
  }
  return now();
}

/**
 * @param {{ git?: (args: string[]) => { status: number | null, stdout?: string, error?: unknown }, now?: () => Date, env?: Record<string, string | undefined> }} [fx]
 * @returns {{ commit: string, dirty: boolean, builtAt: string }}
 */
export function buildStamp({ git = (args) => spawnSync('git', args, { encoding: 'utf8' }), now = () => new Date(), env = process.env } = {}) {
  const rev = git(['rev-parse', '--short=9', 'HEAD']);
  const commit = ok(rev) ? String(rev.stdout ?? '').trim() : '';
  const status = commit ? git(['status', '--porcelain', '--untracked-files=no']) : null;
  // Copie de travail illisible : comptée comme modifiée (jamais présentée comme une construction propre).
  const dirty = !commit || !ok(status) || String(status.stdout ?? '').trim() !== '';
  return {
    commit: /^[0-9a-f]{7,40}$/.test(commit) ? commit : 'inconnu',
    dirty,
    builtAt: stampDate({ git, now, env, clean: !dirty }).toISOString().replace(/\.\d{3}Z$/, 'Z'),
  };
}

/** Remplacements esbuild de l'empreinte (valeurs JSON). */
export function stampDefines(stamp) {
  return {
    'process.env.POS_APP_COMMIT': JSON.stringify(stamp.commit),
    'process.env.POS_APP_DIRTY': JSON.stringify(stamp.dirty ? '1' : '0'),
    'process.env.POS_APP_BUILT_AT': JSON.stringify(stamp.builtAt),
  };
}
