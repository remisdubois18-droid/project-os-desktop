/**
 * Configuration des réunions : bloc `modules.meetings` d'une définition de méthode (UC-32).
 * En l'absence de bloc, la configuration par défaut ci-dessous s'applique (un type générique).
 * Un bloc invalide n'empêche pas de travailler : la configuration par défaut est utilisée et
 * les problèmes sont retournés pour être affichés.
 */
import { z } from 'zod';
import {
  MINUTES_SECTION_KINDS,
  type MinutesSectionKind,
  type MeetingsConfig,
  type MeetingsConfigState,
  type MeetingTypeConfig,
} from '../contracts/api/meetings';
import type { Issue } from '../contracts/errors';
import { KEY_PATTERN, type MethodDefinition } from '../contracts/method';

export const MEETINGS_MODULE_ID = 'meetings';

/** Libellés des natures de section de compte rendu (CH-15 : une seule table, lue par le Studio et le module). */
export const MINUTES_KIND_LABELS: Record<MinutesSectionKind, string> = {
  participants: 'Participants',
  agenda: 'Ordre du jour',
  facts: 'Faits et échanges',
  validated: 'Décisions et actions validées',
  pending: 'Propositions en attente',
  rejected: 'Propositions écartées',
  uncertain: 'Points incertains',
  free: 'Texte libre',
  items: 'Liste d’éléments d’un type',
};

const keySchema = z.string().regex(KEY_PATTERN, 'Clé invalide : minuscules, chiffres et « _ », commençant par une lettre.');
const labelSchema = z.string().trim().min(1, 'Libellé obligatoire.').max(120);

export const MinutesItemsOptionsSchema = z.strictObject({
  typeKey: keySchema,
  states: z.array(keySchema).max(50).optional(),
  linkKind: z.string().trim().min(1).max(80).optional(),
  fields: z.array(keySchema).max(30).optional(),
});

export const MinutesSectionConfigSchema = z
  .strictObject({
    key: keySchema,
    kind: z.enum(MINUTES_SECTION_KINDS),
    title: labelSchema,
    items: MinutesItemsOptionsSchema.optional(),
  })
  .superRefine((s, ctx) => {
    if (s.kind === 'items' && !s.items) ctx.addIssue({ code: 'custom', path: ['items'], message: 'Une section « liste d’éléments » indique le type d’élément à lister.' });
    if (s.kind !== 'items' && s.items) ctx.addIssue({ code: 'custom', path: ['items'], message: 'Les options de liste d’éléments ne s’appliquent qu’à une section « liste d’éléments ».' });
  });

export const MeetingTypeConfigSchema = z.strictObject({
  key: keySchema,
  label: labelSchema,
  description: z.string().max(2000).optional(),
  sections: z.array(MinutesSectionConfigSchema).min(1, 'Au moins une section de compte rendu.').max(30),
  agenda: z.array(z.string().trim().min(1).max(500)).max(50).optional(),
});

export const MeetingsConfigSchema = z.strictObject({
  meetingTypes: z.array(MeetingTypeConfigSchema).min(1, 'Au moins un type de réunion.').max(50),
  /** Option de la méthode (SM-20, ARB-R-30) : `false` désactive le contrôle des présences ; absente, il reste actif. */
  attendanceCheck: z.boolean().optional(),
});

/** Choix de la sorte de réunion, offert au noyau par le module Réunions (D-768) : une réunion créée d'office prend celle de la méthode. */
export const MEETING_TYPE_SERVICE = 'meetings.setType';
export type MeetingTypeSetter = (meetingId: string, meetingType: string) => void;

/** Type générique appliqué quand la méthode ne configure pas les réunions. */
export const DEFAULT_MEETING_TYPE: MeetingTypeConfig = {
  key: 'generique',
  label: 'Réunion',
  description: 'Type de réunion par défaut (aucune configuration dans la méthode).',
  sections: [
    { key: 'participants', kind: 'participants', title: 'Participants' },
    { key: 'faits', kind: 'facts', title: 'Faits et échanges' },
    { key: 'valide', kind: 'validated', title: 'Décisions et actions validées' },
    { key: 'en_attente', kind: 'pending', title: 'Propositions en attente' },
    { key: 'incertain', kind: 'uncertain', title: 'Points incertains' },
  ],
};

export const DEFAULT_MEETINGS_CONFIG: MeetingsConfig = { meetingTypes: [DEFAULT_MEETING_TYPE] };

/** Validation structurelle et cohérence (clés uniques). */
export function validateMeetingsConfig(block: unknown): { config: MeetingsConfig | null; issues: Issue[] } {
  const parsed = MeetingsConfigSchema.safeParse(block);
  if (!parsed.success) {
    return {
      config: null,
      issues: parsed.error.issues.map((i) => ({ path: ['modules', 'meetings', ...i.path.map(String)].join('.'), message: i.message })),
    };
  }
  const issues: Issue[] = [];
  const seen = new Set<string>();
  parsed.data.meetingTypes.forEach((t, i) => {
    if (seen.has(t.key)) issues.push({ path: `modules.meetings.meetingTypes.${i}.key`, message: `Type de réunion en double : ${t.key}.` });
    seen.add(t.key);
    const sections = new Set<string>();
    t.sections.forEach((s, j) => {
      if (sections.has(s.key)) {
        issues.push({ path: `modules.meetings.meetingTypes.${i}.sections.${j}.key`, message: `Section en double dans « ${t.label} » : ${s.key}.` });
      }
      sections.add(s.key);
    });
  });
  return issues.length ? { config: null, issues } : { config: parsed.data as MeetingsConfig, issues: [] };
}

/** Configuration effective pour une méthode. */
export function resolveMeetingsConfig(def: MethodDefinition): MeetingsConfigState {
  const block = def.modules?.[MEETINGS_MODULE_ID];
  if (block === undefined) return { config: DEFAULT_MEETINGS_CONFIG, source: 'default', issues: [] };
  const { config, issues } = validateMeetingsConfig(block);
  return config ? { config, source: 'method', issues: [] } : { config: DEFAULT_MEETINGS_CONFIG, source: 'default', issues };
}

/** Type de réunion par clé ; type par défaut de la configuration si la clé est inconnue. */
export function meetingTypeOf(config: MeetingsConfig, key: string | null | undefined): MeetingTypeConfig {
  return config.meetingTypes.find((t) => t.key === key) ?? config.meetingTypes[0] ?? DEFAULT_MEETING_TYPE;
}
