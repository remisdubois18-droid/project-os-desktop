/**
 * Corps exact envoyé à chaque outil (D-588). Le même texte sert à l'aperçu et à l'envoi. Fonctions pures.
 *
 * - Teams : carte adaptative en `RichTextBlock`, aucune mention déclarée (`msteams.entities` absent) ;
 * - Slack : Block Kit en `plain_text` (ni mise en forme, ni mention) ; le texte de secours est échappé (`&`, `<`, `>`) ;
 * - Discord : `allowed_mentions: { parse: [] }` (aucune mention ne notifie) et aperçus de liens supprimés ;
 * - Mattermost, Rocket.Chat, Google Chat : texte, mentions coupées par `defuse` (`text.ts`) ;
 * - autre outil (D-1351) : le même message en données, `format: 1`. Un champ peut s'y ajouter, aucun ne change de sens sans changer ce numéro.
 */
import { plural } from '../../domain/text';
import type { ChannelMessage, ChannelSection } from './content';
import { defuse, markdownEscape, oneLine, slackEscape } from './text';
import { CHANNEL_LIMITS, CHANNEL_TOOL_LABELS, type ChannelTool } from './tools';

export interface RenderedMessage {
  /** Corps JSON exact. */
  body: string;
  /** Le message tel qu'il se lit. */
  readable: string;
  /** Lignes retirées pour tenir dans la taille permise ; le message le dit aussi. */
  omitted: number;
}

const bytes = (s: string) => new TextEncoder().encode(s).length;
const linesOf = (s: ChannelSection) => s.lines.map((l) => (s.bullets ? `• ${l}` : l));

const safe = (m: ChannelMessage): ChannelMessage => ({
  ...m,
  title: defuse(m.title),
  subtitle: m.subtitle === null ? null : defuse(m.subtitle),
  sections: m.sections.map((s) => ({ ...s, title: s.title === null ? null : defuse(s.title), lines: s.lines.map(defuse) })),
  ...(m.changes ? { changes: m.changes.map((n) => ({ ...n, ref: defuse(n.ref), title: defuse(n.title), type: defuse(n.type), changes: n.changes.map((c) => ({ ...c, label: defuse(c.label), from: c.from && defuse(c.from), to: c.to && defuse(c.to) })) })) } : {}),
});

const plain = (m: ChannelMessage) =>
  [[m.title, m.subtitle].filter(Boolean).join('\n'), ...m.sections.map((s) => [...(s.title ? [s.title] : []), ...linesOf(s)].join('\n'))].filter(Boolean).join('\n\n');

function markup(m: ChannelMessage, bold: (s: string) => string, line: (s: string) => string): string {
  const head = [bold(m.title), ...(m.subtitle ? [line(m.subtitle)] : [])].join('\n');
  return [head, ...m.sections.map((s) => [...(s.title ? [bold(s.title)] : []), ...s.lines.map((l) => (s.bullets ? `• ${line(l)}` : line(l)))].join('\n'))].join('\n\n');
}

/** Morceaux de 3 000 caractères au plus (borne d'une section Slack). */
function chunks(text: string, max = 3000): string[] {
  const out: string[] = [];
  let rest = text;
  while (rest.length > max) {
    const at = rest.lastIndexOf('\n', max);
    let cut = at > 0 ? at : max;
    if (at <= 0 && /[\ud800-\udbff]/.test(rest[cut - 1]!)) cut--;
    out.push(rest.slice(0, cut));
    rest = rest.slice(at > 0 ? cut + 1 : cut);
  }
  return [...out, rest].filter((x) => x !== '');
}

function payload(tool: ChannelTool, m: ChannelMessage): { body: object; text: string } {
  if (tool === 'teams') {
    const run = (text: string, more: object = {}) => ({ type: 'RichTextBlock', inlines: [{ type: 'TextRun', text, ...more }] });
    const card = {
      $schema: 'http://adaptivecards.io/schemas/adaptive-card.json',
      type: 'AdaptiveCard',
      version: '1.2',
      body: [
        run(m.title, { weight: 'Bolder', size: 'Medium' }),
        ...(m.subtitle ? [run(m.subtitle, { isSubtle: true })] : []),
        ...m.sections.flatMap((s) => [...(s.title ? [{ ...run(s.title, { weight: 'Bolder' }), spacing: 'Medium' }] : []), ...linesOf(s).filter((l) => l !== '').map((l) => run(l))]),
      ],
    };
    return { body: { type: 'message', attachments: [{ contentType: 'application/vnd.microsoft.card.adaptive', contentUrl: null, content: card }] }, text: plain(m) };
  }
  if (tool === 'webhook') {
    const text = plain(m);
    const sections = m.sections.map((s) => ({ title: s.title, lines: s.lines }));
    return { body: { source: 'project-os', format: 1, title: m.title, subtitle: m.subtitle, sections, text, ...(m.changes ? { changes: m.changes } : {}) }, text };
  }
  if (tool === 'slack') {
    const block = (text: string) => ({ type: 'section', text: { type: 'plain_text', text, emoji: false } });
    const blocks = [
      { type: 'header', text: { type: 'plain_text', text: oneLine(m.title, 150), emoji: false } },
      ...(m.subtitle ? [block(m.subtitle)] : []),
      ...m.sections.flatMap((s) => chunks([...(s.title ? [s.title] : []), ...linesOf(s)].join('\n')).map(block)),
    ];
    const text = plain(m);
    return { body: { text: slackEscape([m.title, m.subtitle].filter(Boolean).join(' — ')), mrkdwn: false, link_names: 0, parse: 'none', blocks }, text };
  }
  if (tool === 'discord') {
    const text = markup(m, (s) => `**${markdownEscape(s)}**`, markdownEscape);
    // 4 : SUPPRESS_EMBEDS.
    return { body: { content: text, allowed_mentions: { parse: [] }, flags: 4 }, text };
  }
  if (tool === 'mattermost') {
    const text = markup(m, (s) => `**${markdownEscape(s)}**`, markdownEscape);
    return { body: { text }, text };
  }
  const text = markup(m, (s) => `*${s.replace(/\*/g, '')}*`, (s) => s);
  return { body: { text }, text };
}

function fits(tool: ChannelTool, r: { body: object; text: string }): boolean {
  const max = CHANNEL_LIMITS[tool];
  return (max.bytes === undefined || bytes(JSON.stringify(r.body)) <= max.bytes) && (max.chars === undefined || r.text.length <= max.chars);
}

/** Message raccourci à `perSection` lignes par rubrique, avec le nombre de lignes retirées écrit à sa place. */
function shorten(m: ChannelMessage, perSection: number, lineMax: number): { message: ChannelMessage; omitted: number } {
  let omitted = 0;
  const sections = m.sections.map((s) => {
    const lines = s.lines.slice(0, perSection).map((l) => oneLine(l, lineMax));
    const left = s.lines.length - lines.length;
    if (left <= 0) return { ...s, lines };
    omitted += left;
    return { ...s, lines: [...lines, `… et ${plural(left, 'autre ligne', 'autres lignes')} dans Project OS`] };
  });
  return { message: { ...m, sections }, omitted };
}

/** Rend le corps exact ; `null` : le texte de la personne est trop long pour cet outil. */
export function renderChannelMessage(tool: ChannelTool, message: ChannelMessage): RenderedMessage | null {
  const attempt = (m: ChannelMessage, omitted: number): RenderedMessage | null => {
    const clean = safe(m);
    const r = payload(tool, clean);
    return fits(tool, r) ? { body: JSON.stringify(r.body), readable: plain(clean), omitted } : null;
  };
  if (message.whole) return attempt(message, 0);
  for (const [lines, max] of [[20, 300], [12, 300], [8, 240], [5, 200], [3, 160], [1, 100]] as const) {
    const s = shorten(message, lines, max);
    const r = attempt(s.message, s.omitted);
    if (r) return r;
  }
  // Beaucoup de rubriques : seules les premières.
  const s = shorten({ ...message, sections: message.sections.slice(0, 5) }, 1, 100);
  return attempt(s.message, s.omitted + message.sections.slice(5).reduce((n, x) => n + x.lines.length, 0));
}

export const tooLongMessage = (tool: ChannelTool): string => {
  const max = CHANNEL_LIMITS[tool];
  const size = max.chars !== undefined ? `${max.chars.toLocaleString('fr-FR')} caractères` : `${Math.floor(max.bytes! / 1024)} Ko`;
  return `Ce texte est trop long pour ${CHANNEL_TOOL_LABELS[tool]} (${size} au plus) : raccourcissez-le. Rien n’a été envoyé.`;
};
