/**
 * « Chance de tenir la date » (D-1051, UC-16, UC-17) : à quelle date le planning finit probablement, et les tâches qui la font le plus glisser. Rien n'est écrit
 * dans le planning ; seuls les réglages sont gardés avec le projet.
 */
import { useMemo, useRef, useState } from 'react';
import type { Item } from '../../../../core/contracts/entities';
import { formatDateFr, isIsoDate } from '../../../../core/domain/dates';
import { projectWritable } from '../../../../core/domain/project-writable';
import { MIN_YEAR } from '../../../../core/domain/workdays';
import { chanceBy, chanceOfEnd, endAt, endBins, type ChanceResult } from '../../../../core/whatif/chance';
import { DEFAULT_CHANCE, SPREADS, type ChanceContent, type ChanceStudy, type Spread } from '../../../../core/whatif/model';
import { call, toApiError } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { Chart } from '../../../components/chart/Chart';
import type { ChartModel } from '../../../components/chart/model';
import { useCommitField } from '../../../components/commit-field';
import { HowComputed } from '../../../components/MoreHelp';
import { plural } from '../../../components/text';
import { Button, Modal, Spinner } from '../../../components/ui';
import type { ProjectContext } from '../../types';
import { isCopy } from '../copy-text';
import { chanceInput, chanceRisks, chanceText, type ChanceSource } from './plan-chance';
import './plan-chance.css';

export const PLAN_CHANCE = 'Chance de tenir la date';
const SPREAD_LABELS: Record<Spread, string> = { sure: 'Sûre (durée tenue)', low: 'Faible (− 5 % à + 15 %)', normal: 'Moyenne (− 10 % à + 40 %)', high: 'Forte (− 20 % à + 100 %)' };
const HOW =
  'Le planning est rejoué jusqu’à 2 000 fois. À chaque fois, chaque tâche dure un peu moins ou un peu plus que prévu selon son incertitude, chaque risque ouvert arrive ou non selon sa probabilité, et les dépendances repoussent la suite. ' +
  'Un risque retarde les tâches auxquelles il est lié, sinon la fin du projet ; son délai compte en jours de travail. Une opportunité fait l’inverse : elle raccourcit ses tâches, sinon avance la fin, jamais avant aujourd’hui. Une tâche terminée ne bouge plus, et une tâche en retard repart d’aujourd’hui. ' +
  'Les tâches sont supposées indépendantes, et les dépendances vers un autre projet ne comptent pas : la réponse est un ordre de grandeur, pas une promesse.';
const SHOWN = 10;
/** Une année en cours de frappe (« 0202 ») n'est pas encore une date à tenir. */
const isTarget = (date: string): boolean => isIsoDate(date) && Number(date.slice(0, 4)) >= MIN_YEAR;

export interface PlanChanceProps extends Omit<ChanceSource, 'links' | 'calendar'> {
  ctx: ProjectContext;
  calendar: ChanceSource['calendar'] | null;
  /** Fin prévue du planning : la date à tenir tant qu'aucune n'est choisie. */
  finish: string | null;
  itemOf: (id: string) => Item | undefined;
  onOpen: (id: string) => void;
  onClose: () => void;
}

export function endsModel(r: ChanceResult, target: string): ChartModel {
  const bins = endBins(r);
  const part = (share: number) => Math.round(share * 1000) / 10;
  return {
    title: 'Fins possibles du planning',
    categoryHeader: 'Fin',
    categoryNoun: ['période', 'périodes'],
    categories: bins.map((b) => (b.from === b.to ? formatDateFr(b.from) : `${formatDateFr(b.from)} au ${formatDateFr(b.to)}`)),
    series: [
      { key: 'tenue', label: 'Date tenue', tone: 'progress', values: bins.map((b) => (b.from <= target ? part(b.share) : null)) },
      { key: 'depassee', label: 'Date dépassée', tone: 'late', values: bins.map((b) => (b.from > target ? part(b.share) : null)) },
    ],
    stacked: true,
    unit: { kind: 'percent' },
    manyCategories: bins.length > 6,
  };
}

export function PlanChanceDialog({ ctx, calendar, finish, itemOf, onOpen, onClose, ...source }: PlanChanceProps) {
  const projectId = ctx.project.id;
  const copy = isCopy(ctx.project);
  const read = useQuery(
    async () => ({
      study: copy ? null : (((await call('study.list', { projectId, kind: 'chance' })) as ChanceStudy[])[0] ?? null),
      links: await call('links.list', { projectId }),
    }),
    [projectId, copy],
    // Lu à l'ouverture : les réglages changés ici ne doivent pas être relus sous la main de la personne.
    () => false,
  );
  if (calendar === null) return <Shell onClose={onClose}>Les jours de travail ne sont pas lus : le calcul demande de savoir quels jours comptent.</Shell>;
  if (read.error) return <Shell onClose={onClose}>{read.error.message}</Shell>;
  if (!read.data)
    return (
      <Shell onClose={onClose}>
        <Spinner />
      </Shell>
    );
  return <Loaded {...{ ctx, finish, itemOf, onOpen, onClose }} source={{ ...source, calendar, links: read.data.links ?? [] }} study={read.data.study} canSave={!copy && projectWritable(ctx.project, 'pilotage')} />;
}

function Shell({ onClose, children }: { onClose: () => void; children: React.ReactNode }) {
  return (
    <Modal title={PLAN_CHANCE} onClose={onClose} footer={<Button onClick={onClose}>Fermer</Button>}>
      <div>{children}</div>
    </Modal>
  );
}

function Loaded({ ctx, source, study, canSave, finish, itemOf, onOpen, onClose }: Pick<PlanChanceProps, 'ctx' | 'finish' | 'itemOf' | 'onOpen' | 'onClose'> & { source: ChanceSource; study: ChanceStudy | null; canSave: boolean }) {
  const [settings, setSettings] = useState<ChanceContent>(study?.content ?? DEFAULT_CHANCE);
  const [error, setError] = useState('');
  const saved = useRef<Pick<ChanceStudy, 'id' | 'rev'> | null>(study);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const change = (next: ChanceContent) => {
    setSettings(next);
    if (!canSave) return;
    // L'un après l'autre : chaque enregistrement part de la révision du précédent.
    queue.current = queue.current.then(async () => {
      try {
        const { id, rev } = saved.current ? await call('study.update', { ...idRev(saved.current), content: next }) : await call('study.create', { projectId: ctx.project.id, kind: 'chance', name: PLAN_CHANCE, content: next });
        saved.current = { id, rev };
        setError('');
      } catch (e) {
        const err = toApiError(e);
        setError(`Les réglages ne sont pas gardés. ${err.reasons?.[0] ?? err.message}`);
      }
    });
  };
  const risks = useMemo(() => chanceRisks(source), [source]);
  // La date à tenir se compare au résultat : elle ne fait pas rejouer le planning (D-1325).
  const { spread, items, risks: withRisks } = settings;
  const result = useMemo(() => chanceOfEnd(chanceInput(source, { spread, items, risks: withRisks }, risks)), [source, spread, items, withRisks, risks]);
  const kept = settings.target ?? finish;
  const [typed, setTyped] = useState<string | null>(null);
  const target = typed !== null && isTarget(typed) ? typed : kept;
  // Gardée quand on quitte le champ : pas d'enregistrement à chaque touche.
  const leaveTarget = useCommitField({
    pending: target !== kept,
    valid: true,
    commit: () => {
      setTyped(null);
      if (target !== kept) change({ ...settings, target: target === finish ? null : target });
    },
  });
  const setSpread = (id: string, own: Spread | '') => {
    const { [id]: _own, ...others } = items;
    change({ ...settings, items: own === '' ? others : { ...others, [id]: own } });
  };
  const weights = (result?.weights ?? []).slice(0, SHOWN);
  // Une tâche réglée à part reste montrée, même quand elle ne pèse plus.
  const listed = [...weights, ...Object.keys(settings.items).filter((id) => itemOf(id) && !weights.some((w) => w.id === id)).map((id) => ({ id, decides: 0, days: 0 }))];
  return (
    <Modal
      wide
      title={PLAN_CHANCE}
      onClose={onClose}
      ownQuestion
      footer={
        <Button onClick={onClose}>
          Fermer
        </Button>
      }
    >
      {!result || result.ends.length === 0 || target === null ? (
        <p>Aucune tâche datée à calculer : donnez des dates aux tâches du planning.</p>
      ) : (
        <>
          <p className="plan-chance-answer" data-testid="chance-answer">
            <strong>{chanceText(chanceBy(result, target))}</strong> de chances de finir au plus tard le {formatDateFr(target)}.
          </p>
          <p data-testid="chance-dates">
            Une fois sur deux, le planning finit au plus tard le <strong>{formatDateFr(endAt(result, 0.5)!)}</strong>. Huit fois sur dix, au plus tard le <strong>{formatDateFr(endAt(result, 0.8)!)}</strong>.
          </p>
          <div className="plan-chance-settings">
            <label>
              Date à tenir
              <input type="date" value={typed ?? target} onChange={(e) => setTyped(e.target.value)} onBlur={leaveTarget} onKeyDown={(e) => e.key === 'Enter' && leaveTarget()} data-testid="chance-target" />
            </label>
            <label>
              Incertitude des tâches
              <select value={settings.spread} onChange={(e) => change({ ...settings, spread: e.target.value as Spread })} data-testid="chance-spread">
                {SPREADS.map((s) => (
                  <option key={s} value={s}>
                    {SPREAD_LABELS[s]}
                  </option>
                ))}
              </select>
            </label>
            {risks.length > 0 && (
              <label className="plan-chance-risks">
                <input type="checkbox" checked={settings.risks} onChange={(e) => change({ ...settings, risks: e.target.checked })} data-testid="chance-risks" /> Compter {risks.some((r) => r.days < 0) ? `${plural(risks.length, 'risque ou opportunité', 'risques et opportunités')} avec un délai` : `${plural(risks.length, 'risque ouvert', 'risques ouverts')} avec un délai`}
              </label>
            )}
          </div>
          {error && (
            <p className="field-error" role="alert">
              {error}
            </p>
          )}
          {result.skipped.length > 0 && (
            <p className="muted small">{plural(result.skipped.length, 'tâche n’est pas comptée', 'tâches ne sont pas comptées')} : dépendances en boucle ou dates hors du calendrier.</p>
          )}
          <Chart name="chance-fins" height={200} model={endsModel(result, target)} />
          <h3>Tâches qui pèsent le plus sur la fin</h3>
          {listed.length === 0 ? (
            <p className="muted">Aucune tâche ne fait glisser la fin avec ces réglages.</p>
          ) : (
            <table className="table" aria-label="Tâches qui pèsent le plus sur la date de fin" data-testid="chance-weights">
              <thead>
                <tr>
                  <th scope="col">Tâche</th>
                  <th scope="col" className="num">
                    Retard moyen apporté
                  </th>
                  <th scope="col" className="num">
                    Décide de la fin
                  </th>
                  <th scope="col">Incertitude</th>
                </tr>
              </thead>
              <tbody>
                {listed.map((w) => (
                  <tr key={w.id}>
                    <td>
                      <button type="button" className="link-button" onClick={() => onOpen(w.id)}>
                        <span className="ref">{itemOf(w.id)?.ref}</span> {itemOf(w.id)?.title}
                      </button>
                    </td>
                    <td className="num">{w.days.toLocaleString('fr-FR')} j</td>
                    <td className="num">{w.decides === 0 ? 'presque jamais' : `${Math.round(w.decides * 100)} % des fois`}</td>
                    <td>
                      <select aria-label={`Incertitude de ${itemOf(w.id)?.ref ?? ''}`} value={settings.items[w.id] ?? ''} onChange={(e) => setSpread(w.id, e.target.value as Spread | '')}>
                        <option value="">Comme les autres</option>
                        {SPREADS.map((s) => (
                          <option key={s} value={s}>
                            {SPREAD_LABELS[s]}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <HowComputed>{HOW}</HowComputed>
        </>
      )}
    </Modal>
  );
}

const idRev = ({ id, rev }: Pick<ChanceStudy, 'id' | 'rev'>) => ({ id, rev });
