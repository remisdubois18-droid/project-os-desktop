/**
 * Personnes d'un projet dupliqué (sauvegarde-9 ; D-319, D-328). Un projet repris d'un fichier garde ses noms « hors liste ». Recopié, un tel nom est
 * une écriture neuve : s'il ne diffère d'une personne de la liste que par la casse, les accents, la ponctuation ou les espaces, il est refusé, et
 * rien ne permet de deviner s'il s'agit de la même personne. La copie laisse alors ce nom vide et le compte : la personne le choisit ensuite.
 */
import type { PeopleState } from '../../../../core/contracts/api/people';
import type { FieldValues } from '../../../../core/contracts/entities';
import type { FieldDef } from '../../../../core/contracts/method';
import type { PlanRunsheet } from '../../../../core/domain/project-copy';
import type { Runsheet } from '../../../../core/runsheets/model';
import { isPersonField, namesIn } from '../../../../core/domain/fields';
import { directoryOf } from '../../../../core/people';
import { settlePersonValues } from '../../../../core/people/fields';
import { isRefusalOn, type CopyCall } from '../views/card-copy-run';

/** Un nom laissé vide ; `on` : titre de l'élément, `null` pour la fiche du projet. */
export interface PersonLeftOut {
  name: string;
  on: string | null;
}

/** Crée un projet ou un élément ; un champ « personne » refusé pour un nom voisin est vidé de ce nom, et compté. Tout autre refus est relancé. */
export async function createWithPeople(call: CopyCall, method: string, params: { fields?: FieldValues; [key: string]: unknown }, defs: readonly FieldDef[], on: string | null, leftOut: PersonLeftOut[]): Promise<unknown> {
  try {
    return await call(method, params);
  } catch (e) {
    const refused = defs.filter((d) => isPersonField(d) && isRefusalOn(`fields.${d.key}`, e));
    if (refused.length === 0) throw e;
    const dir = directoryOf((await call('people.list', undefined)) as PeopleState);
    const fields: FieldValues = { ...params.fields };
    const dropped: PersonLeftOut[] = [];
    for (const def of refused) {
      const names = namesIn(fields[def.key]);
      const kept = names.filter((n) => settlePersonValues([def], {}, { [def.key]: Array.isArray(fields[def.key]) ? [n] : n }, dir).ok);
      dropped.push(...names.filter((n) => !kept.includes(n)).map((name) => ({ name, on })));
      if (kept.length > 0) fields[def.key] = Array.isArray(fields[def.key]) ? kept : kept[0]!;
      else delete fields[def.key];
    }
    if (dropped.length === 0) throw e;
    const made = await call(method, { ...params, fields });
    leftOut.push(...dropped);
    return made;
  }
}

/** Personne et échéance d'une case neuve ; un nom voisin refusé est laissé vide, l'échéance est gardée. */
export async function writeCaseDetails(call: CopyCall, id: string, detail: { assignee: string | null; dueOn: string | null }, on: string, leftOut: PersonLeftOut[]): Promise<void> {
  try {
    await call('checklist.setDetails', { id, assignee: detail.assignee, dueOn: detail.dueOn });
  } catch (e) {
    if (detail.assignee === null || !isRefusalOn('assignee', e)) throw e;
    if (detail.dueOn !== null) await call('checklist.setDetails', { id, assignee: null, dueOn: detail.dueOn });
    leftOut.push({ name: detail.assignee, on });
  }
}

/** Un déroulé et ses étapes ; un responsable refusé pour un nom voisin est laissé vide, et compté. */
export async function createRunsheet(call: CopyCall, p: Omit<PlanRunsheet, 'itemSourceId'> & { projectId: string; itemId: string | null }, leftOut: PersonLeftOut[]): Promise<Runsheet> {
  try {
    return (await call('runsheet.create', p)) as Runsheet;
  } catch (e) {
    if (!isRefusalOn('assignee', e)) throw e;
    const dir = directoryOf((await call('people.list', undefined)) as PeopleState);
    const def: FieldDef = { key: 'assignee', label: 'Responsable de l’étape', type: 'person' };
    const dropped: PersonLeftOut[] = [];
    const steps = p.steps.map((s) => {
      if (s.assignee === null || settlePersonValues([def], {}, { assignee: s.assignee }, dir).ok) return s;
      dropped.push({ name: s.assignee, on: p.title });
      return { ...s, assignee: null };
    });
    if (dropped.length === 0) throw e;
    const made = (await call('runsheet.create', { ...p, steps })) as Runsheet;
    leftOut.push(...dropped);
    return made;
  }
}
