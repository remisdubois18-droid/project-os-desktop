/**
 * Compte Claude par Claude Code installé sur le poste (D-430) — fonctions pures.
 *
 * Anthropic interdit à un logiciel tiers de reprendre la connexion claude.ai ou de faire passer des demandes par les
 * identifiants d'un abonnement ; il permet en revanche à chacun d'utiliser **Claude Code non modifié**, connecté avec son
 * propre compte (https://code.claude.com/docs/en/legal-and-compliance, « Authentication and credential use »). Project OS
 * lance donc le programme de la personne, en mode non interactif, **sans aucun outil** (ni fichier, ni commande, ni
 * Internet, ni serveur MCP, ni commande « / »), sans session gardée, dans un dossier vide ; il ne lit jamais ses
 * identifiants. Les options viennent de la référence publique de la ligne de commande (lue le 17/12/2026).
 */
import type { AssistantRequest } from './protocols';

export const CLAUDE_CODE_PROVIDER_ID = 'claude-code';
export const CLAUDE_CODE_CONNECTION_LABEL = 'Claude (mon compte)';

/**
 * Modèles proposés : les **alias** que Claude Code résout lui-même vers la dernière version de chaque famille (aucune
 * version écrite ici). « sonnet » d'abord : rapide et inclus dans tous les abonnements.
 */
export const CLAUDE_CODE_MODELS = [
  { id: 'sonnet', label: 'Sonnet (rapide, recommandé)' },
  { id: 'opus', label: 'Opus (le plus capable, consomme plus vite l’abonnement)' },
  { id: 'haiku', label: 'Haiku (le plus rapide)' },
] as const;

/** Délai d'une demande (secondes) : démarrage de Claude Code compris. */
export const CLAUDE_CODE_TIMEOUT_SECONDS = 240;

/** Arguments de `claude` pour une demande (le texte de la demande passe par l'entrée standard, jamais en argument). */
export function claudeCodeArgs(model: string, systemPromptFile: string): string[] {
  return [
    '-p',
    '--output-format',
    'json',
    '--model',
    model,
    '--system-prompt-file',
    systemPromptFile,
    // Aucun outil intégré, aucun outil MCP, aucune commande ni compétence : Claude ne peut que répondre par du texte.
    '--tools',
    '',
    '--disallowedTools',
    'mcp__*',
    '--strict-mcp-config',
    '--disable-slash-commands',
    '--no-session-persistence',
    '--max-turns',
    '1',
  ];
}

/** Arguments du contrôle de connexion (`claude auth status`, JSON, code 0 si connecté). */
export const CLAUDE_CODE_STATUS_ARGS: readonly string[] = ['auth', 'status'];

/**
 * Texte remis à Claude Code : une seule demande (mode non interactif). Une conversation de plusieurs messages est
 * recopiée, chaque tour étiqueté, puis la dernière question.
 */
export function claudeCodePrompt(messages: AssistantRequest['messages']): string {
  if (messages.length === 1) return messages[0]!.content;
  const earlier = messages.slice(0, -1).map((m) => `[${m.role === 'user' ? 'Utilisateur' : 'Assistant'}]\n${m.content}`);
  const last = messages.at(-1)!;
  return `Échanges précédents de cette conversation :\n\n${earlier.join('\n\n')}\n\n[${last.role === 'user' ? 'Utilisateur' : 'Assistant'} — à traiter maintenant]\n${last.content}`;
}

export type ClaudeCodeAuth = { connected: true; method: string; subscription: boolean; email: string | null } | { connected: false };

/** Lecture de `claude auth status` (JSON) ; le code de sortie fait foi pour « connecté ». */
export function parseClaudeCodeStatus(code: number | null, stdout: string): ClaudeCodeAuth {
  if (code !== 0) return { connected: false };
  let j: Record<string, unknown> = {};
  try {
    const parsed: unknown = JSON.parse(stdout.trim());
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) j = parsed as Record<string, unknown>;
  } catch {
    j = {};
  }
  const method = typeof j.authMethod === 'string' ? j.authMethod.replace(/[^A-Za-z0-9._-]/g, '').slice(0, 40) || 'inconnu' : 'inconnu';
  if (method === 'none') return { connected: false };
  const email = typeof j.email === 'string' ? j.email : null;
  return { connected: true, method, subscription: method === 'claude.ai' || method === 'oauth_token', email };
}

/** Phrase lisible du mode de connexion de Claude Code. */
export function claudeCodeAuthLabel(a: ClaudeCodeAuth): string {
  if (!a.connected) return 'Claude Code n’est pas connecté à un compte.';
  if (a.subscription) return 'Claude Code est connecté avec votre compte Claude (abonnement).';
  if (a.method === 'api_key' || a.method === 'api_key_helper') return 'Claude Code est connecté par une clé API : l’usage est facturé à part de l’abonnement.';
  return `Claude Code est connecté (mode « ${a.method} »).`;
}
