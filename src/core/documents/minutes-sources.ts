/**
 * Modèle de compte rendu de réunion — liste de sources FERMÉE (CR-MODELE étape 1, UC-32, UC-23, UC-25 ; contrat v3 écrit à
 * l'étape 0 dans le commentaire de `SourcePath`, `src/core/contracts/api/documents.ts`). Logique pure :
 * - marque « modèle de compte rendu » **déduite** des correspondances (C-d : rien n'est stocké, aucune colonne) ;
 * - catalogue des sources permises (`cr.*`, `reunion.*`, `project.name|code`, `generation.*`, liste `@cr.sections`) ;
 * - validation d'un modèle de compte rendu contre la liste fermée, et refus des sources réservées dans tout autre modèle ;
 * - résolution des valeurs depuis la **version publiée** du compte rendu (jamais le brouillon, jamais la liste vivante des
 *   participants) et la réunion lue par l'API.
 * Aucune valeur inventée : une source absente ou hors de la liste donne `null`, signalé dans le rapport. Aucun élément du
 * projet n'est jamais lu ici (aucune liste d'éléments, aucun champ de type `reference`).
 */
import {
  MINUTES_LIST_COLUMNS,
  MINUTES_REUNION_EXCLUDED_FIELD_TYPES,
  MINUTES_SCALAR_SOURCES,
  MINUTES_SECTIONS_LIST,
  MINUTES_SOURCE_PATTERNS,
  MINUTES_SOURCE_PREFIXES,
  MINUTES_TEMPLATE_OUTPUTS,
  type Binding,
  type BindingIssue,
  type GenerationReport,
  type ListSourceOption,
  type MissingValue,
  type SourceOption,
  type TemplateSlot,
} from '../contracts/api/documents';
import type { MeetingDetail, MinutesVersion } from '../contracts/api/meetings';
import type { FieldValue } from '../contracts/entities';
import { KEY_PATTERN, type FieldDef } from '../contracts/method';
import { formatDateFr, toIsoDate } from '../domain/dates';
import { displayValue } from '../domain/fields';
import { writtenNumber } from '../domain/number-format';
import { LIST_EMPTY } from './missing-marker';
import { writtenMarks } from './written-marks';
import type { NativeSpan } from '../contracts/api/documents-native';
import type { RenderCell, RenderModel } from './wordml';

/* ------------------------------------------------------------------ Service interne de rendu (point 7 du contrat) */

/**
 * Clé du service interne de rendu, inscrit par le module des documents à l'ouverture de l'espace (`session.service`,
 * précédent `PEOPLE_DIRECTORY_SERVICE`) ; appelé par `minutes-export.ts` à l'étape 2. Aucune méthode d'API nouvelle.
 */
export const MINUTES_RENDER_SERVICE = 'documents.minutesRender';

/** Lecture de la réunion **par l'API** (`ctx.app.call('meetings.get', …)`) : refus propagé tel quel. */
export type MinutesMeetingReader = (meetingId: string) => Promise<MeetingDetail>;

export type MinutesOutputFormat = 'docx' | 'odt' | 'pdf';

export interface MinutesRenderRequest {
  templateId: string;
  meetingId: string;
  /** Numéro de la version **publiée** du compte rendu. */
  version: number;
  format: MinutesOutputFormat;
}

export interface MinutesRendering {
  /** Octets du fichier produit (DOCX, ODT, ou PDF converti du rendu natif). */
  bytes: Uint8Array;
  extension: MinutesOutputFormat;
  /** Nom du modèle au moment du rendu, numéro de sa version publiée utilisée. */
  templateName: string;
  templateVersion: number;
  /** 8 premiers signes hexadécimaux du SHA-256 du rendu **natif** (DOCX ou ODT, avant toute conversion PDF). */
  digest: string;
  report: GenerationReport;
}

export interface MinutesRenderService {
  render(readMeeting: MinutesMeetingReader, request: MinutesRenderRequest): Promise<MinutesRendering>;
}

/* ------------------------------------------------------------------ Marque (C-d) */

/** Vrai si un chemin de valeur simple est réservé au modèle de compte rendu (`cr.`, `reunion.`). */
export function isMinutesSource(source: string): boolean {
  return MINUTES_SOURCE_PREFIXES.some((p) => source.startsWith(p));
}

/** Vrai si une correspondance nomme une source réservée au compte rendu (valeur `cr.*` / `reunion.*` ou liste `@cr.sections`). */
export function bindingUsesMinutes(b: Binding): boolean {
  return b.kind === 'scalar' ? isMinutesSource(b.source) : b.typeKey === MINUTES_SECTIONS_LIST;
}

/**
 * Marque déduite (C-d) : modèle sans rattachement dont les correspondances de la **dernière** version (brouillon s'il existe,
 * sinon publiée) nomment au moins une source de compte rendu. Un brouillon encore sans correspondance n'est pas marqué.
 */
export function isMinutesTemplate(methodKey: string | null | undefined, latestBindings: readonly Binding[]): boolean {
  return !methodKey && latestBindings.some(bindingUsesMinutes);
}

/** Formats de modèle admis pour un compte rendu (`docx`, `odt`) ; tout autre est refusé (variantes à macros comprises). */
export function minutesTemplateOutputs(format: string): readonly string[] | null {
  return (MINUTES_TEMPLATE_OUTPUTS as Record<string, readonly string[]>)[format] ?? null;
}

/* ------------------------------------------------------------------ Catalogue */

const SCALAR_LABELS: Record<(typeof MINUTES_SCALAR_SOURCES)[number], { label: string; group: string }> = {
  'cr.version': { label: 'Compte rendu — Numéro de version', group: 'Compte rendu publié' },
  'cr.publishedAt': { label: 'Compte rendu — Date de publication', group: 'Compte rendu publié' },
  'cr.publishedBy': { label: 'Compte rendu — Publié par', group: 'Compte rendu publié' },
  'cr.reason': { label: 'Compte rendu — Motif de correction', group: 'Compte rendu publié' },
  'cr.meetingType': { label: 'Compte rendu — Type de réunion', group: 'Compte rendu publié' },
  'cr.participants': { label: 'Compte rendu — Participants', group: 'Compte rendu publié' },
  'reunion.ref': { label: 'Réunion — Référence', group: 'Réunion' },
  'reunion.title': { label: 'Réunion — Objet', group: 'Réunion' },
  'reunion.date': { label: 'Réunion — Date', group: 'Réunion' },
  'reunion.state': { label: 'Réunion — Statut', group: 'Réunion' },
  'reunion.type': { label: 'Réunion — Type de réunion', group: 'Réunion' },
  'project.name': { label: 'Projet — Nom', group: 'Projet' },
  'project.code': { label: 'Projet — Code', group: 'Projet' },
  'generation.date': { label: 'Date de publication du compte rendu', group: 'Génération' },
  'generation.author': { label: 'Auteur de la publication', group: 'Génération' },
  'generation.version': { label: 'Numéro de version du compte rendu', group: 'Génération' },
};

const LIST_COLUMN_LABELS: Record<(typeof MINUTES_LIST_COLUMNS)[number], string> = { title: 'Titre de la section', body: 'Texte de la section', kind: 'Nature de la section', key: 'Clé de la section' };
const SECTIONS_LIST_LABEL = 'Sections du compte rendu publié';

/** Champ de la réunion lisible par un modèle de compte rendu (jamais un champ de type `reference`). */
export function readableMeetingField(f: FieldDef): boolean {
  return !(MINUTES_REUNION_EXCLUDED_FIELD_TYPES as readonly string[]).includes(f.type);
}

/**
 * Catalogue d'un modèle de compte rendu (`documents.sources` `{ usage: 'minutes' }`) : valeurs de la liste fermée, sections
 * de la réunion désignée (`cr.section.<clé>`) et champs de son type (hors `reference`) quand une réunion est donnée.
 */
export function minutesSourceCatalog(meeting?: { fields: readonly FieldDef[]; sections: readonly { key: string; title: string }[] }): { scalars: SourceOption[]; lists: ListSourceOption[] } {
  const scalars: SourceOption[] = MINUTES_SCALAR_SOURCES.map((s) => ({ source: s, ...SCALAR_LABELS[s] }));
  for (const s of meeting?.sections ?? []) scalars.push({ source: `${MINUTES_SOURCE_PATTERNS.section}${s.key}`, label: `Compte rendu — Section « ${s.title} »`, group: 'Compte rendu publié' });
  for (const f of (meeting?.fields ?? []).filter(readableMeetingField)) scalars.push({ source: `${MINUTES_SOURCE_PATTERNS.meetingField}${f.key}`, label: `Réunion — ${f.label}`, group: 'Réunion' });
  const lists: ListSourceOption[] = [{ typeKey: MINUTES_SECTIONS_LIST, label: SECTIONS_LIST_LABEL, columns: MINUTES_LIST_COLUMNS.map((c) => ({ source: c, label: LIST_COLUMN_LABELS[c], group: SECTIONS_LIST_LABEL })) }];
  return { scalars, lists };
}

/* ------------------------------------------------------------------ Validation */

type ParsedMinutesSource = { kind: 'scalar'; source: (typeof MINUTES_SCALAR_SOURCES)[number] } | { kind: 'section'; key: string } | { kind: 'meetingField'; key: string };

/** Chemin de la liste fermée, ou `null` s'il en sort (élément du projet, champ du projet, donnée dérivée, inconnu…). */
export function parseMinutesSource(source: string): ParsedMinutesSource | null {
  if ((MINUTES_SCALAR_SOURCES as readonly string[]).includes(source)) return { kind: 'scalar', source: source as (typeof MINUTES_SCALAR_SOURCES)[number] };
  for (const [kind, prefix] of [['section', MINUTES_SOURCE_PATTERNS.section], ['meetingField', MINUTES_SOURCE_PATTERNS.meetingField]] as const) {
    if (source.startsWith(prefix)) {
      const key = source.slice(prefix.length);
      return KEY_PATTERN.test(key) ? { kind, key } : null;
    }
  }
  return null;
}

const outOfList = (slot: string, what: string, detail?: string): BindingIssue => ({
  slot,
  severity: 'error',
  message: `« ${slot} » : ${what} hors de la liste fermée d’un modèle de compte rendu. Seuls la réunion, sa version publiée, le nom et le code du projet sont permis ; jamais un élément du projet.`,
  ...(detail ? { detail } : {}),
});

/**
 * Valide un modèle de compte rendu contre la liste fermée : format du modèle (`docx` ou `odt`), sources simples, liste
 * `@cr.sections` (filtre `all`, colonnes permises), emplacements sans correspondance. `meetingFields` : champs du type de
 * réunion, quand on les connaît (un champ de type `reference` y est refusé ; inconnu, il est accepté par sa forme et contrôlé
 * au rendu).
 */
export function validateMinutesBindings(bindings: readonly Binding[], slots: readonly TemplateSlot[], opts: { format: string; meetingFields?: readonly FieldDef[] }): BindingIssue[] {
  const issues: BindingIssue[] = [];
  if (!minutesTemplateOutputs(opts.format)) {
    issues.push({ slot: null, severity: 'error', message: `Un modèle de compte rendu est un document Word (.docx) ou OpenDocument texte (.odt) : le format « ${opts.format} » n’est pas admis (variantes à macros comprises).` });
  }
  const seen = new Set<string>();
  for (const b of bindings) {
    if (seen.has(b.slot)) issues.push({ slot: b.slot, severity: 'error', message: `« ${b.slot} » a plusieurs correspondances.` });
    seen.add(b.slot);
    const slot = slots.find((s) => s.slot === b.slot);
    if (!slot) {
      issues.push({ slot: b.slot, severity: 'warning', message: `« ${b.slot} » : correspondance sans emplacement dans le modèle (ignorée).` });
      continue;
    }
    if (slot.kind !== b.kind) {
      issues.push({ slot: b.slot, severity: 'error', message: slot.kind === 'list' ? `« ${b.slot} » est une liste dans le modèle : choisissez les sections du compte rendu.` : `« ${b.slot} » est une valeur simple dans le modèle : choisissez une donnée.` });
      continue;
    }
    if (b.kind === 'scalar') {
      const p = parseMinutesSource(b.source);
      if (!p) {
        issues.push(outOfList(b.slot, `la donnée « ${b.label || b.slot} » est`, b.source));
        continue;
      }
      if (p.kind === 'meetingField' && opts.meetingFields) {
        const f = opts.meetingFields.find((x) => x.key === p.key);
        if (f && !readableMeetingField(f)) issues.push(outOfList(b.slot, `le champ « ${f.label} » de la réunion (il nommerait un élément du projet) est`, f.key));
      }
      continue;
    }
    if (b.typeKey !== MINUTES_SECTIONS_LIST) {
      issues.push(outOfList(b.slot, `la liste « ${b.label || b.slot} » est`, b.typeKey));
      continue;
    }
    if (b.filter !== 'all') issues.push({ slot: b.slot, severity: 'error', message: `« ${b.slot} » : les sections du compte rendu se listent toutes (filtre « tous » seulement).` });
    for (const c of b.columns) {
      if (!(MINUTES_LIST_COLUMNS as readonly string[]).includes(c.source)) issues.push(outOfList(`${b.slot}.${c.column}`, `la donnée « ${c.label || c.column} » est`, c.source));
    }
    for (const col of slot.columns) {
      if (!b.columns.some((c) => c.column === col)) issues.push({ slot: b.slot, severity: 'error', message: `« ${b.slot}.${col} » : colonne du modèle sans correspondance.` });
    }
    for (const c of b.columns) {
      if (!slot.columns.includes(c.column)) issues.push({ slot: b.slot, severity: 'warning', message: `« ${b.slot}.${c.column} » : correspondance sans colonne dans le modèle (ignorée).` });
    }
  }
  for (const s of slots) {
    if (!bindings.some((b) => b.slot === s.slot)) issues.push({ slot: s.slot, severity: 'error', message: `L’emplacement « ${s.slot} » n’a pas de correspondance : reliez-le explicitement à une donnée.` });
  }
  return issues;
}

/** Refus des sources réservées au compte rendu dans un modèle ordinaire (rattaché à une méthode). */
export function reservedMinutesIssues(bindings: readonly Binding[]): BindingIssue[] {
  return bindings.filter(bindingUsesMinutes).map((b) => ({
    slot: b.slot,
    severity: 'error' as const,
    message: `« ${b.slot} » : la donnée « ${b.label || b.slot} » est réservée aux modèles de compte rendu de réunion, sans rattachement à une méthode. Elle est interdite dans un modèle de document du projet.`,
    detail: b.kind === 'scalar' ? b.source : b.typeKey,
  }));
}

/* ------------------------------------------------------------------ Résolution */

/** Données d'un rendu : la version publiée choisie et la réunion lue par l'API. */
export interface MinutesData {
  version: MinutesVersion;
  meeting: { ref: string; title: string; date: string | null; stateLabel: string | null; typeLabel: string | null; fields: Record<string, unknown>; fieldDefs: readonly FieldDef[]; /** Champ que la fiche montre mis en forme (D-1493). */ marked?: string | undefined };
  /** Libellé du type de réunion de la version (clé si le type n'est plus configuré). */
  versionTypeLabel: string;
  project: { name: string; code: string | null };
}

/** Réunion lue (`meetings.get`) + version publiée + identité du projet + champs et libellés de la méthode → données du rendu. */
export function minutesDataOf(detail: MeetingDetail, version: MinutesVersion, extra: { project: { name: string; code: string | null }; fieldDefs: readonly FieldDef[]; marked?: string | undefined; stateLabel: string | null }): MinutesData {
  return {
    version,
    meeting: {
      ref: detail.meeting.ref,
      title: detail.meeting.title,
      date: detail.date,
      stateLabel: extra.stateLabel,
      typeLabel: detail.meetingType.label,
      fields: detail.meeting.fields as Record<string, unknown>,
      fieldDefs: extra.fieldDefs,
      marked: extra.marked,
    },
    versionTypeLabel: version.meetingType === detail.meetingType.key ? detail.meetingType.label : version.meetingType,
    project: extra.project,
  };
}

interface Resolved {
  text: string | null;
  reason: string | null;
  /** Nombre sans sa présentation (voir `RenderCell`). */
  bare?: string;
  spans?: NativeSpan[];
}

const value = (text: string | null | undefined, emptyReason = 'Donnée non renseignée'): Resolved => (text === null || text === undefined || text.trim() === '' ? { text: null, reason: emptyReason } : { text, reason: null });
const isoDay = (ts: string) => toIsoDate(new Date(ts));

/** Valeur d'une source de la liste fermée ; hors de la liste : absente (jamais lue). */
export function resolveMinutesScalar(source: string, data: MinutesData): Resolved {
  const p = parseMinutesSource(source);
  if (!p) return { text: null, reason: 'Source hors de la liste fermée du compte rendu (non lue)' };
  const v = data.version;
  if (p.kind === 'section') {
    const s = v.sections.find((x) => x.key === p.key);
    return s ? value(s.body, 'Section vide dans la version publiée') : { text: null, reason: `Cette section n’existe pas dans la version ${v.version} publiée` };
  }
  if (p.kind === 'meetingField') {
    const f = data.meeting.fieldDefs.find((x) => x.key === p.key);
    if (!f) return { text: null, reason: 'Ce champ n’existe pas dans ce type de réunion' };
    if (!readableMeetingField(f)) return { text: null, reason: 'Champ de type référence : jamais lu par un modèle de compte rendu' };
    const raw = data.meeting.fields[f.key];
    if (raw === undefined || raw === null || raw === '' || (Array.isArray(raw) && raw.length === 0)) return { text: null, reason: 'Donnée non renseignée' };
    if (f.type === 'number' && typeof raw === 'number') return { ...value(displayValue(f, raw)), bare: writtenNumber({ type: 'number' }, raw) };
    if (f.key === data.meeting.marked && typeof raw === 'string') {
      const { text, spans } = writtenMarks(raw);
      return { ...value(text), ...(spans ? { spans } : {}) };
    }
    return value(displayValue(f, raw as FieldValue));
  }
  switch (p.source) {
    case 'cr.version':
    case 'generation.version':
      return value(String(v.version));
    case 'cr.publishedAt':
    case 'generation.date':
      return value(formatDateFr(isoDay(v.publishedAt)));
    case 'cr.publishedBy':
    case 'generation.author':
      return value(v.publishedBy);
    case 'cr.reason':
      return v.reason ? value(v.reason) : { text: null, reason: `Aucun motif de correction en version ${v.version}` };
    case 'cr.meetingType':
      return value(data.versionTypeLabel);
    case 'cr.participants': {
      // Version publiée seulement : jamais la liste vivante des participants de la réunion.
      const s = v.sections.find((x) => x.kind === 'participants');
      return s ? value(s.body, 'Section des participants vide dans la version publiée') : { text: null, reason: `Aucune section des participants dans la version ${v.version} publiée` };
    }
    case 'reunion.ref':
      return value(data.meeting.ref);
    case 'reunion.title':
      return value(data.meeting.title);
    case 'reunion.date':
      return value(data.meeting.date ? formatDateFr(data.meeting.date) : null);
    case 'reunion.state':
      return value(data.meeting.stateLabel);
    case 'reunion.type':
      return value(data.meeting.typeLabel);
    case 'project.name':
      return value(data.project.name);
    case 'project.code':
      return value(data.project.code);
  }
}

function resolveSectionColumn(source: string, s: MinutesVersion['sections'][number]): Resolved {
  switch (source) {
    case 'title':
      return value(s.title);
    case 'body':
      return value(s.body, 'Section vide dans la version publiée');
    case 'kind':
      return value(s.kind);
    case 'key':
      return value(s.key);
    default:
      return { text: null, reason: 'Colonne hors de la liste fermée du compte rendu (non lue)' };
  }
}

/** Modèle de rendu d'un compte rendu : seules les sources de la liste fermée sont lues ; tout le reste est absent, signalé. */
export function buildMinutesRenderModel(bindings: readonly Binding[], data: MinutesData): { model: RenderModel; missing: MissingValue[]; rows: Record<string, string[]> } {
  const model: RenderModel = { scalars: {}, lists: {} };
  const missing: MissingValue[] = [];
  const rows: Record<string, string[]> = {};
  for (const b of bindings) {
    const label = b.label || b.slot;
    if (b.kind === 'scalar') {
      const r = resolveMinutesScalar(b.source, data);
      model.scalars[b.slot] = { text: r.text, label, ...(r.bare !== undefined ? { bare: r.bare } : {}), ...(r.spans && r.text !== null ? { spans: r.spans } : {}), ...(r.text === null && b.empty ? { empty: b.empty } : {}) };
      if (r.text === null) missing.push({ slot: b.slot, rowKey: null, column: null, label, reason: r.reason ?? 'Valeur absente' });
      continue;
    }
    model.lists[b.slot] = { label, rows: [] };
    rows[b.slot] = [];
    if (b.typeKey !== MINUTES_SECTIONS_LIST) {
      missing.push({ slot: b.slot, rowKey: null, column: null, label, reason: 'Liste hors de la liste fermée du compte rendu (non lue)' });
      continue;
    }
    for (const s of data.version.sections) {
      const cells: Record<string, RenderCell> = {};
      for (const c of b.columns) {
        const r = resolveSectionColumn(c.source, s);
        const cellLabel = `${s.title} — ${c.label}`;
        cells[c.column] = { text: r.text, label: cellLabel, ...(r.text === null ? { empty: c.empty ?? LIST_EMPTY } : {}) };
        if (r.text === null) missing.push({ slot: b.slot, rowKey: s.key, column: c.column, label: cellLabel, reason: r.reason ?? 'Valeur absente' });
      }
      model.lists[b.slot]!.rows.push({ key: s.key, cells });
      rows[b.slot]!.push(s.key);
    }
  }
  return { model, missing, rows };
}
