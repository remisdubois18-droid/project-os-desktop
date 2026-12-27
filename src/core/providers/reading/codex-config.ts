/**
 * Fichier de réglages de ChatGPT sur ce poste (`config.toml`, D-742). Project OS n'y ajoute, et n'en retire, que son propre passage, entre deux
 * marques, à la fin du fichier. Le reste n'est jamais lu comme un réglage ni réécrit. Fonctions pures, en un seul passage.
 */
export const BLOCK_START = '# >>> Project OS : lecture des projets (ajouté par Project OS)';
export const BLOCK_END = '# <<< Project OS';
export const KEY_HEADER = 'X-Project-OS-Cle';
const NAME = 'project_os';

export type ConfigRefusal = 'marks' | 'taken' | 'inline';

/** Passage à écrire. L'adresse et le code ne contiennent que des signes sûrs, contrôlés ici. */
export function codexBlock(port: number, code: string, eol = '\n'): string {
  if (!Number.isInteger(port) || port < 1024 || port > 65535 || !/^[A-Za-z0-9_-]{43}$/.test(code)) throw new Error('Adresse ou code inattendu.');
  return [
    BLOCK_START,
    `[mcp_servers.${NAME}]`,
    `url = "http://127.0.0.1:${port}/mcp"`,
    `http_headers = { "${KEY_HEADER}" = "${code}" }`,
    'startup_timeout_sec = 10',
    'tool_timeout_sec = 60',
    BLOCK_END,
    '',
  ].join(eol);
}

interface Located {
  before: string;
  after: string;
  found: boolean;
}
/** Texte hors du passage de Project OS ; `null` : une marque manque, est répétée ou est dans le désordre. */
function locate(text: string): Located | null {
  const lines = text.split('\n');
  const at = (mark: string) => lines.flatMap((l, i) => (l.replace(/\r$/, '') === mark ? [i] : []));
  const starts = at(BLOCK_START);
  const ends = at(BLOCK_END);
  if (starts.length === 0 && ends.length === 0) return { before: text, after: '', found: false };
  if (starts.length !== 1 || ends.length !== 1 || ends[0]! < starts[0]!) return null;
  const before = lines.slice(0, starts[0]).map((l) => `${l}\n`).join('');
  return { before, after: lines.slice(ends[0]! + 1).join('\n'), found: true };
}

export function withoutCodexBlock(text: string): { text: string; found: boolean } | { refusal: ConfigRefusal } {
  const l = locate(text);
  return l === null ? { refusal: 'marks' } : { text: l.before + l.after, found: l.found };
}

export function withCodexBlock(text: string, port: number, code: string): { text: string } | { refusal: ConfigRefusal } {
  const rest = withoutCodexBlock(text);
  if ('refusal' in rest) return rest;
  for (const line of rest.text.split('\n')) {
    if (line.trimStart().startsWith('#')) continue;
    // Un réglage du même nom, ou une table écrite sur une ligne, rendrait le fichier entier illisible pour ChatGPT.
    if (line.includes(NAME)) return { refusal: 'taken' };
    if (/^\s*["']?mcp_servers["']?\s*=/.test(line)) return { refusal: 'inline' };
  }
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const gap = rest.text === '' ? '' : /\n\r?\n$/.test(rest.text) ? '' : rest.text.endsWith('\n') ? eol : eol + eol;
  return { text: rest.text + gap + codexBlock(port, code, eol) };
}
