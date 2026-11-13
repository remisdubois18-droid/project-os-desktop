/**
 * Assistants facultatifs (UC-41 ; D-07, D-08) : un assistant prépare une requête explicite, lit la réponse du modèle
 * et en tire des **propositions** (jamais une écriture de l'état officiel) ; un humain les valide ou les rejette par
 * le mécanisme du noyau (`proposals.accept`, `proposals.reject`). Le produit reste complet sans assistant.
 *
 * Premier assistant : « Réunion — actions » : propositions d'actions à partir d'un compte rendu **saisi ou collé** par
 * l'utilisateur. Les données envoyées sont exactement ce texte et les consignes ci-dessous, montrés avant l'envoi.
 */
import { isIsoDate } from '../domain/dates';
import type { FieldValues } from '../contracts/entities';
import type { ObjectTypeDef } from '../contracts/method';
import type { AssistantRequest } from './protocols';

export const ASSISTANT_KINDS = ['meeting-actions'] as const;
export type AssistantKind = (typeof ASSISTANT_KINDS)[number];

export interface AssistantDefinition {
  kind: AssistantKind;
  label: string;
  description: string;
  /** Genres de données envoyées au fournisseur (affichés avant activation et avant chaque envoi). */
  dataSent: string[];
  /** Trait des types d'objet proposés comme cible. */
  targetTrait: 'action';
}

export const ASSISTANTS: readonly AssistantDefinition[] = [
  {
    kind: 'meeting-actions',
    label: 'Réunion — actions',
    description: 'Propose des actions à partir d’un compte rendu : chaque action est une proposition à valider ou rejeter, rien n’est créé sans vous.',
    dataSent: [
      'le texte du compte rendu que vous saisissez ou collez, ou la transcription que vous choisissez',
      'des consignes fixes (ci-dessous), sans aucune autre donnée du projet',
    ],
    targetTrait: 'action',
  },
];

/** Taille maximale du texte envoyé en une requête (caractères) ; au-delà, découpage (`splitForAssistant`). */
export const ASSISTANT_MAX_INPUT = 20_000;
/** Taille maximale d'un texte envoyé en plusieurs parties (transcription longue, mission 2). */
export const ASSISTANT_MAX_TOTAL = 200_000;

/**
 * Découpage d'un texte long en parties d'au plus `max` caractères (mission 2, D2-7) : aux paragraphes, sinon aux
 * phrases, sinon à la limite ; aucune partie vide ; l'ordre est conservé ; aucun caractère n'est perdu hors des
 * espaces de coupure.
 */
export function splitForAssistant(text: string, max = ASSISTANT_MAX_INPUT): string[] {
  const t = text.trim();
  if (t.length <= max) return [t];
  const pieces: string[] = [];
  const pushPiece = (p: string) => {
    let rest = p;
    while (rest.length > max) {
      const head = rest.slice(0, max);
      const cut = Math.max(head.lastIndexOf('. '), head.lastIndexOf('\n'), head.lastIndexOf(' '));
      const at = cut > max / 2 ? cut + 1 : max;
      pieces.push(rest.slice(0, at).trim());
      rest = rest.slice(at).trim();
    }
    if (rest) pieces.push(rest);
  };
  for (const para of t.split(/\n\s*\n/)) pushPiece(para.trim());
  // Regroupe les paragraphes courts tant que la partie reste sous la limite.
  const chunks: string[] = [];
  for (const p of pieces) {
    if (!p) continue;
    const last = chunks[chunks.length - 1];
    if (last !== undefined && last.length + 2 + p.length <= max) chunks[chunks.length - 1] = `${last}\n\n${p}`;
    else chunks.push(p);
  }
  return chunks;
}

/** Fusion des actions de plusieurs parties : doublons (même titre, casse et espaces ignorés) retirés, premier gardé. */
export function mergeActions(parts: ParsedActions[]): ParsedActions {
  const seen = new Set<string>();
  const actions: ProposedAction[] = [];
  const warnings: string[] = [];
  let dropped = 0;
  for (const p of parts) {
    warnings.push(...p.warnings);
    for (const a of p.actions) {
      const key = a.title.toLowerCase().replace(/\s+/g, ' ').trim();
      if (seen.has(key)) {
        dropped++;
        continue;
      }
      seen.add(key);
      if (actions.length >= ASSISTANT_MAX_PROPOSALS) {
        warnings.push(`« ${a.title} » ignorée : ${ASSISTANT_MAX_PROPOSALS} propositions au plus par envoi.`);
        continue;
      }
      actions.push(a);
    }
  }
  if (dropped) warnings.push(`${dropped > 1 ? `${dropped} actions en double entre les parties du texte : non reprises` : '1 action en double entre les parties du texte : non reprise'}.`);
  return { actions, warnings };
}
/** Nombre maximal de propositions tirées d'une réponse. */
export const ASSISTANT_MAX_PROPOSALS = 50;

export const MEETING_ACTIONS_SYSTEM = [
  'Tu aides à préparer le suivi d’une réunion. À partir du compte rendu fourni, liste les actions à mener.',
  'Réponds uniquement par un objet JSON de la forme :',
  '{"actions":[{"title":"…","assignee":"… ou null","due":"AAAA-MM-JJ ou null","excerpt":"passage du compte rendu qui justifie l’action"}]}',
  'N’invente ni responsable ni échéance absents du texte : mets null. Si aucune action n’apparaît, réponds {"actions":[]}.',
].join('\n');

export function meetingActionsRequest(text: string, maxTokens: number): AssistantRequest {
  return { system: MEETING_ACTIONS_SYSTEM, messages: [{ role: 'user', content: `Compte rendu :\n\n${text}` }], maxTokens };
}

export interface ProposedAction {
  title: string;
  fields: FieldValues;
  excerpt: string | null;
  /** Position UTF-16 dans la partie réellement envoyée, calculée localement, jamais crue sur parole. */
  citation?: { part: number; start: number; end: number };
}

export interface ParsedActions {
  actions: ProposedAction[];
  /** Éléments de la réponse ignorés ou valeurs non retenues, avec la raison. */
  warnings: string[];
}

/** Premier objet JSON de la réponse (bloc ```json toléré), `null` s'il n'y en a pas. */
export function extractJsonObject(text: string): unknown {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(text);
  const candidates = [fenced?.[1], text];
  for (const c of candidates) {
    if (!c) continue;
    const start = c.indexOf('{');
    const end = c.lastIndexOf('}');
    if (start < 0 || end <= start) continue;
    try {
      return JSON.parse(c.slice(start, end + 1)) as unknown;
    } catch {
      /* suivant */
    }
  }
  return null;
}

const str = (v: unknown, max: number): string | null => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);

/**
 * Propositions tirées de la réponse, pour le type d'objet visé : titre ; échéance (rôle `due`, champ date) et
 * responsable (rôle `assignee`, champ texte ou personne) seulement si le type les déclare et si la valeur est valide.
 * `null` si la réponse n'est pas exploitable.
 */
export function parseMeetingActions(text: string, type: ObjectTypeDef, source?: { text: string; part: number }): ParsedActions | null {
  const json = extractJsonObject(text);
  if (!json || typeof json !== 'object' || !Array.isArray((json as { actions?: unknown }).actions)) return null;
  const raw = (json as { actions: unknown[] }).actions;
  const warnings: string[] = [];
  const dueField = type.roles?.due ? type.fields.find((f) => f.key === type.roles!.due && f.type === 'date') : undefined;
  const assigneeField = type.roles?.assignee ? type.fields.find((f) => f.key === type.roles!.assignee && (f.type === 'text' || f.type === 'person')) : undefined;
  const actions: ProposedAction[] = [];
  raw.forEach((entry, i) => {
    const e = entry && typeof entry === 'object' ? (entry as Record<string, unknown>) : {};
    const title = str(e.title, 500);
    if (!title) {
      warnings.push(`Élément ${i + 1} ignoré : aucun titre.`);
      return;
    }
    if (actions.length >= ASSISTANT_MAX_PROPOSALS) {
      warnings.push(`Élément ${i + 1} ignoré : ${ASSISTANT_MAX_PROPOSALS} propositions au plus par envoi.`);
      return;
    }
    const fields: FieldValues = {};
    const due = str(e.due, 10);
    if (due) {
      if (!dueField) warnings.push(`« ${title} » : échéance « ${due} » non reprise (le type ne déclare pas de champ d’échéance).`);
      else if (!isIsoDate(due)) warnings.push(`« ${title} » : échéance « ${due} » non reprise (date AAAA-MM-JJ attendue).`);
      else fields[dueField.key] = due;
    }
    const assignee = str(e.assignee, 200);
    if (assignee && assignee.toLowerCase() !== 'null') {
      if (!assigneeField) warnings.push(`« ${title} » : responsable « ${assignee} » non repris (le type ne déclare pas de champ de responsable).`);
      else fields[assigneeField.key] = assignee;
    }
    let excerpt = str(e.excerpt, 2000);
    let citation: ProposedAction['citation'];
    if (source) {
      const start = excerpt ? source.text.indexOf(excerpt) : -1;
      if (start < 0) {
        warnings.push(`« ${title} » : citation ${excerpt ? 'non retrouvée mot pour mot dans la partie envoyée, retirée' : 'absente'} ; vérifiez la justification avant de valider.`);
        excerpt = null;
      } else {
        citation = { part: source.part, start, end: start + excerpt!.length };
      }
    }
    actions.push({ title, fields, excerpt, ...(citation ? { citation } : {}) });
  });
  return { actions, warnings };
}
