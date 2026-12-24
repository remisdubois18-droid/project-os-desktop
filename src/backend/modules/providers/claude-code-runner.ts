/**
 * Lancement de Claude Code installé sur le poste (D-430) : compte Claude de la personne, sans que Project OS ne voie
 * jamais ses identifiants (voir `core/providers/claude-code.ts` pour les règles d'Anthropic et les options).
 *
 * - Programme cherché **seulement** à l'emplacement de l'installateur d'Anthropic, dans le profil de la personne
 *   (`~/.local/bin/claude`, `%USERPROFILE%\.local\bin\claude.exe`) : jamais le `PATH` (SEC-N12), jamais un chemin lu
 *   dans l'espace (un espace reçu d'ailleurs ne peut pas faire lancer un autre programme). Hors application installée,
 *   `POS_CLAUDE_CODE_PROGRAM` désigne un programme d'essai.
 * - Lancé sans interpréteur, dans un dossier temporaire vide, sans outil ; la demande passe par l'entrée standard, la
 *   consigne par un fichier de ce dossier ; dossier effacé après la réponse. Délai et tailles bornés (`runExternal`).
 */
import { rmSync, statSync, writeFileSync } from 'node:fs';
import { join, posix, win32 } from 'node:path';
import { AssistantError } from '../../../core/providers';
import { claudeCodeArgs, claudeCodePrompt, CLAUDE_CODE_STATUS_ARGS, parseClaudeCodeStatus, type ClaudeCodeAuth } from '../../../core/providers/claude-code';
import { REQUEST_STOPPED } from './http';
import { appIsPackaged } from '../../app/packaged';
import { runExternal } from '../../util/external-process';
import { temporaryFolder } from '../../util/private-dir';

const MAX_STDOUT = 4 * 1024 * 1024;
const MAX_STDERR = 64 * 1024;
const MAX_STDIN = 4 * 1024 * 1024;
const STATUS_TIMEOUT_MS = 30_000;

export const CLAUDE_CODE_MISSING =
  'Claude Code n’est pas installé sur ce poste (programme attendu dans le dossier « .local\\bin » de votre profil). Installez-le avec l’installateur d’Anthropic (code.claude.com), connectez-vous une fois avec votre compte Claude, puis relancez la vérification.';

/** Emplacement du programme (fonction pure de la plateforme et de l'environnement). */
export function claudeCodeCandidate(platform: NodeJS.Platform, env: NodeJS.ProcessEnv, packaged: boolean): string | null {
  if (!packaged && env.POS_CLAUDE_CODE_PROGRAM) return env.POS_CLAUDE_CODE_PROGRAM;
  if (platform === 'win32') return env.USERPROFILE ? win32.join(env.USERPROFILE, '.local', 'bin', 'claude.exe') : null;
  return env.HOME ? posix.join(env.HOME, '.local', 'bin', 'claude') : null;
}

/**
 * Environnement de Claude Code : celui de la personne, en mode « sans personnalisation » (D-583). Ses consignes, crochets et
 * extensions personnels ne changent pas les réponses de l'assistant ; sa connexion reste la sienne. Une ancienne version de
 * Claude Code ignore cette variable.
 */
export const claudeCodeEnv = (env: NodeJS.ProcessEnv): NodeJS.ProcessEnv => ({ ...env, CLAUDE_CODE_SAFE_MODE: '1' });

/** Programme présent sur le poste, sinon `null`. */
export function locateClaudeCode(): string | null {
  const p = claudeCodeCandidate(process.platform, process.env, appIsPackaged());
  if (!p) return null;
  try {
    return statSync(p).isFile() ? p : null;
  } catch {
    return null;
  }
}

function requireProgram(): string {
  const p = locateClaudeCode();
  if (!p) throw new AssistantError('not_found', CLAUDE_CODE_MISSING);
  return p;
}

/** Connexion de Claude Code (`claude auth status`), sans rien envoyer à Anthropic d'autre que ce contrôle. */
export async function claudeCodeStatus(): Promise<ClaudeCodeAuth & { program: string }> {
  const program = requireProgram();
  const r = await runExternal({ executable: program, args: CLAUDE_CODE_STATUS_ARGS, env: claudeCodeEnv(process.env), timeoutMs: STATUS_TIMEOUT_MS, maxStdoutBytes: 64 * 1024, maxStderrBytes: MAX_STDERR });
  if (r.timedOut) throw new AssistantError('timeout', 'Claude Code n’a pas répondu au contrôle de connexion dans le délai de 30 s.');
  if (r.code === null) throw new AssistantError('network', 'Claude Code n’a pas pu être lancé sur ce poste.');
  return { ...parseClaudeCodeStatus(r.code, r.stdout), program };
}

/**
 * Une demande : `body` est le corps montré à l'aperçu (`chatBody` du protocole `claude-code` : modèle, consigne,
 * messages) ; c'est exactement ce qui est remis au programme. Rend la sortie JSON de Claude Code, lue ensuite par
 * `parseChatResponse` (protocole `claude-code`) comme une réponse HTTP 200.
 */
const CLAUDE_CODE_MODEL_NAME = /^[a-z0-9][a-z0-9.-]{0,63}$/;

export async function runClaudeCode(body: string, timeoutMs: number, signal?: AbortSignal): Promise<{ status: number; text: string }> {
  let req: { model?: unknown; system?: unknown; messages?: unknown };
  try {
    req = JSON.parse(body) as typeof req;
  } catch {
    throw new AssistantError('bad_request', 'Demande illisible : rien n’a été envoyé.');
  }
  const messages = Array.isArray(req.messages) ? (req.messages as { role: 'user' | 'assistant'; content: string }[]).filter((m) => typeof m?.content === 'string') : [];
  if (typeof req.model !== 'string' || !req.model.trim() || !messages.length) throw new AssistantError('bad_request', 'Demande incomplète (modèle ou message manquant) : rien n’a été envoyé.');
  // Le modèle devient un argument du programme : seulement un nom simple (alias ou nom complet d'un modèle Claude).
  if (!CLAUDE_CODE_MODEL_NAME.test(req.model)) throw new AssistantError('bad_request', 'Nom de modèle refusé pour Claude Code (lettres minuscules, chiffres, point et tiret seulement) : rien n’a été envoyé.');
  const prompt = new TextEncoder().encode(claudeCodePrompt(messages));
  const system = typeof req.system === 'string' ? req.system : '';
  if (prompt.byteLength > MAX_STDIN || Buffer.byteLength(system, 'utf8') > MAX_STDIN) throw new AssistantError('too_large', 'Demande trop volumineuse pour Claude Code : rien n’a été envoyé. Réduisez le contexte.');
  const program = requireProgram();
  const dir = temporaryFolder('pos-claude-');
  try {
    const systemFile = join(dir, 'consigne.txt');
    writeFileSync(systemFile, system, { encoding: 'utf8', mode: 0o600 });
    const r = await runExternal({
      executable: program,
      args: claudeCodeArgs(req.model, systemFile),
      cwd: dir,
      env: claudeCodeEnv(process.env),
      signal,
      timeoutMs,
      maxStdoutBytes: MAX_STDOUT,
      maxStderrBytes: MAX_STDERR,
      stdinBytes: prompt,
      maxStdinBytes: MAX_STDIN,
    });
    if (r.cancelled) throw new AssistantError('cancelled', REQUEST_STOPPED);
    if (r.timedOut) throw new AssistantError('timeout', `Aucune réponse complète de Claude Code dans le délai de ${Math.round(timeoutMs / 1000)} s : rien n’a été créé. Réessayez, ou augmentez le délai dans le réglage.`);
    if (r.outputExceeded) throw new AssistantError('too_large', 'Sortie de Claude Code trop volumineuse (réponse ou messages d’erreur) : rien n’a été créé.');
    if (r.code === null) throw new AssistantError('network', 'Claude Code n’a pas pu être lancé sur ce poste : rien n’a été envoyé.');
    if (!r.stdout.trim()) throw new AssistantError('server', `Claude Code s’est arrêté sans réponse (code ${r.code}) : rien n’a été créé. Vérifiez qu’il est à jour et connecté.`);
    return { status: 200, text: r.stdout };
  } finally {
    try {
      // Sous Windows, le fichier peut rester verrouillé un instant après l'arrêt du programme.
      rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
    } catch {
      // Dossier temporaire du système : ne masque jamais l'erreur d'origine.
    }
  }
}
