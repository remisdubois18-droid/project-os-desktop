/**
 * Éléments ouverts restés dans une étape passée, et report à l'étape suivante (audit du 16/12/2026, FUN-N14, D-366). Sur l'écran
 * « Étapes et jalons », sous l'étape en cours : le jalon compte ces éléments avec ceux de l'étape (`openItemsForMilestone`, règle du
 * noyau) ; l'écran les cite, et propose en un geste de reporter tous les éléments encore ouverts que ce jalon regarde à l'étape suivante.
 * Le report écrit le seul champ « Étape » de chaque élément (`items.update`), en un lot (D-314) : tout ou rien.
 */
import { findType, findWorkflow } from '../../../core/domain/method-model';
import { openItemsForMilestone } from '../../../core/domain/phases';
import { plural } from '../../../core/domain/text';
import { atomicWhy, notSavedSentence, withBatch } from '../../api/client';
import { nextPhaseOf, reportItems, reportLabel, reportedRefs, type ReportCall } from './carried-over';
import { askConfirm } from '../../components/confirm-dialog';
import { MoreItem, useSliced } from '../../components/slice-row';
import { useToast } from '../../components/toast';
import { Button } from '../../components/ui';
import type { ProjectContext } from '../types';
import { StateBadge } from './StateBadge';

export const CARRIED_TITLE = 'Éléments ouverts restés dans une étape passée';

export function CarriedOverItems({ ctx, phaseKey, canReport }: { ctx: ProjectContext; phaseKey: string; canReport: boolean }) {
  const toast = useToast();
  const def = ctx.method.definition;
  const { current, carried } = openItemsForMilestone(def, ctx.items, phaseKey);
  const rows = useSliced()(carried, phaseKey);
  const next = nextPhaseOf(def, phaseKey);
  const open = [...carried, ...current];
  const phaseLabel = (key: string | null) => def.phases.find((p) => p.key === key)?.label ?? key ?? '';
  const here = phaseLabel(phaseKey);

  const report = async () => {
    if (!next || open.length === 0) return;
    const ok = await askConfirm({
      title: `Reporter à l’étape « ${next.label} » ?`,
      message: `${plural(open.length, 'élément ouvert', 'éléments ouverts')} (${open.map((i) => i.ref).join(', ')}) ${open.length > 1 ? 'seront rattachés' : 'sera rattaché'} à l’étape « ${next.label} ». Le jalon de l’étape « ${here} » ne ${open.length > 1 ? 'les' : 'le'} comptera plus ; celui de l’étape « ${next.label} » ${open.length > 1 ? 'les' : 'le'} comptera. Leur statut ne change pas.`,
      confirmLabel: `Reporter à l’étape « ${next.label} »`,
      cancelLabel: 'Garder dans l’étape',
      danger: false,
    });
    if (!ok) return;
    try {
      const n = await withBatch((c) => reportItems(c as unknown as ReportCall, open, next.key));
      toast.success(`${plural(n, 'élément reporté', 'éléments reportés')} à l’étape « ${next.label} ».`);
    } catch (e) {
      toast.error('Report non enregistré', [notSavedSentence(atomicWhy(e))]);
    }
  };

  return (
    <>
      {carried.length > 0 && (
        <section aria-labelledby="carried-title" data-phases="carried-over">
          <h3 id="carried-title">{CARRIED_TITLE}</h3>
          <p className="small">
            Le jalon de l’étape « {here} » {carried.length > 1 ? 'les compte' : 'le compte'} avec les éléments de l’étape : {carried.length > 1 ? 'traitez-les' : 'traitez-le'}{next ? ', ou reportez-les explicitement à l’étape suivante' : ''}.
          </p>
          <ul className="cockpit-list">
            {rows.shown.map((i) => (
              <li key={i.id} className="cockpit-entry" data-carried={i.ref}>
                <span>
                  <button type="button" className="link-button" onClick={() => ctx.openItem(i.id)}>
                    <span className="ref">{i.ref}</span> {i.title}
                  </button>{' '}
                  <StateBadge workflow={findWorkflow(def, i.typeKey)} state={i.state} />{' '}
                  <span className="small muted">
                    {findType(def, i.typeKey)?.label ?? i.typeKey}, étape « {phaseLabel(i.phase)} »
                  </span>
                </span>
              </li>
            ))}
            <MoreItem slice={rows} what="éléments" />
          </ul>
        </section>
      )}
      {canReport && next && open.length > 0 && (
        <p data-phases="report-open">
          <Button onClick={() => void report()}>{reportLabel(open.length, next.label)}</Button>{' '}
          <span className="small muted">{reportedRefs(open.map((i) => i.ref))} : pour décider le jalon sans {open.length > 1 ? 'eux. Ils restent ouverts et suivent' : 'lui. Il reste ouvert et suit'} dans l’étape « {next.label} ».</span>
        </p>
      )}
    </>
  );
}
