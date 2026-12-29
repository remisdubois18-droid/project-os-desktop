/**
 * La charte donnée d'un coup à tous les modèles écrits dans Project OS (D-1085). Un modèle après l'autre, par la même porte que « Appliquer la
 * charte » d'un modèle : un refus n'arrête pas les autres. Un modèle venu d'un autre logiciel garde son aspect.
 */
import type { ApiMethod, ApiParams, ApiResult } from '../../../../core/contracts/api';

export type Caller = <M extends ApiMethod>(method: M, params: ApiParams<M>) => Promise<ApiResult<M>>;

export interface DressedTemplate {
  id: string;
  name: string;
}
export interface DressReport {
  /** Modèles qui ont pris la charte. */
  dressed: DressedTemplate[];
  /** Parmi eux, ceux dont la version publiée a maintenant un brouillon à la charte, encore à publier. */
  toPublish: (DressedTemplate & { versionId: string })[];
  /** Modèles qui la portaient déjà. */
  already: number;
  /** Modèles d'un autre logiciel, laissés tels quels. */
  foreign: DressedTemplate[];
  refused: (DressedTemplate & { why: string })[];
  /** Arrêté avant la fin par la personne. */
  stopped: boolean;
}

const reason = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** `onStep` : modèles faits, sur combien ; il rend `false` pour arrêter après le modèle en cours. */
export async function dressAll(call: Caller, onStep: (done: number, total: number) => boolean): Promise<DressReport> {
  const report: DressReport = { dressed: [], toPublish: [], already: 0, foreign: [], refused: [], stopped: false };
  const templates = (await call('documents.listTemplates', {})).filter((t) => !t.archived);
  for (const [k, t] of templates.entries()) {
    if (!onStep(k, templates.length)) return { ...report, stopped: true };
    const who = { id: t.id, name: t.name };
    try {
      const last = (await call('documents.getTemplate', { templateId: t.id })).versions.at(-1);
      if (!last) continue;
      const before = await call('documents.readTemplateContent', { versionId: last.id });
      if (!before.takesCharter) {
        report.foreign.push(who);
        continue;
      }
      const after = await call('documents.applyCharter', { versionId: last.id, baseSha256: before.sha256 });
      if (after.sha256 === before.sha256) report.already++;
      else {
        report.dressed.push(who);
        if (last.status === 'published' && after.status === 'draft') report.toPublish.push({ ...who, versionId: after.versionId });
      }
    } catch (e) {
      report.refused.push({ ...who, why: reason(e) });
    }
  }
  onStep(templates.length, templates.length);
  return report;
}

/** Publie les brouillons que la charte vient d'ouvrir, et eux seuls ; rend ceux qui restent à publier à la main. */
export async function publishDressed(call: Caller, drafts: DressReport['toPublish']): Promise<DressReport['refused']> {
  const refused: DressReport['refused'] = [];
  for (const d of drafts) {
    try {
      await call('documents.publishTemplateVersion', { versionId: d.versionId });
    } catch (e) {
      refused.push({ id: d.id, name: d.name, why: reason(e) });
    }
  }
  return refused;
}
