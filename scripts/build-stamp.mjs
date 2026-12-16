// Empreinte de la construction (OPS-N01, audit du 2026-12-16, chantier B8) : commit court, copie de travail modifiée ou non,
// date et heure de la construction. Inscrite dans le processus principal par scripts/build.mjs (remplacement de
// `process.env.POS_APP_COMMIT`, `POS_APP_DIRTY`, `POS_APP_BUILT_AT`), montrée dans « Aide > À propos » et rendue par app.info.
// Sans git (archive du code), le commit vaut « inconnu ».
import { spawnSync } from 'node:child_process';

/**
 * @param {{ git?: (args: string[]) => { status: number | null, stdout?: string, error?: unknown }, now?: () => Date }} [fx]
 * @returns {{ commit: string, dirty: boolean, builtAt: string }}
 */
export function buildStamp({ git = (args) => spawnSync('git', args, { encoding: 'utf8' }), now = () => new Date() } = {}) {
  const ok = (r) => r && r.status === 0 && r.error == null;
  const rev = git(['rev-parse', '--short=9', 'HEAD']);
  const commit = ok(rev) ? String(rev.stdout ?? '').trim() : '';
  const status = commit ? git(['status', '--porcelain', '--untracked-files=no']) : null;
  return {
    commit: /^[0-9a-f]{7,40}$/.test(commit) ? commit : 'inconnu',
    // Copie de travail illisible : comptée comme modifiée (jamais présentée comme une construction propre).
    dirty: !commit || !ok(status) || String(status.stdout ?? '').trim() !== '',
    builtAt: now().toISOString().replace(/\.\d{3}Z$/, 'Z'),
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
