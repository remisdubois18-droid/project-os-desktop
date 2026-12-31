/**
 * Service des formulaires à remplir sans Project OS (D-702 à D-704).
 *
 * Une réponse est un fichier venu de l'extérieur. Elle est lue par `util/form-files/read.ts` (bornes, aucune valeur recopiée dans un message), puis
 * chaque réponse est contrôlée par sa question ; celle qui ne convient pas est mise de côté et dite. Rien n'est créé avant que la personne confirme.
 */
import type { ApiParsedParams } from '../../../core/contracts/api';
import { FORM_FILE_EXTENSIONS, FORMS_PER_PLACE_MAX, type FiledAnswer, type FormRecord, type FormResponsePreview } from '../../../core/contracts/api/forms';
import { portfolioDemandParams } from '../../../core/contracts/api/portfolio-demand';
import type { FieldValues } from '../../../core/contracts/entities';
import { PosError, type Issue } from '../../../core/contracts/errors';
import { draftFrom, parseFormDefinition, slotsOf, validateForm, type FormDefinition, type FormSlots } from '../../../core/forms';
import { checkAnswers, unclearParent } from '../../../core/surveys';
import { prepareExportTarget, writeExportFile } from '../../util/export-target';
import { formPage } from '../../util/form-files/page';
import { readReceivedResponse, responseDigest } from '../../util/form-files/read';
import { formWorkbook } from '../../util/form-files/workbook';
import { checksumOf } from '../../util/hash';
import { markAiFile } from '../../workspace/ai-mark';
import type { WorkspaceSession } from '../../workspace/session';
import { createRequest } from '../portfolio/demand';
import { pushTo } from '../../../core/domain/grouping';

interface FormRow {
  id: string;
  project_id: string | null;
  title: string;
  definition: string;
  form_key: string;
  sent_at: string | null;
  /** Forme envoyée, une fois le fichier enregistré. */
  sent: string | null;
  rev: number;
  updated_at: string;
  removed_at: string | null;
}

const UNKNOWN = 'Ce formulaire n’existe plus. Rouvrez la page.';
const STALE = 'Ce formulaire a été modifié entre-temps. Rouvrez-le puis recommencez.';
const FROZEN = 'Ce formulaire a déjà été enregistré pour être envoyé : il ne se modifie plus. Faites-en une copie.';
const UNREADABLE = 'Ce formulaire ne se lit plus. Créez-en un autre.';
const NO_TYPE = 'La méthode du projet n’a plus ce type d’élément. Créez un autre formulaire.';
const OTHER_FORM = 'Ce fichier répond à un formulaire qui n’est pas ici. Ouvrez le projet, ou la page des demandes, d’où vous l’avez envoyé.';
const REMOVED = 'Le formulaire de cette réponse a été supprimé. Remettez-le pour la classer.';
const CHANGED = 'Ce fichier a changé depuis que vous l’avez ouvert. Importez-le de nouveau.';
const ALREADY = 'Cette réponse est déjà classée.';

/** Classée une seconde fois en le sachant : cette fiche n'est pas un double à réunir (D-1214). */
const knowingly = (digest: string): string => checksumOf(['again', digest]);
const FILED = 'SELECT r.digest, i.id, i.ref, i.title, i.created_by AS by FROM form_receipts r JOIN items i ON i.id = r.item WHERE r.form = ? AND i.deleted_at IS NULL';

/** Ce que lisent les réponses : la forme envoyée dès qu'elle existe. */
function readDefinition(row: FormRow): FormDefinition | null {
  try {
    return parseFormDefinition(JSON.parse(row.sent ?? row.definition));
  } catch {
    return null;
  }
}

const filedOf = ({ id, ref, title, by }: FiledAnswer): FiledAnswer => ({ id, ref, title, by });

export class FormService {
  constructor(private readonly s: WorkspaceSession) {}

  /* ------------------------------------------------------------------ Formulaires */

  list(projectId: string | null): FormRecord[] {
    if (projectId !== null) this.s.projects.get(projectId);
    return this.s.db.all<FormRow>('SELECT * FROM form_defs WHERE project_id IS ? AND removed_at IS NULL ORDER BY created_at DESC, id', projectId).map((r) => this.view(r));
  }

  save(p: ApiParsedParams<'form.save'>): FormRecord {
    return this.s.tx(() => {
      this.writable(p.projectId);
      const { target } = p.definition;
      if ((target.kind === 'request') !== (p.projectId === null)) throw new PosError('VALIDATION', 'Un formulaire de demande se crée depuis les demandes, les autres depuis un projet.');
      const checked = validateForm(p.definition, this.slots(p.projectId, p.definition));
      if (!checked.ok) throw new PosError('VALIDATION', 'Ce formulaire n’est pas encore complet.', checked.issues);
      const { title } = checked.definition.questionnaire;
      const [text, now, who] = [JSON.stringify(checked.definition), this.s.now(), this.s.actor.name];
      if (p.id === undefined) {
        const { n } = this.s.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM form_defs WHERE project_id IS ? AND removed_at IS NULL', p.projectId)!;
        if (n >= FORMS_PER_PLACE_MAX) throw new PosError('VALIDATION', `Il y a déjà ${FORMS_PER_PLACE_MAX} formulaires ici : supprimez-en un.`);
        const id = this.s.newEntityId();
        this.s.db.run(
          'INSERT INTO form_defs (id, project_id, title, definition, form_key, rev, created_at, created_by, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, ?)',
          id, p.projectId, title, text, this.s.newEntityId(), now, who, now, who,
        );
        this.record(p.projectId, id, 'forms.saved', 'Formulaire enregistré', title);
        return this.view(this.row(id));
      }
      const row = this.row(p.id);
      if (row.project_id !== p.projectId) throw new PosError('NOT_FOUND', UNKNOWN);
      if (row.rev !== p.rev) throw new PosError('CONFLICT', STALE);
      if (row.sent_at !== null) throw new PosError('IMMUTABLE', FROZEN);
      this.s.db.run('UPDATE form_defs SET title = ?, definition = ?, rev = rev + 1, updated_at = ?, updated_by = ? WHERE id = ?', title, text, now, who, row.id);
      this.record(row.project_id, row.id, 'forms.saved', 'Formulaire enregistré', title);
      return this.view(this.row(row.id));
    });
  }

  /** Retiré, il reste récupérable ; une réponse qui revient n'est plus reconnue. */
  remove(p: ApiParsedParams<'form.remove'>): { id: string } {
    return this.s.tx(() => {
      const row = this.row(p.id);
      this.writable(row.project_id);
      if (row.rev !== p.rev) throw new PosError('CONFLICT', STALE);
      this.s.db.run('UPDATE form_defs SET removed_at = ?, rev = rev + 1 WHERE id = ?', this.s.now(), row.id);
      this.record(row.project_id, row.id, 'forms.removed', 'Formulaire supprimé', row.title);
      return { id: row.id };
    });
  }

  restore(id: string): FormRecord {
    return this.s.tx(() => {
      const row = this.s.db.get<FormRow>('SELECT * FROM form_defs WHERE id = ? AND removed_at IS NOT NULL', id);
      if (!row) throw new PosError('NOT_FOUND', 'Ce formulaire n’est plus récupérable.');
      this.writable(row.project_id);
      this.s.db.run('UPDATE form_defs SET removed_at = NULL, rev = rev + 1, updated_at = ?, updated_by = ? WHERE id = ?', this.s.now(), this.s.actor.name, row.id);
      this.record(row.project_id, row.id, 'forms.restored', 'Formulaire remis', row.title);
      return this.view(this.row(id));
    });
  }

  /** Écrit le fichier à envoyer, puis fige le formulaire. */
  exportFile(p: ApiParsedParams<'form.exportFile'>): { path: string; replaced: boolean } {
    const row = this.row(p.id);
    this.writable(row.project_id);
    const { questionnaire } = this.usable(row).definition;
    const extension = FORM_FILE_EXTENSIONS[p.kind];
    const target = prepareExportTarget(p.targetPath, { workspaceDir: this.s.info.directory, overwrite: p.overwrite, what: 'Le formulaire', example: `C:\\Users\\vous\\Documents\\formulaire.${extension}`, extension: `.${extension}` });
    const sheet = { formKey: row.form_key, questionnaire };
    const written = writeExportFile(target, p.kind === 'page' ? formPage(sheet, p.look) : markAiFile(this.s, formWorkbook(sheet)), 'Le formulaire n’a pas pu être écrit à cet emplacement.');
    this.s.tx(() => {
      if (row.sent_at === null) this.s.db.run('UPDATE form_defs SET sent_at = ?, sent = ?, rev = rev + 1 WHERE id = ?', this.s.now(), row.definition, row.id);
      this.record(row.project_id, row.id, 'forms.exported', 'Formulaire enregistré pour être envoyé', row.title);
    });
    return { path: written.path, replaced: written.replaced };
  }

  /* ------------------------------------------------------------------ Réponses */

  readResponse(p: ApiParsedParams<'form.readResponse'>): FormResponsePreview {
    const { row, ...preview } = this.read(p.filePath, p.projectId);
    return { formId: row.id, formTitle: row.title, ...preview };
  }

  /** Crée la fiche telle que la personne l'a relue. Les contrôles sont ceux d'une saisie ordinaire. */
  acceptResponse(p: ApiParsedParams<'form.acceptResponse'>): { id: string; ref: string } {
    const { project_id: projectId } = this.row(p.formId);
    const read = this.read(p.filePath, projectId);
    if (read.row.id !== p.formId || read.digest !== p.digest) throw new PosError('CONFLICT', CHANGED);
    if (read.alreadyAt !== null && !p.again) throw new PosError('CONFLICT', ALREADY, { reason: 'already_filed' });
    return this.s.tx(() => {
      this.writable(projectId);
      const { definition } = this.usable(read.row);
      const item = definition.target.kind === 'item';
      const made = !item ? this.makeRequest(p, read.respondentName) : this.s.items.create({ projectId: projectId!, typeKey: (definition.target as { typeKey: string }).typeKey, title: p.title, fields: p.fields });
      this.s.db.run('INSERT INTO form_receipts (id, project_id, form, digest, item, respondent_name, at) VALUES (?, ?, ?, ?, ?, ?, ?)', this.s.newEntityId(), projectId, read.row.id, read.alreadyAt === null ? read.digest : knowingly(read.digest), item ? made.id : null, item ? read.respondentName : null, this.s.now());
      this.record(projectId, read.row.id, 'forms.answered', 'Réponse à un formulaire classée', read.row.title, made.ref);
      return { id: made.id, ref: made.ref };
    });
  }

  private makeRequest(p: ApiParsedParams<'form.acceptResponse'>, requester: string) {
    // Les mêmes bornes et les mêmes champs que la saisie à l'écran : une rubrique inconnue est refusée.
    const parsed = portfolioDemandParams['portfolio.createRequest'].safeParse({ ...withoutEmpty(p.fields), title: p.title, requester });
    if (!parsed.success) throw new PosError('VALIDATION', 'Certaines valeurs sont invalides.', parsed.error.issues.map((i) => ({ path: i.path[0] === 'title' ? 'title' : `fields.${i.path.join('.')}`, message: 'Cette valeur est trop longue ou n’est pas acceptée ici.' })));
    return createRequest(this.s, parsed.data);
  }

  private read(filePath: string, projectId: string | null): Omit<FormResponsePreview, 'formId' | 'formTitle'> & { row: FormRow } {
    const received = readReceivedResponse(filePath);
    const row = this.s.db.get<FormRow>('SELECT * FROM form_defs WHERE form_key = ? AND project_id IS ?', received.formKey, projectId);
    if (!row) throw new PosError('VALIDATION', OTHER_FORM);
    if (row.removed_at !== null) throw new PosError('VALIDATION', REMOVED, { reason: 'form_removed', formId: row.id });
    const { definition, slots } = this.usable(row);
    const { questions } = definition.questionnaire;
    const { answers: given, unknown } = received.answersTo(questions);
    const { values, issues, notAsked } = checkAnswers(questions, given);
    const answers: FieldValues = { ...values };
    const setAside: Issue[] = [];
    for (const issue of issues) {
      const key = issue.path?.replace(/^fields\./, '') ?? '';
      delete answers[key];
      setAside.push(issue);
    }
    const refused = new Set(issues.map((i) => i.path?.replace(/^fields\./, '') ?? ''));
    for (const q of notAsked) {
      const parent = unclearParent(questions, q, refused);
      const why = parent ? `dépend de « ${parent.field.label} », dont la réponse manque ou ne convient pas : elle n’est pas reprise. Relisez le fichier reçu` : 'n’était pas à remplir, d’après les autres réponses';
      setAside.push({ path: `fields.${q.field.key}`, message: `« ${q.field.label} » ${why}.` });
    }
    const digest = responseDigest(received.formKey, received.respondentName, given);
    const known = [digest, knowingly(digest)];
    const last = this.s.db.get<{ at: string }>('SELECT at FROM form_receipts WHERE form = ? AND digest IN (?, ?) ORDER BY at DESC LIMIT 1', row.id, ...known);
    const filed = this.s.db.get<FiledAnswer & { digest: string }>(`${FILED} AND r.digest IN (?, ?) ORDER BY r.at DESC LIMIT 1`, row.id, ...known);
    return { row, digest, respondentName: received.respondentName, ...draftFrom(definition, slots, received.respondentName, answers), setAside, unknown, alreadyAt: last?.at ?? null, already: filed ? filedOf(filed) : null };
  }

  /* ------------------------------------------------------------------ Lectures */

  private row(id: string): FormRow {
    const row = this.s.db.get<FormRow>('SELECT * FROM form_defs WHERE id = ? AND removed_at IS NULL', id);
    if (!row) throw new PosError('NOT_FOUND', UNKNOWN);
    return row;
  }

  private view(row: FormRow): FormRecord {
    const definition = readDefinition(row);
    const { n } = this.s.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM form_receipts WHERE form = ?', row.id)!;
    const problem = definition === null ? UNREADABLE : this.slotsOrNull(row.project_id, definition) === null ? NO_TYPE : null;
    return { id: row.id, projectId: row.project_id, title: definition?.questionnaire.title ?? row.title, definition, problem, sentAt: row.sent_at, received: n, twins: this.twins(row.id), rev: row.rev, updatedAt: row.updated_at };
  }

  /** Fiches nées d'une même réponse, classée par plusieurs personnes sans le savoir. */
  private twins(formId: string): FiledAnswer[][] {
    const groups = new Map<string, FiledAnswer[]>();
    for (const line of this.s.db.all<FiledAnswer & { digest: string }>(`${FILED} ORDER BY r.at, i.id`, formId)) pushTo(groups, line.digest, filedOf(line));
    return [...groups.values()].filter((g) => new Set(g.map((a) => a.by)).size > 1);
  }

  /** Formulaire lisible, dont la destination existe encore. */
  private usable(row: FormRow): { definition: FormDefinition; slots: FormSlots } {
    const definition = readDefinition(row);
    if (!definition) throw new PosError('VALIDATION', UNREADABLE);
    return { definition, slots: this.slots(row.project_id, definition) };
  }

  private slotsOrNull(projectId: string | null, { target }: FormDefinition): FormSlots | null {
    if (projectId === null) return slotsOf(target, []);
    return slotsOf(target, this.s.projects.methodOf(this.s.projects.get(projectId)).objectTypes);
  }

  private slots(projectId: string | null, definition: FormDefinition): FormSlots {
    const slots = this.slotsOrNull(projectId, definition);
    if (!slots) throw new PosError('VALIDATION', NO_TYPE);
    return slots;
  }

  private writable(projectId: string | null): void {
    if (projectId !== null) this.s.projects.assertWritable(this.s.projects.get(projectId));
  }

  /** Titre du formulaire seulement : jamais un nom ni une réponse. */
  private record(projectId: string | null, id: string, action: string, summary: string, title: string, ref?: string): void {
    this.s.record({ projectId, entityKind: 'form', entityId: id, action, data: { summary, title, ...(ref ? { ref } : {}) } });
  }
}

const withoutEmpty = (fields: FieldValues): FieldValues => Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== null));
