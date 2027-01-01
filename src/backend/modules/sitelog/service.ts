/**
 * Journal de chantier rempli sur un téléphone (D-1561, UC-16). La page à emporter est écrite ici ; le fichier qu'elle rend vient de l'extérieur : lu
 * dans des bornes, relu par la personne, puis importé. Les journées entrent d'un seul bloc, les photos suivent une à une. Le même fichier importé de
 * nouveau n'ajoute que ce qui manque.
 */
import type { ApiParsedParams, ApiResult } from '../../../core/contracts/api';
import type { SiteNotesImported, SiteNotesPreview } from '../../../core/contracts/api/sitelog';
import type { Item, Project } from '../../../core/contracts/entities';
import { PosError } from '../../../core/contracts/errors';
import type { MethodDefinition } from '../../../core/contracts/method';
import { formatDateFr, toIsoDate } from '../../../core/domain/dates';
import type { TwinCards } from '../../../core/domain/import-twins';
import { parseSiteNotes, planSiteNotes, resolveSitelogConfig, siteNotesProblem, siteSheet, type DayBefore, type DayMarks, type SitelogConfig, type SiteNotesBefore, type SiteNotesFile, type SiteNotesPlan } from '../../../core/sitelog';
import { prepareExportTarget, writeExportFile } from '../../util/export-target';
import { sha256 } from '../../util/hash';
import { journalPage } from '../../util/phone-pages/journal-page';
import { attachPhonePhotos, readNotesBytes, type Album, type CardFileCall } from '../../util/phone-pages/photos';
import { importTwins, keepOneOfTwins, keptFor } from '../../workspace/import-twins';
import type { WorkspaceSession } from '../../workspace/session';

const IMPORTED = 'sitelog.notes_imported';
const NOT_NOTES = 'Ce fichier n’est pas un journal rempli sur un téléphone. Choisissez celui que la page a enregistré : il se termine par « .posjournal », ou « .txt » s’il a été partagé.';
const OTHER_PROJECT = 'Ces notes sont celles d’un autre projet. Ouvrez ce projet, puis recommencez.';
const CHANGED = 'Ce fichier a changé depuis que vous l’avez ouvert. Choisissez-le de nouveau.';
const NO_BLOCK = 'Le journal de chantier n’est pas réglé dans la méthode de ce projet.';

interface Place {
  project: Project;
  def: MethodDefinition;
  config: SitelogConfig;
  items: Item[];
}
/** Ce que garde une ligne du Journal : des identifiants et des empreintes, jamais le texte des notes. */
interface Marks {
  notes?: string;
  day?: string;
  marks?: DayMarks;
  photos?: string[];
}
interface DayAlbum extends Album {
  title: string;
}

export class SiteNotesService {
  constructor(
    private readonly s: WorkspaceSession,
    private readonly call: CardFileCall,
  ) {}

  exportSheet(p: ApiParsedParams<'sitelog.exportSheet'>): { path: string; replaced: boolean } {
    const { project, def, config, items } = this.place(p.projectId);
    const problem = siteNotesProblem(def, config);
    if (problem) throw new PosError('VALIDATION', problem);
    const target = prepareExportTarget(p.targetPath, { workspaceDir: this.s.info.directory, overwrite: p.overwrite, what: 'La page', example: 'C:\\Users\\vous\\Documents\\journal.html', extension: '.html' });
    const written = writeExportFile(target, journalPage(siteSheet(def, config, items, project)), 'La page n’a pas pu être écrite à cet emplacement.');
    return { path: written.path, replaced: written.replaced };
  }

  readNotes(p: ApiParsedParams<'sitelog.readNotes'>): SiteNotesPreview {
    const { file, digest } = this.read(p.filePath, p.projectId);
    return { ...this.plan(this.place(p.projectId), file).plan, digest };
  }

  async importNotes(p: ApiParsedParams<'sitelog.importNotes'>): Promise<SiteNotesImported> {
    const { file, digest } = this.read(p.filePath, p.projectId);
    if (digest !== p.digest) throw new PosError('CONFLICT', CHANGED);
    const { result, albums } = this.s.tx(() => this.write(file, new Set(p.skip)));
    for (const album of albums) {
      const { added, failed } = await attachPhonePhotos(this.s, this.call, album, (projectId, photos) => this.record(projectId, album.itemId, album.ref, album.title, 'Photos du journal de chantier importées', file.notesId, { photos }));
      result.photos += added;
      result.failed.push(...failed);
    }
    return result;
  }

  private write(file: SiteNotesFile, skip: ReadonlySet<string>): { result: SiteNotesImported; albums: DayAlbum[] } {
    const place = this.place(file.projectId);
    const { project, config, items } = place;
    this.s.projects.assertWritable(project, config.typeKey);
    const { plan, before } = this.plan(place, file);
    // Une journée décochée n'est pas jugée : ce qui cloche chez elle n'arrête pas les autres.
    const problems = [...plan.problems, ...plan.days.filter((d) => !skip.has(d.id)).flatMap((d) => d.problems.map((x) => `Journée du ${formatDateFr(d.date)} : ${x}`))];
    if (problems.length > 0) throw new PosError('VALIDATION', problems.join(' '));
    const result: SiteNotesImported = { created: [], completed: [], toReport: [], photos: 0, failed: [] };
    const albums: DayAlbum[] = [];
    for (const [n, day] of plan.days.entries()) {
      if (day.gone || skip.has(day.id)) continue;
      let item = items.find((i) => i.id === day.itemId);
      const changes = Object.keys(day.fields).length > 0;
      if (!item) {
        item = this.s.items.create({ projectId: project.id, typeKey: config.typeKey, title: day.title, fields: day.fields });
        result.created.push(day.date);
      } else {
        if (changes) item = this.s.items.update({ id: item.id, rev: item.rev, fields: day.fields });
        if (changes || day.photos > 0) result.completed.push(day.date);
      }
      result.toReport.push(...day.toReport.map((t) => `${item.ref}, journée du ${formatDateFr(day.date)}. ${t}`));
      // Ce repère dit plus tard ce qui est déjà entré : sans lui, un second import redirait les mêmes lignes.
      const { itemId, ...known } = before.days.get(day.id) ?? { itemId: null, seen: {}, own: {}, lines: [], ownLines: [] };
      if (itemId === null || changes || !sameMarks(known, day.marks)) this.record(project.id, item.id, item.ref, item.title, 'Journal de chantier rempli sur un téléphone', file.notesId, { day: day.id, marks: day.marks });
      const photos = file.days[n]!.photos.filter((x) => !before.photos.has(x.id));
      if (config.photosField && photos.length > 0) albums.push({ itemId: item.id, ref: item.ref, title: item.title, field: config.photosField, photos });
    }
    return { result, albums };
  }

  private record(projectId: string, itemId: string, ref: string, title: string, summary: string, notes: string, marks: Marks): void {
    this.s.record({ projectId, entityKind: 'item', entityId: itemId, action: IMPORTED, data: { summary, ref, title, notes, ...marks } });
  }

  private read(filePath: string, projectId: string): { file: SiteNotesFile; digest: string } {
    const bytes = readNotesBytes(filePath);
    const file = parseSiteNotes(bytes.toString('utf8'));
    if (!file) throw new PosError('VALIDATION', NOT_NOTES);
    if (file.projectId !== projectId) throw new PosError('VALIDATION', OTHER_PROJECT);
    return { file, digest: sha256(bytes) };
  }

  private place(projectId: string): Place {
    const project = this.s.projects.get(projectId);
    const def = this.s.projects.methodOf(project);
    const { config } = resolveSitelogConfig(def);
    if (!config) throw new PosError('VALIDATION', NO_BLOCK);
    return { project, def, config, items: this.s.items.listReadable({ projectId, includeDeleted: true }) };
  }

  /** Lignes du Journal laissées par les imports de ces notes, ou de toutes celles du projet. */
  private imported(projectId: string, notes: string | null): (Marks & { item: string })[] {
    const rows = this.s.db.all<{ item: string; data: string }>(`SELECT entity_id AS item, data FROM events WHERE project_id = ? AND entity_kind = 'item' AND action = ? AND json_extract(data, '$.notes') = COALESCE(?, json_extract(data, '$.notes')) ORDER BY seq`, projectId, IMPORTED, notes);
    return rows.map((r) => ({ ...(JSON.parse(r.data) as Marks), item: r.item }));
  }

  /** Une même journée du téléphone, entrée dans deux fiches par deux personnes (D-1562). */
  twins(projectId: string): TwinCards[] {
    const { config } = resolveSitelogConfig(this.s.projects.methodOf(this.s.projects.get(projectId)));
    const born = config ? this.imported(projectId, null).flatMap((r) => (r.day ? [[`${r.notes} ${r.day}`, r.item] as const] : [])) : [];
    return born.length === 0 ? [] : importTwins(this.s, this.s.items.listReadable({ projectId, typeKeys: [config!.typeKey], includeDeleted: true }), born);
  }

  keepTwins({ projectId, keep }: ApiParsedParams<'sitelog.keepTwins'>): ApiResult<'sitelog.keepTwins'> {
    return this.s.tx(() => {
      this.s.projects.assertWritable(this.s.projects.get(projectId));
      return keepOneOfTwins(this.s, projectId, this.twins(projectId), keep);
    });
  }

  private plan({ def, config, items }: Place, file: SiteNotesFile): { plan: SiteNotesPlan; before: SiteNotesBefore } {
    const present = new Map(items.map((i) => [i.id, i.deletedAt === null]));
    // Écartée au profit d'une autre fiche (D-1562), ce n'est pas une journée supprimée exprès : elle se cherche de nouveau par sa date.
    const replaced = (id: string): boolean => {
      const seen = new Set<string>();
      for (let at: string | null = id; at !== null && !seen.has(at); at = keptFor(this.s, at)) {
        if (present.get(at)) return at !== id;
        seen.add(at);
      }
      return false;
    };
    const all = this.imported(file.projectId, file.notesId);
    const left = new Set([...new Set(all.map((r) => r.item))].filter(replaced));
    const rows = all.filter((r) => !left.has(r.item));
    // Entrée deux fois (D-1562) : la fiche gardée compte, ou la plus ancienne tant que personne n'a choisi. Son dernier import dit seul où en était le téléphone.
    const rank = new Map(items.map((i) => [i.id, `${i.deletedAt === null ? 0 : 1} ${i.createdAt} ${i.id}`]));
    const order = (id: string): string => rank.get(id) ?? '2';
    const days = new Map<string, DayBefore>();
    const cards = new Map<string, Set<string>>();
    for (const { day, marks, item } of rows) {
      if (!day || !marks) continue;
      cards.set(day, (cards.get(day) ?? new Set()).add(item));
      const known = days.get(day);
      if (!known || order(item) <= order(known.itemId)) days.set(day, { itemId: item, ...marks });
    }
    // Une photo restée sur la fiche écartée manque à celle qui est gardée : le même fichier la lui apporte.
    const kept = new Set([...days.values()].map((d) => d.itemId));
    const before: SiteNotesBefore = { days, cards, photos: new Set(rows.flatMap((r) => (kept.has(r.item) ? (r.photos ?? []) : []))) };
    return { plan: planSiteNotes(def, config, items, file, before, toIsoDate(new Date())), before };
  }
}

const sameMarks = (a: DayMarks, b: DayMarks): boolean => {
  const flat = (m: DayMarks) => JSON.stringify([...[m.seen, m.own].map((v) => Object.entries(v).map((e) => e.join(' ')).sort()), ...[m.lines, m.ownLines].map((l) => [...l].sort())]);
  return flat(a) === flat(b);
};
