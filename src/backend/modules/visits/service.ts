/**
 * Notes prises sur un téléphone pendant une visite (D-1131, UC-16). La page à emporter est écrite ici ; le fichier qu'elle rend vient de
 * l'extérieur : lu dans des bornes, relu par la personne, puis importé. Réserves et constats entrent d'un seul bloc ; les photos suivent une à une,
 * et celle qui échoue est nommée. Le même fichier importé de nouveau n'ajoute que ce qui manque.
 */
import { randomBytes } from 'node:crypto';
import type { ApiParsedParams, ApiResult } from '../../../core/contracts/api';
import type { FieldNotesImported, FieldNotesPreview } from '../../../core/contracts/api/visits';
import type { Item, Project } from '../../../core/contracts/entities';
import { PosError } from '../../../core/contracts/errors';
import type { MethodDefinition } from '../../../core/contracts/method';
import { toIsoDate } from '../../../core/domain/dates';
import { fieldNotesProblem, fieldSheet, parseFieldNotes, planFieldNotes, resolveVisitsConfig, type FieldNotesBefore, type FieldNotesFile, type FieldNotesPlan, type VisitsConfig } from '../../../core/visits';
import { prepareExportTarget, writeExportFile } from '../../util/export-target';
import { sha256 } from '../../util/hash';
import { attachPhonePhotos, readNotesBytes, type Album, type CardFileCall } from '../../util/phone-pages/photos';
import { visitPage } from '../../util/phone-pages/visit-page';
import type { TwinCards } from '../../../core/domain/import-twins';
import { importTwins, keepOneOfTwins } from '../../workspace/import-twins';
import type { WorkspaceSession } from '../../workspace/session';

const IMPORTED = 'visits.notes_imported';
const NOT_NOTES = 'Ce fichier n’est pas un fichier de notes de visite. Choisissez celui que la page a enregistré sur le téléphone : il se termine par « .posvisite », ou « .txt » s’il a été partagé.';
const OTHER_PROJECT = 'Ces notes sont celles d’un autre projet. Ouvrez ce projet, puis recommencez.';
const CHANGED = 'Ce fichier a changé depuis que vous l’avez ouvert. Choisissez-le de nouveau.';
const NO_BLOCK = 'Les réserves et les visites ne sont pas réglées dans la méthode de ce projet.';

type Photo = FieldNotesFile['photos'][number];
interface Place {
  project: Project;
  def: MethodDefinition;
  config: VisitsConfig;
  items: Item[];
}
interface VisitAlbum extends Album {
  visit: { id: string; ref: string; title: string };
  notesId: string;
}
/** Ce que garde une ligne du Journal : des identifiants et des empreintes, jamais le texte des notes. */
interface Marks {
  entries?: Record<string, string>;
  texts?: Record<string, string>;
  lines?: string[];
  points?: Record<string, 'ok' | 'ko' | 'na' | 'todo'>;
  photos?: string[];
}

export class VisitNotesService {
  constructor(
    private readonly s: WorkspaceSession,
    private readonly call: CardFileCall,
  ) {}

  exportSheet(p: ApiParsedParams<'visits.exportSheet'>): { path: string; replaced: boolean } {
    const { project, def, config, items } = this.place(p.projectId);
    const problem = fieldNotesProblem(def, config);
    if (problem) throw new PosError('VALIDATION', problem);
    const sheet = fieldSheet(def, config, items, project, p.visitId, p.withOpen, toIsoDate(new Date()));
    if (!sheet) throw new PosError('NOT_FOUND', 'Cette visite n’est plus dans ce projet.');
    const target = prepareExportTarget(p.targetPath, { workspaceDir: this.s.info.directory, overwrite: p.overwrite, what: 'La page', example: 'C:\\Users\\vous\\Documents\\visite.html', extension: '.html' });
    const written = writeExportFile(target, visitPage(sheet, randomBytes(16).toString('hex')), 'La page n’a pas pu être écrite à cet emplacement.');
    return { path: written.path, replaced: written.replaced };
  }

  readNotes(p: ApiParsedParams<'visits.readNotes'>): FieldNotesPreview {
    const { file, digest } = this.read(p.filePath, p.projectId);
    return { ...this.plan(this.place(p.projectId), file).plan, digest };
  }

  async importNotes(p: ApiParsedParams<'visits.importNotes'>): Promise<FieldNotesImported> {
    const { file, digest } = this.read(p.filePath, p.projectId);
    if (digest !== p.digest) throw new PosError('CONFLICT', CHANGED);
    const { result, albums } = this.s.tx(() => this.write(file, new Set(p.skip)));
    for (const album of albums) {
      const { added, failed } = await attachPhonePhotos(this.s, this.call, album, (projectId, photos) => this.record(projectId, album.visit, 'Photos de visite importées', album.notesId, { photos }));
      result.photos += added;
      result.failed.push(...failed);
    }
    return result;
  }

  /* ------------------------------------------------------------------ Écriture */

  private write(file: FieldNotesFile, skip: ReadonlySet<string>): { result: FieldNotesImported; albums: VisitAlbum[] } {
    const place = this.place(file.projectId);
    const { project, config, items } = place;
    this.s.projects.assertWritable(project);
    const { plan, before } = this.plan(place, file);
    if (plan.problems.length > 0) throw new PosError('VALIDATION', plan.problems.join(' '));
    const { reserves: r } = config;
    const v = config.visits!;
    let visit = items.find((i) => i.id === plan.visit.id);
    const created = !visit;
    const constats = plan.written === null ? {} : { [v.notesField!]: plan.written };
    if (!visit) visit = this.s.items.create({ projectId: project.id, typeKey: v.typeKey, title: plan.visit.title, fields: { [v.dateField]: plan.visit.date, ...constats } });
    else if (plan.written !== null) visit = this.s.items.update({ id: visit.id, rev: visit.rev, fields: constats });

    const home = { id: visit.id, ref: visit.ref, title: visit.title };
    const entries: Record<string, string> = {};
    const refs: string[] = [];
    const unmatched: string[] = [];
    const changed: string[] = [];
    const albums: VisitAlbum[] = [];
    const album = (item: { id: string; ref: string }, field: string | undefined, all: Photo[]) => {
      const photos = all.filter((p) => !before.photos.has(p.id));
      if (field && photos.length > 0) albums.push({ itemId: item.id, ref: item.ref, field, photos, visit: home, notesId: file.notesId });
    };
    album(visit, v.photosField, file.photos);
    for (const [n, one] of plan.reserves.entries()) {
      if (skip.has(one.id) || one.known?.gone) continue;
      let item: { id: string; ref: string };
      if (one.known) item = { id: one.known.itemId, ref: one.known.ref };
      else {
        item = this.s.items.create({ projectId: project.id, typeKey: r.typeKey, title: one.title, fields: { ...one.fields, [r.visitField!]: visit.id } });
        entries[one.id] = item.id;
        refs.push(item.ref);
      }
      // Dit aussi d'une réserve déjà entrée : un second import, pour une photo, ne fait pas oublier ce qui reste à reporter.
      unmatched.push(...one.unmatched.map((u) => `${item.ref} ${one.title}, ${u}`));
      if (one.known?.changed) changed.push(`${item.ref} : ${[one.title, one.place, one.company].filter(Boolean).join(', ')}`);
      album(item, r.photosField, file.reserves[n]!.photos);
    }
    // Ce repère dit plus tard ce qui est déjà entré : sans lui, un second import doublerait les réserves.
    const { lines, points } = plan.marks;
    const texts = Object.fromEntries(Object.entries(plan.marks.texts).filter(([id]) => id === 'visit' || id in entries));
    if (before.visitId === null || refs.length > 0 || plan.written !== null || Object.entries(points).some(([k, state]) => before.points.get(k) !== state)) {
      this.record(project.id, home, 'Notes de visite importées', file.notesId, { entries, texts, lines, points });
    }
    return { result: { visit: { id: visit.id, ref: visit.ref, created }, reserves: refs, unmatched, changed, photos: 0, failed: [] }, albums };
  }

  private record(projectId: string, visit: VisitAlbum['visit'], summary: string, notes: string, marks: Marks): void {
    this.s.record({ projectId, entityKind: 'item', entityId: visit.id, action: IMPORTED, data: { summary, ref: visit.ref, title: visit.title, notes, ...marks } });
  }

  /* ------------------------------------------------------------------ Lectures */

  private read(filePath: string, projectId: string): { file: FieldNotesFile; digest: string } {
    const bytes = readNotesBytes(filePath);
    const file = parseFieldNotes(bytes.toString('utf8'));
    if (!file) throw new PosError('VALIDATION', NOT_NOTES);
    if (file.projectId !== projectId) throw new PosError('VALIDATION', OTHER_PROJECT);
    return { file, digest: sha256(bytes) };
  }

  private place(projectId: string): Place {
    const project = this.s.projects.get(projectId);
    const def = this.s.projects.methodOf(project);
    const { config } = resolveVisitsConfig(def);
    if (!config) throw new PosError('VALIDATION', NO_BLOCK);
    return { project, def, config, items: this.s.items.listReadable({ projectId, includeDeleted: true }) };
  }

  /** Lignes du Journal laissées par les imports de ces notes, ou de toutes celles du projet. */
  private imported(projectId: string, notes: string | null): { visit: string; marks: Marks & { notes?: string } }[] {
    const rows = this.s.db.all<{ visit: string; data: string }>(`SELECT entity_id AS visit, data FROM events WHERE project_id = ? AND entity_kind = 'item' AND action = ? AND json_extract(data, '$.notes') = COALESCE(?, json_extract(data, '$.notes')) ORDER BY seq`, projectId, IMPORTED, notes);
    return rows.map((r) => ({ visit: r.visit, marks: JSON.parse(r.data) as Marks & { notes?: string } }));
  }

  twins(projectId: string): TwinCards[] {
    const { config } = resolveVisitsConfig(this.s.projects.methodOf(this.s.projects.get(projectId)));
    const rows = config ? this.imported(projectId, null) : [];
    if (!config || rows.length === 0) return [];
    const born = rows.flatMap(({ visit, marks }) => [[`visite ${marks.notes}`, visit] as const, ...Object.entries(marks.entries ?? {})]);
    return importTwins(this.s, this.s.items.listReadable({ projectId, typeKeys: [config.reserves.typeKey, ...(config.visits ? [config.visits.typeKey] : [])], includeDeleted: true }), born);
  }

  keepTwins({ projectId, keep }: ApiParsedParams<'visits.keepTwins'>): ApiResult<'visits.keepTwins'> {
    return this.s.tx(() => {
      this.s.projects.assertWritable(this.s.projects.get(projectId));
      return keepOneOfTwins(this.s, projectId, this.twins(projectId), keep);
    });
  }

  private plan({ def, config, items }: Place, file: FieldNotesFile): { plan: FieldNotesPlan; before: FieldNotesBefore } {
    const rows = this.imported(file.projectId, file.notesId);
    const marks = rows.map((r) => r.marks);
    // Entrées deux fois, puis réunies (D-1481) : la fiche gardée compte, pas celle qui est partie.
    const gone = new Set(items.filter((i) => i.deletedAt !== null).map((i) => i.id));
    const before: FieldNotesBefore = {
      visitId: (rows.find((r) => !gone.has(r.visit)) ?? rows[0])?.visit ?? null,
      reserves: new Map(marks.flatMap((m) => Object.entries(m.entries ?? {})).sort(([, a], [, b]) => Number(gone.has(b)) - Number(gone.has(a)))),
      texts: new Map(marks.flatMap((m) => Object.entries(m.texts ?? {}))),
      lines: marks.flatMap((m) => m.lines ?? []),
      points: new Map(marks.flatMap((m) => Object.entries(m.points ?? {}))),
      photos: new Set(marks.flatMap((m) => m.photos ?? [])),
    };
    return { plan: planFieldNotes(def, config, items, file, before, toIsoDate(new Date())), before };
  }
}
