/**
 * Lecture vCard (`.vcf`, versions 2.1, 3.0 et 4.0 ; RFC 2426 et RFC 6350) sans dépendance — lot R6 du chantier R
 * (EC-45, UC-06). Lecture unique du dépôt : réutilisée en lecture seule par le module Connecteurs (CardDAV, chantier M)
 * et par l'import (NOUVEAU-V7-10). Logique pure : le décodage des octets est fait par l'appelant (`decodeBytes`).
 *
 * Pris en charge : lignes repliées (espace ou tabulation en début de ligne), groupes (`item1.EMAIL`), paramètres
 * (`TYPE=work,voice`, valeurs entre guillemets, paramètres nus de la 2.1 `TEL;WORK;VOICE`), échappements (`\n`, `\,`,
 * `\;`, `\\`), valeurs structurées (`N`, `ADR`, `ORG`), quoted-printable de la 2.1 (UTF-8, ISO-8859-1 ou
 * Windows-1252), plusieurs fiches par fichier. Les valeurs binaires (`PHOTO`, `LOGO`, `SOUND`, `KEY` en base64) sont
 * gardées mais jamais décodées ni affichées. Une ligne hors fiche ou une fiche non terminée est signalée, jamais
 * ignorée en silence.
 */
import { decodeWindows1252 } from './encoding';
import type { CsvIssue, CsvTable } from './csv';

export interface VCardProperty {
  /** Ligne physique de début (1 = première ligne du fichier). */
  line: number;
  group: string | null;
  /** Nom en majuscules (`FN`, `EMAIL`…). */
  name: string;
  /** Paramètres en majuscules ; valeurs telles quelles (sans guillemets). Paramètres nus de la 2.1 rangés dans `TYPE`. */
  params: Record<string, string[]>;
  /** Valeur après décodage quoted-printable, échappements NON retirés (voir `vcardText`, `vcardParts`). */
  value: string;
}

export interface VCard {
  line: number;
  version: string | null;
  properties: VCardProperty[];
}

export interface VCardParseResult {
  cards: VCard[];
  issues: CsvIssue[];
}

/** Nombre maximal de fiches lues d'un fichier (au-delà : signalé, lecture arrêtée). */
export const MAX_VCARDS = 100_000;

const BINARY = new Set(['PHOTO', 'LOGO', 'SOUND', 'KEY']);
const BARE_ENCODINGS = new Set(['QUOTED-PRINTABLE', 'BASE64', 'B', '8BIT', '7BIT']);
const BARE_CHARSET = /^(UTF-8|ISO-8859-1|WINDOWS-1252|US-ASCII)$/;

/** Découpe `texte` sur `sep` hors échappement (`\` précédant) ; les échappements sont conservés. */
function splitUnescaped(value: string, sep: string): string[] {
  const out: string[] = [];
  let cur = '';
  for (let i = 0; i < value.length; i++) {
    const c = value[i]!;
    if (c === '\\' && i + 1 < value.length) {
      cur += c + value[i + 1]!;
      i++;
    } else if (c === sep) {
      out.push(cur);
      cur = '';
    } else cur += c;
  }
  out.push(cur);
  return out;
}

/** Retire les échappements vCard : `\n` et `\N` → retour à la ligne, `\,` `\;` `\:` `\\` → caractère. */
export function unescapeVCard(value: string): string {
  return value.replace(/\\([nN,;:\\])/g, (_, c: string) => (c === 'n' || c === 'N' ? '\n' : c));
}

const UTF8 = new TextEncoder();

function decodeQuotedPrintable(value: string, charset: string): string {
  const bytes: number[] = [];
  for (let i = 0; i < value.length; i++) {
    const c = value[i]!;
    if (c === '=' && /^[0-9A-Fa-f]{2}$/.test(value.slice(i + 1, i + 3))) {
      bytes.push(parseInt(value.slice(i + 1, i + 3), 16));
      i += 2;
    } else {
      const code = c.charCodeAt(0);
      if (code < 0x80) bytes.push(code);
      else for (const b of UTF8.encode(c)) bytes.push(b);
    }
  }
  const data = Uint8Array.from(bytes);
  if (charset === 'ISO-8859-1' || charset === 'WINDOWS-1252') return decodeWindows1252(data);
  return new TextDecoder('utf-8').decode(data);
}

/** Sépare `NOM;PARAMS:VALEUR` en respectant les guillemets des paramètres. */
function splitContentLine(line: string): { head: string; value: string } | null {
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i]!;
    if (c === '"') quoted = !quoted;
    else if (c === ':' && !quoted) return { head: line.slice(0, i), value: line.slice(i + 1) };
  }
  return null;
}

function parseHead(head: string): { group: string | null; name: string; params: Record<string, string[]> } {
  const parts: string[] = [];
  let cur = '';
  let quoted = false;
  for (const c of head) {
    if (c === '"') quoted = !quoted;
    if (c === ';' && !quoted) {
      parts.push(cur);
      cur = '';
    } else cur += c;
  }
  parts.push(cur);
  const full = parts.shift()!.trim();
  const dot = full.lastIndexOf('.');
  const group = dot > 0 ? full.slice(0, dot) : null;
  const name = (dot > 0 ? full.slice(dot + 1) : full).toUpperCase();
  const params: Record<string, string[]> = {};
  const add = (k: string, v: string) => (params[k] ??= []).push(v);
  for (const p of parts) {
    const eq = p.indexOf('=');
    if (eq < 0) {
      // Paramètre nu de la 2.1 : encodage, jeu de caractères ou type.
      const bare = p.trim().toUpperCase();
      if (!bare) continue;
      if (BARE_ENCODINGS.has(bare)) add('ENCODING', bare);
      else if (BARE_CHARSET.test(bare)) add('CHARSET', bare);
      else add('TYPE', bare.toLowerCase());
      continue;
    }
    const key = p.slice(0, eq).trim().toUpperCase();
    // Valeurs multiples séparées par des virgules hors guillemets ; guillemets retirés.
    let v = '';
    let q = false;
    const raw = p.slice(eq + 1);
    for (const c of raw) {
      if (c === '"') q = !q;
      else if (c === ',' && !q) {
        add(key, key === 'TYPE' ? v.toLowerCase() : v);
        v = '';
      } else v += c;
    }
    add(key, key === 'TYPE' ? v.toLowerCase() : v);
  }
  // `TYPE="work,voice"` (4.0) : valeurs multiples entre guillemets.
  if (params.TYPE) params.TYPE = params.TYPE.flatMap((t) => t.split(',')).map((t) => t.trim()).filter(Boolean);
  return { group, name, params };
}

/** Lignes logiques : repli (espace ou tabulation en début de ligne) et lignes quoted-printable coupées par `=` final
 * (2.1). Linéaire (revue MC10-R-2) : morceaux accumulés puis joints une fois ; nature quoted-printable établie une
 * seule fois, sur l'en-tête de la ligne logique. */
function logicalLines(text: string): { line: number; text: string }[] {
  const physical = text.split(/\r\n|\n|\r/);
  const out: { line: number; parts: string[]; qp: boolean; softBreak: boolean }[] = [];
  for (let i = 0; i < physical.length; i++) {
    const l = physical[i]!;
    const prev = out[out.length - 1];
    if (prev && (l.startsWith(' ') || l.startsWith('\t'))) {
      prev.parts.push(l.slice(1));
      prev.softBreak = prev.qp && l.endsWith('=');
      continue;
    }
    // Quoted-printable : une ligne qui finit par `=` continue sur la suivante (retour à la ligne doux).
    if (prev && prev.softBreak) {
      const last = prev.parts.length - 1;
      prev.parts[last] = prev.parts[last]!.slice(0, -1);
      prev.parts.push(l);
      prev.softBreak = l.endsWith('=');
      continue;
    }
    const colon = l.indexOf(':');
    const qp = colon > 0 && /QUOTED-PRINTABLE/i.test(l.slice(0, colon));
    out.push({ line: i + 1, parts: [l], qp, softBreak: qp && l.endsWith('=') });
  }
  return out.map((x) => ({ line: x.line, text: x.parts.join('') }));
}

/** Taille maximale du texte d'un fichier de contacts lu (au-delà : refusé, message lisible). */
export const MAX_VCARD_TEXT = 20 * 1024 * 1024;

export function parseVCards(text: string): VCardParseResult {
  const cards: VCard[] = [];
  const issues: CsvIssue[] = [];
  let current: VCard | null = null;
  let depth = 0; // fiches imbriquées (AGENT de la 2.1) : propriétés gardées dans la fiche englobante
  if (text.length > MAX_VCARD_TEXT) {
    return { cards, issues: [{ line: 0, message: `Fichier de contacts trop volumineux (plus de ${MAX_VCARD_TEXT / 1024 / 1024} Mo de texte) : rien n’a été lu.` }] };
  }
  for (const { line, text: l } of logicalLines(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text)) {
    if (!l.trim()) continue;
    const split = splitContentLine(l);
    if (!split) {
      issues.push({ line, message: `Ligne ${line} : ligne vCard sans « : », ignorée.` });
      continue;
    }
    const { group, name, params } = parseHead(split.head);
    if (name === 'BEGIN' && split.value.trim().toUpperCase() === 'VCARD') {
      if (current) {
        depth++;
        continue;
      }
      if (cards.length >= MAX_VCARDS) {
        issues.push({ line, message: `Plus de ${MAX_VCARDS} fiches : lecture arrêtée à la ligne ${line}.` });
        break;
      }
      current = { line, version: null, properties: [] };
      continue;
    }
    if (name === 'END' && split.value.trim().toUpperCase() === 'VCARD') {
      if (depth > 0) {
        depth--;
        continue;
      }
      if (!current) issues.push({ line, message: `Ligne ${line} : fin de fiche sans début, ignorée.` });
      else cards.push(current);
      current = null;
      continue;
    }
    if (!current) {
      issues.push({ line, message: `Ligne ${line} : propriété « ${name} » hors d'une fiche (BEGIN:VCARD), ignorée.` });
      continue;
    }
    let value = split.value;
    const encoding = (params.ENCODING?.[0] ?? '').toUpperCase();
    if (encoding === 'QUOTED-PRINTABLE') value = decodeQuotedPrintable(value, (params.CHARSET?.[0] ?? 'UTF-8').toUpperCase());
    if (name === 'VERSION') current.version = value.trim();
    current.properties.push({ line, group, name, params, value });
  }
  if (current) {
    issues.push({ line: current.line, message: `Ligne ${current.line} : fiche non terminée (END:VCARD absent) ; lue jusqu'à la fin du fichier.` });
    cards.push(current);
  }
  return { cards, issues };
}

/** Valeur texte d'une propriété (échappements retirés). */
export function vcardText(p: VCardProperty): string {
  return unescapeVCard(p.value);
}

/** Composantes d'une valeur structurée (`N`, `ADR`, `ORG`), échappements retirés. */
export function vcardParts(p: VCardProperty): string[] {
  return splitUnescaped(p.value, ';').map(unescapeVCard);
}

/** Valeurs multiples (`CATEGORIES`, `NICKNAME`), échappements retirés. */
export function vcardList(p: VCardProperty): string[] {
  return splitUnescaped(p.value, ',')
    .map((v) => unescapeVCard(v).trim())
    .filter(Boolean);
}

export interface VCardContact {
  line: number;
  version: string | null;
  fullName: string;
  familyName: string;
  givenName: string;
  organization: string;
  title: string;
  role: string;
  emails: string[];
  phones: { value: string; types: string[] }[];
  addresses: string[];
  note: string;
  uid: string;
  categories: string[];
  /** Propriétés binaires présentes (jamais décodées). */
  binary: string[];
}

const first = (card: VCard, name: string) => card.properties.find((p) => p.name === name);
/** Préférée d'abord (`PREF=1` en 4.0, `TYPE=pref` en 2.1 et 3.0), sinon ordre du fichier. */
function byPreference(list: VCardProperty[]): VCardProperty[] {
  const pref = (p: VCardProperty) => (p.params.TYPE?.includes('pref') || p.params.PREF?.length ? 0 : 1);
  return [...list].sort((a, b) => pref(a) - pref(b));
}

/** Contact lisible d'une fiche : champs usuels ; rien n'est déduit au-delà de ce que la fiche contient. */
export function vcardContact(card: VCard): VCardContact {
  const n = first(card, 'N');
  const parts = n ? vcardParts(n) : [];
  const fn = first(card, 'FN');
  const org = first(card, 'ORG');
  const fullName = fn ? vcardText(fn).trim() : [parts[3], parts[1], parts[2], parts[0], parts[4]].filter((x) => x && x.trim()).join(' ').trim();
  return {
    line: card.line,
    version: card.version,
    fullName,
    familyName: (parts[0] ?? '').trim(),
    givenName: (parts[1] ?? '').trim(),
    organization: org ? vcardParts(org).map((x) => x.trim()).filter(Boolean).join(' — ') : '',
    title: first(card, 'TITLE') ? vcardText(first(card, 'TITLE')!).trim() : '',
    role: first(card, 'ROLE') ? vcardText(first(card, 'ROLE')!).trim() : '',
    emails: byPreference(card.properties.filter((p) => p.name === 'EMAIL')).map((p) => vcardText(p).trim()).filter(Boolean),
    phones: byPreference(card.properties.filter((p) => p.name === 'TEL'))
      .map((p) => ({ value: vcardText(p).replace(/^tel:/i, '').trim(), types: (p.params.TYPE ?? []).filter((t) => t !== 'pref') }))
      .filter((t) => t.value),
    addresses: card.properties
      .filter((p) => p.name === 'ADR')
      .map((p) => {
        // ADR : boîte postale ; complément ; rue ; ville ; région ; code postal ; pays.
        const a = vcardParts(p).map((x) => x.trim());
        return [a[0], a[1], a[2], [a[5], a[3]].filter(Boolean).join(' '), a[4], a[6]].filter((x) => x && x.trim()).join(', ');
      })
      .filter(Boolean),
    note: card.properties
      .filter((p) => p.name === 'NOTE')
      .map((p) => vcardText(p))
      .join('\n'),
    uid: first(card, 'UID') ? vcardText(first(card, 'UID')!).trim() : '',
    categories: card.properties.filter((p) => p.name === 'CATEGORIES').flatMap(vcardList),
    binary: [...new Set(card.properties.filter((p) => BINARY.has(p.name)).map((p) => p.name))],
  };
}

export const VCARD_TABLE_HEADERS = [
  'Nom complet',
  'Nom',
  'Prénom',
  'Organisation',
  'Fonction',
  'Rôle',
  'Courriel',
  'Autres courriels',
  'Téléphone',
  'Autres téléphones',
  'Adresse',
  'Catégories',
  'Note',
  'Identifiant',
] as const;

/** Tableau d'import (une fiche = une ligne), au même format que la lecture CSV : mêmes correspondances et contrôles. */
export function vcardTable(result: VCardParseResult): CsvTable {
  const rows: CsvTable['rows'] = result.cards.map((card) => {
    const c = vcardContact(card);
    const phone = (t: { value: string; types: string[] }) => (t.types.length ? `${t.value} (${t.types.join(', ')})` : t.value);
    return {
      line: c.line,
      cells: [
        c.fullName,
        c.familyName,
        c.givenName,
        c.organization,
        c.title,
        c.role,
        c.emails[0] ?? '',
        c.emails.slice(1).join(' ; '),
        c.phones[0] ? phone(c.phones[0]) : '',
        c.phones.slice(1).map(phone).join(' ; '),
        c.addresses.join(' | '),
        c.categories.join(', '),
        c.note,
        c.uid,
      ],
      issue: !c.fullName && !c.organization && c.emails.length === 0 ? `Ligne ${c.line} : fiche sans nom, organisation ni courriel.` : null,
    };
  });
  return { headers: [...VCARD_TABLE_HEADERS], headerLine: 0, rows, emptyLines: 0, issues: result.issues };
}
