/**
 * Accueil d'un événement sur un téléphone (D-1406, UC-16) : la page à emporter est écrite ici ; le fichier qu'elle rend est lu dans des bornes,
 * relu par la personne, puis importé d'un seul bloc. Le même fichier importé de nouveau n'ajoute que ce qui manque.
 */
import { randomBytes } from 'node:crypto';
import type { ApiParsedParams, ApiResult } from '../../../core/contracts/api';
import type { ArrivalsPreview } from '../../../core/contracts/api/guests';
import type { Project } from '../../../core/contracts/entities';
import { PosError } from '../../../core/contracts/errors';
import type { MethodDefinition } from '../../../core/contracts/method';
import { arrivalFields, DOOR_MAX_BYTES, doorSheet, GUEST_TITLE, guestsOverview, newcomerFields, parseDoorFile, planArrivals, resolveGuestsConfig, type DoorFile, type DoorPlan, type GuestsOverview, type GuestsPart } from '../../../core/guests';
import { readBoundedFile } from '../../util/bounded-file';
import { prepareExportTarget, writeExportFile } from '../../util/export-target';
import { sha256 } from '../../util/hash';
import { doorPage } from '../../util/phone-pages/door-page';
import type { TwinCards } from '../../../core/domain/import-twins';
import { importTwins, keepOneOfTwins } from '../../workspace/import-twins';
import type { WorkspaceSession } from '../../workspace/session';

const NOTED = 'guests.arrival_noted';
const NOT_DOOR = 'Ce fichier n’est pas un fichier d’accueil. Choisissez celui que la page a enregistré sur le téléphone : il se termine par « .posaccueil », ou « .txt » s’il a été partagé.';
const OTHER_PROJECT = 'Ces arrivées sont celles d’un autre projet. Ouvrez ce projet, puis recommencez.';
const CHANGED = 'Ce fichier a changé depuis que vous l’avez ouvert. Choisissez-le de nouveau.';
const NO_DOOR = 'L’arrivée des invités n’est pas réglée dans la méthode de ce projet.';

interface Place {
  project: Project;
  def: MethodDefinition;
  config: GuestsPart;
  guests: GuestsOverview;
}

export class DoorService {
  constructor(private readonly s: WorkspaceSession) {}

  exportDoor(p: ApiParsedParams<'guests.exportDoor'>): ApiResult<'guests.exportDoor'> {
    const { project, def, config, guests } = this.place(p.projectId);
    const sheet = doorSheet(def, config, guests, project);
    const target = prepareExportTarget(p.targetPath, { workspaceDir: this.s.info.directory, overwrite: p.overwrite, what: 'La page', example: 'C:\\Users\\vous\\Documents\\accueil.html', extension: '.html' });
    const written = writeExportFile(target, doorPage(sheet, randomBytes(16).toString('hex')), 'La page n’a pas pu être écrite à cet emplacement.');
    return { path: written.path, replaced: written.replaced, guests: sheet.guests.length, left: sheet.left };
  }

  readArrivals(p: ApiParsedParams<'guests.readArrivals'>): ArrivalsPreview {
    const { file, digest } = this.read(p.filePath, p.projectId);
    return { ...this.plan(this.place(p.projectId), file), digest };
  }

  importArrivals(p: ApiParsedParams<'guests.importArrivals'>): ApiResult<'guests.importArrivals'> {
    const { file, digest } = this.read(p.filePath, p.projectId);
    if (digest !== p.digest) throw new PosError('CONFLICT', CHANGED);
    return this.s.tx(() => {
      const place = this.place(p.projectId);
      const { project, def, config } = place;
      this.s.projects.assertWritable(project);
      const plan = this.plan(place, file);
      const skip = new Set(p.skip);
      const wanted = plan.added.filter((a) => !skip.has(a.id));
      if (wanted.length > 0 && plan.problems.length > 0) throw new PosError('VALIDATION', plan.problems.join(' '));
      let arrived = 0;
      let corrected = 0;
      // Ce repère, sur la fiche de la personne, dit plus tard qui est déjà entré : sans lui, un second import doublerait les personnes ajoutées à la main.
      const mark = (entityId: string, id: string) => this.s.record({ projectId: project.id, entityKind: 'item', entityId, action: NOTED, data: { summary: 'Arrivée notée sur un téléphone', mark: id } });
      for (const a of plan.arrived) {
        for (const id of a.by) mark(a.guestId, id);
        const fields = arrivalFields(config, a, p.companions);
        if (!fields) continue;
        this.s.items.update({ id: a.guestId, rev: this.s.items.get(a.guestId).rev, fields });
        if (!a.already) arrived++;
        if (config.companionsField && config.companionsField in fields) corrected++;
      }
      const added: string[] = [];
      for (const a of wanted) {
        const item = this.s.items.create({ projectId: project.id, typeKey: config.typeKey, title: GUEST_TITLE, fields: newcomerFields(def, config, a) });
        mark(item.id, a.id);
        added.push(item.ref);
      }
      return { arrived, corrected, added };
    });
  }

  twins(projectId: string): TwinCards[] {
    const type = resolveGuestsConfig(this.s.projects.methodOf(this.s.projects.get(projectId))).config?.guests?.typeKey;
    const marks = type === undefined ? [] : this.marks(projectId);
    return marks.length === 0 ? [] : importTwins(this.s, this.s.items.listReadable({ projectId, typeKeys: [type!], includeDeleted: true }), marks);
  }

  keepTwins({ projectId, keep }: ApiParsedParams<'guests.keepTwins'>): ApiResult<'guests.keepTwins'> {
    return this.s.tx(() => {
      this.s.projects.assertWritable(this.s.projects.get(projectId));
      return keepOneOfTwins(this.s, projectId, this.twins(projectId), keep);
    });
  }

  private read(filePath: string, projectId: string): { file: DoorFile; digest: string } {
    let bytes: Buffer;
    try {
      bytes = readBoundedFile(filePath, DOOR_MAX_BYTES, 'Le fichier d’accueil');
    } catch (e) {
      if (PosError.is(e)) throw e;
      throw new PosError('NOT_FOUND', 'Ce fichier n’a pas pu être lu.');
    }
    const file = parseDoorFile(bytes.toString('utf8'));
    if (!file) throw new PosError('VALIDATION', NOT_DOOR);
    if (file.projectId !== projectId) throw new PosError('VALIDATION', OTHER_PROJECT);
    return { file, digest: sha256(bytes) };
  }

  private place(projectId: string): Place {
    const project = this.s.projects.get(projectId);
    const def = this.s.projects.methodOf(project);
    const config = resolveGuestsConfig(def).config?.guests;
    if (!config?.presentField) throw new PosError('VALIDATION', NO_DOOR);
    return { project, def, config, guests: guestsOverview(def, config, this.s.items.listReadable({ projectId })) };
  }

  /** Repères du téléphone déjà entrés, et la fiche qui les porte. */
  private marks(projectId: string): [mark: string, itemId: string][] {
    const rows = this.s.db.all<{ mark: string | null; id: string }>(`SELECT json_extract(data, '$.mark') AS mark, entity_id AS id FROM events WHERE project_id = ? AND entity_kind = 'item' AND action = ?`, projectId, NOTED);
    return rows.flatMap((r) => (typeof r.mark === 'string' ? [[r.mark, r.id] as [string, string]] : []));
  }

  private plan({ def, config, guests }: Place, file: DoorFile): DoorPlan {
    return planArrivals(def, config, guests, file, new Set(this.marks(file.projectId).map(([mark]) => mark)));
  }
}
