/**
 * Données personnelles d'un projet qui dure (D-1431) : ce qui dépasse la durée choisie, et son effacement **demandé par une personne**. Chaque
 * famille part par le geste que l'écran offre déjà (corbeille puis suppression définitive, réponse retirée, réponse de l'assistant effacée), avec
 * ses droits et ses refus. La trace d'un envoi n'avait pas de geste : elle part ici, avec ce que le Journal en dit (`TrashPort.eraseRows`).
 *
 * Ne sont jamais proposés : un projet clos (sa propre durée), prêté, supprimé ou gelé ; un événement sans date ; une fiche de formulaire pas
 * terminée ; une invitation à une réunion à venir ; un envoi d'un projet partagé, dont le Journal est aussi chez les autres.
 */
import type { OldDataEntry, OldDataErased, OldDataList, OldDataState } from '../../../core/contracts/api/retention';
import type { FieldValues, Item } from '../../../core/contracts/entities';
import { PosError } from '../../../core/contracts/errors';
import type { MethodDefinition } from '../../../core/contracts/method';
import { localDay } from '../../../core/domain/dates';
import { displayValue } from '../../../core/domain/fields';
import { stateCategory } from '../../../core/domain/method-model';
import { resolveGuestsConfig } from '../../../core/guests/config';
import { meetingDate } from '../../../core/meetings/preparation';
import { countWords, isOld, monthsBefore, OLD_DATA_KINDS, type OldDataKind, type OldDataMonths } from '../../../core/retention/old-data';
import { TRASH_PORT, type TrashPort } from '../../../core/trash/port';
import { parseJson } from '../../util/json';
import { wasShared } from '../../workspace/shared-projects';
import type { WorkspaceSession } from '../../workspace/session';
import type { ModuleContext } from '../types';

/** Lignes montrées à la fois : au-delà, l'écran dit combien restent. */
const SHOWN = 200;
const QUESTION_SHOWN = 90;

/** `item` : une fiche, qui passe par la corbeille. */
type Found = OldDataEntry & { via: 'item' | 'response' | 'send' | 'answer' };
type Months = Partial<Record<OldDataKind, OldDataMonths>>;

export class OldData {
  constructor(
    private readonly s: WorkspaceSession,
    private readonly months: () => Months,
    private readonly call: ModuleContext['app']['call'],
  ) {}

  state(): OldDataState {
    const months = this.months();
    return { kinds: OLD_DATA_KINDS.map((kind) => ({ kind, months: months[kind] ?? null, count: months[kind] === undefined ? null : this.find(kind, months[kind]).length })) };
  }

  list(kind: OldDataKind): OldDataList {
    const months = this.months()[kind];
    const all = months === undefined ? [] : this.find(kind, months);
    return { total: all.length, entries: all.slice(0, SHOWN).map(({ via: _via, ...e }) => e) };
  }

  /** Efface les lignes choisies, une par une : un refus (droits, fiche changée) n'arrête pas les autres et se dit. */
  async erase(kind: OldDataKind, ids: readonly string[]): Promise<OldDataErased> {
    if (this.s.inBatch) throw new PosError('CONFLICT', 'Un autre geste est en cours : réessayez dans un instant. Rien n’a été effacé.');
    const months = this.months()[kind];
    const known = new Map((months === undefined ? [] : this.find(kind, months)).map((e) => [e.id, e]));
    const refused: OldDataErased['refused'] = [];
    const wanted = [...new Set(ids)].flatMap((id) => known.get(id) ?? []);
    let erased = 0;
    const attempt = async (entries: readonly Found[], work: () => Promise<unknown>) => {
      try {
        await work();
        erased += entries.length;
      } catch (e) {
        if (this.s.isClosed) throw new PosError('CONFLICT', 'L’Espace de travail a été fermé pendant l’effacement : ouvrez-le et reprenez la liste.');
        for (const x of entries) refused.push({ label: x.label, reason: e instanceof Error ? e.message : String(e) });
      }
    };
    for (const e of wanted.filter((x) => x.via === 'response')) await attempt([e], () => this.call('survey.removeResponse', { id: e.id }));
    for (const e of wanted.filter((x) => x.via === 'answer')) await attempt([e], () => this.call('providers.deleteAnswer', { id: e.id }));
    for (const [projectId, entries] of byProject(wanted.filter((x) => x.via === 'send'))) await attempt(entries, async () => this.eraseSends(projectId, entries));
    for (const [projectId, entries] of byProject(wanted.filter((x) => x.via === 'item'))) {
      const inTrash: Found[] = [];
      for (const e of entries) {
        try {
          await this.call('items.delete', { id: e.id, rev: this.s.items.get(e.id).rev });
          inTrash.push(e);
        } catch (err) {
          refused.push({ label: e.label, reason: err instanceof Error ? err.message : String(err) });
        }
      }
      if (inTrash.length > 0) await attempt(inTrash, () => this.call('trash.purge', { projectId, targets: inTrash.map((e) => ({ kind: 'item' as const, id: e.id })) }));
    }
    // Nature et nombre seulement : le Journal ne garde pas le nom de ce qui vient d'être effacé.
    if (erased > 0) {
      this.s.tx(() =>
        this.s.record({ projectId: null, entityKind: 'workspace', entityId: this.s.info.id, action: 'retention.old_data_erased', data: { kind, erased, summary: `Données personnelles à la durée dépassée, effacées à la demande : ${countWords(kind, erased)}` } }),
      );
    }
    return { erased, refused, state: this.state() };
  }

  private eraseSends(projectId: string, entries: readonly Found[]): void {
    const ids = entries.map((e) => e.id);
    this.s
      .service<TrashPort>(TRASH_PORT, () => {
        throw new PosError('UNSUPPORTED', 'Cette fonction n’est pas disponible dans ce service.');
      })
      .eraseRows(projectId, ids, `Suppression définitive : ${countWords('sends', ids.length)}`, () => {
        for (const id of ids) for (const table of ['connector_mail_sends', 'connector_m365_sends']) this.s.db.run(`DELETE FROM ${table} WHERE id = ?`, id);
      });
  }

  /* ------------------------------------------------------------------ Recherche */

  private find(kind: OldDataKind, months: number): Found[] {
    const cutoff = monthsBefore(this.s.today(), months);
    const found = kind === 'guests' ? this.guests(cutoff) : kind === 'answers' ? this.answers(cutoff) : kind === 'sends' ? this.sends(cutoff) : this.assistant(cutoff);
    return found.sort((a, b) => a.on.localeCompare(b.on) || a.label.localeCompare(b.label, 'fr', { numeric: true }));
  }

  /** Projets en cours que cette personne peut changer, et leur méthode. */
  private openProjects(): Map<string, { name: string; def: MethodDefinition }> {
    const out = new Map<string, { name: string; def: MethodDefinition }>();
    for (const { id } of this.s.db.all<{ id: string }>("SELECT p.id FROM projects p WHERE p.status = 'active' AND p.deleted_at IS NULL AND NOT EXISTS (SELECT 1 FROM retention_holds h WHERE h.project_id = p.id)")) {
      try {
        const project = this.s.projects.get(id);
        this.s.projects.assertWritable(project);
        out.set(id, { name: project.name, def: this.s.methods.definition(project.methodKey, project.methodVersion) });
      } catch {
        // prêté, rendu, ou sans sa méthode : rien n'y est proposé
      }
    }
    return out;
  }

  private itemsOf(projectId: string, typeKey: string): { id: string; ref: string; title: string; fields: FieldValues }[] {
    return this.s.db
      .all<{ id: string; ref: string; title: string; fields: string }>('SELECT id, ref, title, fields FROM items WHERE project_id = ? AND type_key = ? AND deleted_at IS NULL', projectId, typeKey)
      .map((r) => ({ ...r, fields: parseJson<FieldValues>(r.fields, {}) }));
  }

  private guests(cutoff: string): Found[] {
    return [...this.openProjects()].flatMap(([projectId, { name, def }]) => {
      const { config } = resolveGuestsConfig(def);
      if (!config?.guests || !config.programme) return [];
      const { guests, programme } = config;
      const days = this.itemsOf(projectId, programme.typeKey).flatMap(({ fields }) => (typeof fields[programme.dateField] === 'string' ? [fields[programme.dateField] as string] : []));
      const last = days.sort().at(-1) ?? null;
      if (!isOld(last, cutoff)) return [];
      return this.itemsOf(projectId, guests.typeKey).map((g): Found => ({ id: g.id, label: displayValue(undefined, g.fields[guests.nameField]) || g.title, detail: g.ref, projectId, projectName: name, on: last, via: 'item' }));
    });
  }

  private answers(cutoff: string): Found[] {
    const open = this.openProjects();
    const given = this.s.db
      .all<{ id: string; name: string; project_id: string; title: string; closed_at: string }>(
        "SELECT r.id, r.respondent_name AS name, r.project_id, d.title, d.closed_at FROM survey_responses r JOIN survey_defs d ON d.id = r.survey_id WHERE d.state = 'closed' AND d.deleted_at IS NULL AND d.closed_at IS NOT NULL",
      )
      .flatMap((r): Found[] => {
        const project = open.get(r.project_id);
        const on = localDay(r.closed_at);
        return project && isOld(on, cutoff) ? [{ id: r.id, label: r.name, detail: `Sondage « ${r.title} »`, projectId: r.project_id, projectName: project.name, on, via: 'response' }] : [];
      });
    // Une fiche née de deux réponses n'est citée qu'une fois, à la plus récente. Une fiche qui en porte d'autres reste.
    const filed = this.s.db
      .all<{ id: string; ref: string; title: string; type_key: string; state: string | null; project_id: string; at: string }>(
        `SELECT i.id, i.ref, i.title, i.type_key, i.state, i.project_id, MAX(r.at) AS at FROM form_receipts r JOIN items i ON i.id = r.item
         WHERE i.deleted_at IS NULL AND NOT EXISTS (SELECT 1 FROM items c WHERE c.parent_id = i.id AND c.deleted_at IS NULL) GROUP BY i.id`,
      )
      .flatMap((r): Found[] => {
        const project = open.get(r.project_id);
        const on = localDay(r.at);
        if (!project || !isOld(on, cutoff)) return [];
        const category = stateCategory(project.def, r.type_key, r.state);
        return category === 'done' || category === 'cancelled' ? [{ id: r.id, label: r.title, detail: `Fiche ${r.ref}, créée par un formulaire`, projectId: r.project_id, projectName: project.name, on, via: 'item' }] : [];
      });
    return [...given, ...filed];
  }

  private sends(cutoff: string): Found[] {
    const open = this.openProjects();
    const [today, coming] = [this.s.today(), new Map<string, boolean>()];
    // Invitation à une réunion à venir : l'annuler ou la changer demande encore sa trace.
    const isComing = (id: string | null): boolean => {
      if (id === null) return false;
      if (!coming.has(id)) {
        const m = this.s.db.get<{ project_id: string; type_key: string; fields: string }>('SELECT project_id, type_key, fields FROM items WHERE id = ? AND deleted_at IS NULL', id);
        const def = m && open.get(m.project_id)?.def;
        coming.set(id, !!def && (meetingDate(def, { typeKey: m.type_key, fields: parseJson<FieldValues>(m.fields, {}) } as Item) ?? '') >= today);
      }
      return coming.get(id)!;
    };
    return this.s.db
      .all<{ id: string; at: string; recipients: string; subject: string; meeting_id: string | null; project_id: string }>(
        `SELECT m.id, m.at, m.recipients, m.subject, m.meeting_id, a.project_id FROM connector_mail_sends m JOIN connector_mail_accounts a ON a.id = m.account_id
         UNION ALL SELECT id, at, recipients, subject, meeting_id, project_id FROM connector_m365_sends`,
      )
      .flatMap((r): Found[] => {
        const project = open.get(r.project_id);
        const on = localDay(r.at);
        if (!project || !isOld(on, cutoff) || isComing(r.meeting_id) || wasShared(this.s.db, r.project_id)) return [];
        return [{ id: r.id, label: r.subject, detail: `À ${parseJson<string[]>(r.recipients, []).join(', ')}`, projectId: r.project_id, projectName: project.name, on, via: 'send' }];
      });
  }

  private assistant(cutoff: string): Found[] {
    return this.s.db
      .all<{ id: string; question: string; at: string; project_id: string | null; name: string | null }>('SELECT a.id, a.question, a.at, p.id AS project_id, p.name FROM provider_answers a LEFT JOIN projects p ON p.id = a.scope_project_id WHERE a.deleted_at IS NULL')
      .flatMap((r): Found[] => {
        const on = localDay(r.at);
        const question = r.question.replace(/\s+/g, ' ').trim();
        return isOld(on, cutoff) ? [{ id: r.id, label: question.length > QUESTION_SHOWN ? `${question.slice(0, QUESTION_SHOWN)}…` : question || 'Question sans texte', detail: '', projectId: r.project_id, projectName: r.name, on, via: 'answer' }] : [];
      });
  }
}

/** Par projet : l'effacement définitif se fait projet par projet. */
function byProject(entries: readonly Found[]): Map<string, Found[]> {
  const out = new Map<string, Found[]>();
  for (const e of entries) out.set(e.projectId!, [...(out.get(e.projectId!) ?? []), e]);
  return out;
}
