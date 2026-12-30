/**
 * Onglet « Journal de chantier » (D-1341 ; UC-16) : une ligne par jour, la plus récente d'abord. Rien n'est déduit : une journée non notée est
 * dite, jamais remplie à la place de la personne.
 */
import { useMemo, useState } from 'react';
import type { Item } from '../../../core/contracts/entities';
import { formatDateFr, toIsoDate } from '../../../core/domain/dates';
import { findType } from '../../../core/domain/method-model';
import { itemWritable } from '../../../core/domain/project-writable';
import { cutText } from '../../../core/domain/text';
import { formatAmount } from '../../../core/finance/format';
import { resolveProcurementConfig } from '../../../core/procurement/config';
import { resolveRaidConfig } from '../../../core/raid/config';
import { companyKey, daysToNote, inMonth, monthsOf, resolveSitelogConfig, siteDays, sitelogFigures, sitelogTotals, weatherText, type SiteDay } from '../../../core/sitelog';
import { formatDate, monthInWords, weekdayOf } from '../../components/dates';
import { rowGestureFocus } from '../../components/gesture-focus';
import { KeyFigures } from '../../components/KeyFigures';
import { PageActions } from '../../components/page-actions';
import { RegisterExportButton } from '../../components/print/RegisterExportButton';
import { MoreRow, useSliced } from '../../components/slice-row';
import { SpaceCard } from '../../components/SpaceCard';
import { plural } from '../../components/text';
import { Button, EmptyState, FormField } from '../../components/ui';
import { useProjectWorkday } from '../projects/views/use-project-calendars';
import type { ProjectContext } from '../types';
import { DayDialog } from './DayDialog';

/** Jours sans journal montrés à la fois. */
const MISSING_SHOWN = 5;
/** Longueur d'un titre d'élément. */
const TITLE_MAX = 200;

function useDays(ctx: ProjectContext) {
  const def = ctx.method.definition;
  const state = useMemo(() => resolveSitelogConfig(def), [def]);
  const days = useMemo(() => (state.config ? siteDays(def, state.config, ctx.items) : []), [def, state, ctx.items]);
  return { ...state, days, today: toIsoDate(new Date()) };
}

/** Type où se suit un incident : un problème si la méthode en a un, une action sinon. */
function followType(ctx: ProjectContext) {
  const def = ctx.method.definition;
  const key = resolveRaidConfig(def).config?.problems?.[0]?.typeKey ?? def.objectTypes.find((t) => t.traits.includes('action'))?.key;
  return key ? (findType(def, key) ?? null) : null;
}

interface Asked {
  item: Item | null;
  date: string;
  end: (saved: boolean) => void;
}

function Days({ ctx, days, month, writable, onEdit }: { ctx: ProjectContext; days: readonly SiteDay[]; month: string; writable: boolean; onEdit: (d: SiteDay, from: HTMLElement) => void }) {
  const rows = useSliced()(days, month);
  const follow = followType(ctx);
  const canFollow = follow !== null && itemWritable(ctx.project, ctx.method.definition, follow.key);
  const followed = useMemo(() => new Map(ctx.items.filter((i) => !i.deletedAt && i.typeKey === follow?.key).map((i) => [i.title, i])), [ctx.items, follow]);
  const none = <span className="muted">—</span>;
  return (
    <div className="table-wrap">
      <table className="table sitelog-table">
        <caption className="sr-only">Journées du chantier</caption>
        <thead>
          <tr>
            <th scope="col">Journée</th>
            <th scope="col">Météo</th>
            <th scope="col" className="sitelog-crew-column">
              Effectifs
            </th>
            <th scope="col">Travaux</th>
            <th scope="col">Livraisons</th>
            <th scope="col">Incidents</th>
            {writable && <th scope="col">Gestes</th>}
          </tr>
        </thead>
        <tbody>
          {rows.shown.map((d) => (
            <tr key={d.id} data-day={d.date ?? ''}>
              <td>
                <button type="button" className="link-button" onClick={() => ctx.openItem(d.id)}>
                  {d.date ? `${weekdayOf(d.date)} ${formatDate(d.date)}` : `${d.ref}, sans date`}
                </button>
                {d.twice && <div className="sitelog-note">Notée deux fois ({d.ref})</div>}
                {d.photos > 0 && <div className="sitelog-note">{plural(d.photos, 'photo', 'photos')}</div>}
              </td>
              <td>
                {weatherText(d) || none}
                {d.lostHours > 0 && <div className="sitelog-note">{formatAmount(d.lostHours)} h perdues</div>}
              </td>
              <td>
                {d.people === null && d.crewOther.length === 0 && none}
                {d.people !== null && plural(d.people, 'personne', 'personnes', 'Personne')}
                {[...d.crew.map((c) => `${c.company}\u00a0: ${c.people}`), ...d.crewOther].map((line, n) => (
                  <div key={n} className="sitelog-note">
                    {line}
                  </div>
                ))}
              </td>
              <td className="sitelog-work">{d.work || none}</td>
              <td>
                {d.deliveries.length + d.receipts.length === 0 ? (
                  none
                ) : (
                  <ul>
                    {d.deliveries.map((x, n) => (
                      <li key={n}>{x}</li>
                    ))}
                    {d.receipts.map((r) => (
                      <li key={r.id}>
                        <button type="button" className="link-button" onClick={() => ctx.openItem(r.id)}>
                          <span className="ref">{r.ref}</span> {r.title}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </td>
              <td>
                {d.incidents.length === 0 ? (
                  none
                ) : (
                  <ul>
                    {d.incidents.map((x, n) => {
                      const title = cutText(x, TITLE_MAX).trim();
                      const known = followed.get(title);
                      return (
                        <li key={n}>
                          {x}{' '}
                          {known ? (
                            <button type="button" className="link-button" aria-label={`Ouvrir ${known.ref}, suite de : ${title}`} onClick={() => ctx.openItem(known.id)}>
                              {known.ref}
                            </button>
                          ) : (
                            canFollow && (
                              <Button
                                size="sm"
                                variant="ghost"
                                aria-label={`Suivre l’incident : ${title}`}
                                onClick={() => ctx.createItem(follow.key, { title, ...(follow.roles?.description ? { fields: { [follow.roles.description]: `Incident noté dans le journal de chantier${d.date ? ` le ${formatDateFr(d.date)}` : ''} : ${x}` } } : {}) })}
                              >
                                Suivre…
                              </Button>
                            )
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </td>
              {writable && (
                <td>
                  <Button size="sm" aria-label={`Modifier la journée ${d.date ? `du ${formatDate(d.date)}` : d.ref}`} onClick={(e) => onEdit(d, e.currentTarget)}>
                    Modifier…
                  </Button>
                </td>
              )}
            </tr>
          ))}
          <MoreRow slice={rows} what="journées" span={7} />
        </tbody>
      </table>
    </div>
  );
}

export function SitelogTab({ ctx }: { ctx: ProjectContext }) {
  const { config, issues, days, today } = useDays(ctx);
  const def = ctx.method.definition;
  const worked = useProjectWorkday(ctx.project.id, today);
  const [chosen, setMonth] = useState('');
  const [asked, setAsked] = useState<Asked | null>(null);
  const companies = useMemo(() => {
    const suppliers = new Set((resolveProcurementConfig(def).config?.suppliers ?? []).map((s) => s.typeKey));
    const names = [...days.flatMap((d) => d.crew.map((c) => c.company)), ...ctx.items.filter((i) => !i.deletedAt && suppliers.has(i.typeKey)).map((i) => i.title)];
    return [...new Map(names.map((n) => [companyKey(n), n])).values()].sort((a, b) => a.localeCompare(b, 'fr'));
  }, [def, days, ctx.items]);
  if (!config) {
    return (
      <div className="banner banner-error" role="alert">
        <strong>Réglage du journal de chantier à corriger dans la méthode :</strong>
        <ul>
          {issues.map((i, n) => (
            <li key={n}>{i.message}</li>
          ))}
        </ul>
      </div>
    );
  }
  const type = findType(def, config.typeKey)!;
  const writable = itemWritable(ctx.project, def, config.typeKey);
  const months = monthsOf(days);
  const month = months.includes(chosen) ? chosen : '';
  const shown = inMonth(days, month);
  const missing = writable && worked ? daysToNote(days, today, worked, month).reverse() : [];
  // Un champ que la fenêtre ne connaît pas est exigé par la méthode : la fiche complète le demande.
  const known = new Set<string>(Object.values(config));
  const bySheet = type.fields.some((f) => (f.required || f.requiredWhen) && f.defaultValue === undefined && !f.formula && (!known.has(f.key) || f.key === config.photosField));
  const open = (id: string | null, date: string, end: Asked['end']) => setAsked({ item: ctx.items.find((i) => i.id === id) ?? null, date, end });
  const note = (date: string, from: HTMLElement) => {
    const day = days.find((d) => d.date === date);
    if (!day && bySheet) return ctx.createItem(config.typeKey, { fields: { [config.dateField]: date } });
    open(day?.id ?? null, date, rowGestureFocus(from));
  };
  return (
    <section className="sitelog-tab" aria-labelledby="sitelog-title">
      <h2 id="sitelog-title" className="sr-only">
        Journal de chantier
      </h2>
      <PageActions>
        {writable && (
          <Button variant="primary" data-shortcut="new" onClick={(e) => note(today, e.currentTarget)}>
            {days.some((d) => d.date === today) ? 'Compléter aujourd’hui' : 'Noter la journée'}
          </Button>
        )}
        {days.length > 0 && <RegisterExportButton key={month} register="sitelog" project={ctx.project} month={month} />}
      </PageActions>
      {days.length === 0 ? (
        <EmptyState title="Aucune journée notée dans ce projet.">Notez chaque jour la météo, qui était là, ce qui a été livré et ce qui s’est mal passé.</EmptyState>
      ) : (
        <>
          <KeyFigures figures={sitelogFigures(sitelogTotals(shown))} label="Journal en bref" testId="sitelog" />
          {months.length > 1 && (
            <div className="sitelog-head">
              <FormField label="Montrer" htmlFor="sitelog-month">
                <select id="sitelog-month" value={month} onChange={(e) => setMonth(e.target.value)}>
                  <option value="">Toutes les journées</option>
                  {months.map((m) => (
                    <option key={m} value={m}>
                      {monthInWords(m)}
                    </option>
                  ))}
                </select>
              </FormField>
            </div>
          )}
          {missing.length > 0 && (
            <div className="sitelog-missing small" data-missing={missing.length}>
              <span>{plural(missing.length, 'jour travaillé sans journal', 'jours travaillés sans journal')} :</span>
              {missing.slice(0, MISSING_SHOWN).map((d) => (
                <button key={d} type="button" className="link-button" aria-label={`Noter la journée du ${formatDate(d)}`} onClick={(e) => note(d, e.currentTarget)}>
                  {formatDate(d)}
                </button>
              ))}
              {missing.length > MISSING_SHOWN && <span className="muted">et {plural(missing.length - MISSING_SHOWN, 'autre avant', 'autres avant')}</span>}
            </div>
          )}
          <Days ctx={ctx} days={shown} month={month} writable={writable} onEdit={(d, from) => open(d.id, d.date ?? '', rowGestureFocus(from))} />
        </>
      )}
      {asked && (
        <DayDialog
          key={asked.item?.id ?? asked.date}
          projectId={ctx.project.id}
          type={type}
          config={config}
          item={asked.item}
          date={asked.date}
          days={days}
          companies={companies}
          today={today}
          onOther={(id) => open(id, days.find((d) => d.id === id)?.date ?? '', asked.end)}
          onClose={(saved) => {
            setAsked(null);
            if (saved) asked.end(true);
          }}
        />
      )}
    </section>
  );
}

/** Encart du tableau de bord : les chiffres du journal, puis les incidents de la dernière journée notée. */
export function SitelogCard({ ctx }: { ctx: ProjectContext }) {
  const { config, days } = useDays(ctx);
  const last = days.find((d) => d.date !== null);
  return (
    <SpaceCard
      title="Journal de chantier"
      testId="sitelog"
      figures={config ? sitelogFigures(sitelogTotals(days)) : []}
      lines={(last?.incidents ?? []).map((text) => ({ id: last!.id, text: `${formatDate(last!.date!)} : ${text}` }))}
      nothing={!!config && days.length === 0}
      empty={!config ? 'Réglage de la méthode à corriger dans le Studio.' : last ? `Dernière journée notée : ${formatDate(last.date!)}.` : 'Aucune journée datée.'}
      more="Voir le journal"
      onOpen={ctx.openItem}
      onMore={() => ctx.showTab('sitelog')}
    />
  );
}
