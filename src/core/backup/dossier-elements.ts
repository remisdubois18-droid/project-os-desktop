/**
 * Index d'une archive de projet (`index.html`) : éléments du projet par type et réunions, lisibles sans Project OS. Fonctions pures,
 * sur les lignes déjà collectées et déjà privées de leurs colonnes retenues (`DOSSIER_WITHHELD_COLUMNS`) : une valeur retenue ne peut
 * pas réapparaître ici. Ce que l'index ne montre pas (commentaires, cases, liens, temps) est dit, et reste dans `dossier.json`.
 */
import type { FieldValues } from '../contracts/entities';
import type { FieldDef, MethodDefinition, ObjectTypeDef } from '../contracts/method';
import { MEETING_MODALITY_LABELS, type MeetingModality, type MinutesSection } from '../contracts/api/meetings';
import { halvesText } from '../domain/day-halves';
import { formatDateFr } from '../domain/dates';
import { displayValue } from '../domain/fields';
import { findState, findType, findWorkflow } from '../domain/method-model';
import { renderPlain } from '../domain/rich-text';
import { CONSTRAINT_LABELS, type ConstraintType } from '../domain/task-constraint';
import { pausesText, readPauses } from '../domain/task-pauses';
import { plural } from '../domain/text';
import { isLinkField, linkedIds } from '../domain/link-fields';
import { meetingTypeOf, resolveMeetingsConfig } from '../meetings/config';
import { readableNote } from '../meetings/note-text';
import { participantsBody } from '../meetings/minutes';
import { escapeXml } from '../documents/xml';

/** Ligne d'une table collectée, colonne → valeur. */
export type DossierRow = Readonly<Record<string, string | number | null>>;

export interface DossierElementsInput {
  def: MethodDefinition;
  items: readonly DossierRow[];
  /** Éléments montrés dans une autre partie de l'index (documents). */
  elsewhere: ReadonlySet<string>;
  meetings: readonly DossierRow[];
  agenda: readonly DossierRow[];
  participants: readonly DossierRow[];
  minutes: readonly DossierRow[];
}

export interface DossierTable {
  heading: string;
  columns: string[];
  rows: string[][];
}

export interface DossierMeeting {
  heading: string;
  facts: string[];
  participants: string;
  agenda: { title: string; notes: string }[];
  notes: string;
  /** Dernière version publiée du compte rendu, ou `null`. */
  minutes: { label: string; sections: { title: string; body: string }[] } | null;
}

export interface DossierElements {
  tables: DossierTable[];
  meetings: DossierMeeting[];
  /** Éléments et réunions à la corbeille, comptés seulement. */
  trashed: number;
}

const str = (v: string | number | null | undefined): string => (v === null || v === undefined ? '' : String(v));
const day = (v: string | number | null | undefined): string => (str(v) ? formatDateFr(str(v).slice(0, 10)) || str(v) : '');
const parse = <T>(text: string | number | null | undefined, fallback: T): T => {
  try {
    return (JSON.parse(str(text)) as T) ?? fallback;
  } catch {
    return fallback;
  }
};
const collator = new Intl.Collator('fr', { numeric: true, sensitivity: 'base' });
const byRef = (a: DossierRow, b: DossierRow) => collator.compare(str(a.ref), str(b.ref));

/** Éléments et réunions vivants, en mots : une table par type (une colonne vide pour tous n'est pas écrite), puis les réunions. */
export function dossierElements(input: DossierElementsInput): DossierElements {
  const { def } = input;
  const byId = new Map(input.items.map((i) => [str(i.id), i]));
  const name = (id: string): string => {
    const i = byId.get(id);
    return i ? `${str(i.ref)} — ${str(i.title)}` : '';
  };
  const value = (f: FieldDef, fields: FieldValues): string => {
    const v = fields[f.key];
    if (v === undefined || v === null || v === '') return '';
    if (isLinkField(f)) return linkedIds(v).map((id) => name(id) || 'élément retiré').join(', ');
    const text = displayValue(f, v);
    return f.type === 'longtext' ? renderPlain(text) : text;
  };
  const stateLabel = (i: DossierRow): string => findState(findWorkflow(def, str(i.type_key)), str(i.state) || null)?.label ?? '';
  const constraint = (i: DossierRow): string => {
    const label = CONSTRAINT_LABELS[str(i.constraint_type) as ConstraintType] as string | undefined;
    return label ? `${label} ${day(i.constraint_date)}`.trim() : '';
  };

  const meetingIds = new Set(input.meetings.map((m) => str(m.meeting_id)));
  const listed = input.items.filter((i) => !input.elsewhere.has(str(i.id)));
  const living = listed.filter((i) => i.deleted_at === null);
  const table = (heading: string, type: ObjectTypeDef | undefined, rows: DossierRow[]): DossierTable => {
    const fieldsOf = new Map(rows.map((r) => [r, parse<FieldValues>(r.fields, {})]));
    const columns: { label: string; value: (i: DossierRow) => string }[] = [
      { label: 'Référence', value: (i) => str(i.ref) },
      { label: type?.titleLabel ?? 'Titre', value: (i) => str(i.title) },
      { label: 'Statut', value: stateLabel },
      { label: 'Étape', value: (i) => def.phases.find((p) => p.key === i.phase)?.label ?? '' },
      ...(type?.fields ?? []).map((f) => ({ label: f.label, value: (i: DossierRow) => value(f, fieldsOf.get(i)!) })),
      { label: 'Avancement', value: (i) => (i.percent_complete ? `${str(i.percent_complete)} %` : '') },
      { label: 'Début réel', value: (i) => day(i.actual_start) },
      { label: 'Fin réelle', value: (i) => day(i.actual_end) },
      { label: 'Contrainte de date', value: constraint },
      { label: 'Date limite', value: (i) => day(i.deadline) },
      { label: 'Demi-journées', value: (i) => halvesText({ start: !!i.start_half, end: !!i.end_half }) },
      { label: 'Interruptions', value: (i) => pausesText(readPauses(str(i.pauses)) ?? []) },
      { label: 'Fait partie de', value: (i) => name(str(i.parent_id)) },
    ];
    const cells = rows.map((r) => columns.map((c) => c.value(r)));
    const kept = columns.map((_, n) => n < 2 || cells.some((r) => r[n] !== ''));
    return { heading: `${heading} (${rows.length})`, columns: columns.filter((_, n) => kept[n]).map((c) => c.label), rows: cells.map((r) => r.filter((_, n) => kept[n])) };
  };
  const others = living.filter((i) => !meetingIds.has(str(i.id)));
  const tables = def.objectTypes.flatMap((type) => {
    const rows = others.filter((i) => i.type_key === type.key).sort(byRef);
    return rows.length > 0 ? [table(type.pluralLabel, type, rows)] : [];
  });
  const unknown = others.filter((i) => !findType(def, str(i.type_key))).sort(byRef);
  if (unknown.length > 0) tables.push(table('Éléments d’un type que la méthode n’a plus', undefined, unknown));

  const config = resolveMeetingsConfig(def).config;
  const meetings = living
    .filter((i) => meetingIds.has(str(i.id)))
    .sort(byRef)
    .map((i): DossierMeeting => {
      const id = str(i.id);
      const own = <T extends DossierRow>(rows: readonly T[]) => rows.filter((r) => str(r.meeting_id) === id);
      const ordered = (rows: readonly DossierRow[]) => own(rows).sort((a, b) => Number(a.position) - Number(b.position));
      const d = own(input.meetings)[0]!;
      const fields = parse<FieldValues>(i.fields, {});
      const last = own(input.minutes).sort((a, b) => Number(b.version) - Number(a.version))[0];
      const fact = (label: string, text: string) => (text ? [`${label} : ${text}`] : []);
      return {
        heading: `${str(i.ref)} — ${str(i.title)}`,
        facts: [
          ...fact('Type', meetingTypeOf(config, str(d.meeting_type)).label),
          ...fact('Statut', stateLabel(i)),
          ...(findType(def, str(i.type_key))?.fields ?? []).flatMap((f) => fact(f.label, value(f, fields))),
          ...(d.start_time ? [`Horaire : de ${str(d.start_time)} à ${str(d.end_time)}`] : []),
          ...fact('À lire avant', readableNote(str(d.briefing))),
          ...fact('Modalité', MEETING_MODALITY_LABELS[str(d.modality) as MeetingModality] ?? ''),
        ],
        participants: participantsBody(ordered(input.participants).map((p) => ({ name: str(p.name), role: str(p.role) || null, attendance: str(p.attendance) }) as Parameters<typeof participantsBody>[0][number])),
        agenda: ordered(input.agenda).map((a) => ({ title: `${str(a.title) || name(str(a.item_id)) || 'Point sans titre'}${a.outcome === 'postponed' ? ' (reporté)' : ''}`, notes: readableNote(str(a.notes)) })),
        notes: readableNote(str(d.general_notes)),
        minutes: last
          ? {
              label: `Compte rendu, version ${str(last.version)}, publiée le ${day(last.published_at)} par ${str(last.published_by)}${last.reason ? ` (correction : ${str(last.reason)})` : ''}`,
              sections: parse<MinutesSection[]>(last.sections, []).map((s) => ({ title: s.title, body: s.body })),
            }
          : null,
      };
    });
  return { tables, meetings, trashed: listed.length - living.length };
}

/** Parties « Éléments » et « Réunions » de l'index : tout texte échappé, aucun lien. */
export function dossierElementsHtml(c: DossierElements): string {
  const e = escapeXml;
  const text = (body: string) => `<p class="texte">${e(body)}</p>`;
  const out = ['<h2 id="elements">Éléments du projet</h2>'];
  if (c.tables.length === 0) out.push(`<p>${e('Aucun élément dans ce projet.')}</p>`);
  for (const t of c.tables) {
    out.push(`<h3>${e(t.heading)}</h3>`, `<table><thead><tr>${t.columns.map((h) => `<th scope="col">${e(h)}</th>`).join('')}</tr></thead><tbody>`);
    for (const r of t.rows) out.push(`<tr>${r.map((v) => `<td>${e(v)}</td>`).join('')}</tr>`);
    out.push('</tbody></table>');
  }
  if (c.trashed > 0) out.push(`<p>${e(`${plural(c.trashed, 'élément à la corbeille n’est pas montré', 'éléments à la corbeille ne sont pas montrés')} ici.`)}</p>`);
  if (c.tables.length > 0) out.push(`<p>${e('Les commentaires, les cases à cocher, les étiquettes et les liens entre éléments sont dans dossier.json.')}</p>`);

  out.push('<h2 id="reunions">Réunions</h2>');
  if (c.meetings.length === 0) out.push(`<p>${e('Aucune réunion dans ce projet.')}</p>`);
  for (const m of c.meetings) {
    out.push(`<h3>${e(m.heading)}</h3>`, `<p>${e(m.facts.join(' · '))}</p>`);
    if (m.participants) out.push(text(m.participants));
    if (m.agenda.length > 0) {
      out.push(`<h4>${e('Ordre du jour')}</h4><ol>`);
      for (const a of m.agenda) out.push(`<li>${e(a.title)}${a.notes.trim() ? text(a.notes) : ''}</li>`);
      out.push('</ol>');
    }
    if (m.notes.trim()) out.push(`<h4>${e('Notes')}</h4>`, text(m.notes));
    if (m.minutes) {
      out.push(`<h4>${e(m.minutes.label)}</h4>`);
      for (const s of m.minutes.sections) out.push(`<p><strong>${e(s.title)}</strong></p>`, text(s.body.trim() || 'Aucun élément.'));
    }
  }
  return out.join('\n');
}
