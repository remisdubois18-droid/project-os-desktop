/**
 * Fichier de réglages de ChatGPT sur ce poste (`config.toml`, D-742). Project OS n'y ajoute, et n'en retire, que son propre passage, annoncé par
 * une marque, à la fin du fichier. Le reste n'est jamais lu comme un réglage ni réécrit. Fonctions pures, en un seul passage.
 */
export const BLOCK_START = '# >>> Project OS : lecture des projets (ajouté par Project OS)';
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
    '',
  ].join(eol);
}

/** Lignes que Project OS écrit, dans l'ordre. */
const OWN_LINES: readonly RegExp[] = [
  /^\[mcp_servers\.project_os\]$/,
  /^url = "http:\/\/127\.0\.0\.1:(\d{4,5})\/mcp"$/,
  /^http_headers = \{ "X-Project-OS-Cle" = "[A-Za-z0-9_-]{43}" \}$/,
  /^startup_timeout_sec = 10$/,
  /^tool_timeout_sec = 60$/,
];
/** Réglage qui porte déjà ce nom de service : titre de table, clé pointée ou clé de `[mcp_servers]`. Un dossier du même nom n'en est pas un. */
const SAME_NAME = /^(?:\[+\s*)?(?:["']?mcp_servers["']?\s*\.\s*)?["']?project_os["']?\s*[.=\]]/;
/** Table que ChatGPT range sous ce service (accord donné à une lecture, par exemple). */
const UNDER_OURS = /^\s*\[+\s*["']?mcp_servers["']?\s*\.\s*["']?project_os["']?\s*\./;
const isRemark = (line: string): boolean => /^\s*(?:#|$)/.test(line);

/**
 * Le fichier sans le passage de Project OS. Seules les lignes que Project OS a écrites sont retirées, une par une : ChatGPT, qui réécrit ce fichier,
 * peut avoir rangé d'autres réglages juste après. Les tables
 * rangées sous ce service partent avec lui. Lignes changées, ou réglage ajouté dans le passage : refus, rien n'est retiré.
 */
export function withoutCodexBlock(text: string): { text: string; port: number | null } | { refusal: ConfigRefusal } {
  const lines = text.split('\n');
  const plain = (i: number) => (lines[i] ?? '').replace(/\r$/, '');
  const starts = lines.flatMap((_, i) => (plain(i) === BLOCK_START ? [i] : []));
  if (starts.length === 0) return { text, port: null };
  const from = starts[0]!;
  const to = from + 1 + OWN_LINES.length;
  if (starts.length > 1 || !OWN_LINES.every((line, i) => line.test(plain(from + 1 + i)))) return { refusal: 'marks' };
  const after = lines.slice(to);
  const next = after.find((l) => !isRemark(l));
  // Un réglage sans titre de table appartenait à ce passage : retiré du sien, il changerait de sens.
  if (next !== undefined && !next.trimStart().startsWith('[')) return { refusal: 'marks' };
  const rest = [...lines.slice(0, from), ...after];
  let under = false;
  const kept = rest.filter((l) => {
    if (l.trimStart().startsWith('[')) under = UNDER_OURS.test(l);
    return !under;
  });
  return { text: kept.join('\n'), port: Number(OWN_LINES[1]!.exec(plain(from + 2))![1]) };
}

export function withCodexBlock(text: string, port: number, code: string): { text: string } | { refusal: ConfigRefusal } {
  const rest = withoutCodexBlock(text);
  if ('refusal' in rest) return rest;
  for (const line of rest.text.split('\n')) {
    // Un réglage du même nom, ou une table écrite sur une ligne, rendrait le fichier entier illisible pour ChatGPT.
    if (SAME_NAME.test(line.trimStart())) return { refusal: 'taken' };
    if (/^\s*["']?mcp_servers["']?\s*=/.test(line)) return { refusal: 'inline' };
  }
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const gap = rest.text === '' ? '' : /\n\r?\n$/.test(rest.text) ? '' : rest.text.endsWith('\n') ? eol : eol + eol;
  return { text: rest.text + gap + codexBlock(port, code, eol) };
}
