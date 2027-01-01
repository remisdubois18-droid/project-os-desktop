/**
 * Onglet « Journal de chantier » (D-1341 ; UC-16) : une ligne par jour, la plus récente d'abord. Rien n'est déduit : une journée non notée est
 * dite, jamais remplie à la place de la personne.
 */
import type { SortColumns } from '../../../core/domain/table-sort';
import { SortTh, useTableSort } from '../../components/table-sort/TableSort';
import { useMemo, useState } from 'react';
import type { Item } from '../../../core/contracts/entities';
import { toIsoDate } from '../../../core/domain/dates';
import { findType } from '../../../core/domain/method-model';
import { itemRightNote, itemWritable } from '../../../core/domain/project-writable';
import { formatAmount } from '../../../core/finance/format';
import { resolveRaidConfig } from '../../../core/raid/config';
import { crewCompanies, siteDayTitle, dayDoubts, daysToNote, incidentFollower, incidentNote, incidentTitle, inMonth, monthsOf, resolveSitelogConfig, siteDays, sitelogFigures, sitelogTotals, weatherText, type SiteDay, type SitelogConfig } from '../../../core/sitelog';
import { formatDate, monthInWords, weekdayOf } from '../../components/dates';
import { rowGestureFocus } from '../../components/gesture-focus';
import { KeyFigures } from '../../components/KeyFigures';
import { PageActions } from '../../components/page-actions';
import { RegisterExportButton } from '../../components/print/RegisterExportButton';
import { MoreRow, useSliced } from '../../components/slice-row';
import { SpaceCard } from '../../components/SpaceCard';
import { plural } from '../../components/text';
import { TwinCardsNotice } from '../../components/TwinCardsNotice';
import { Button, EmptyState, FormField } from '../../components/ui';
import { useProjectWorkday } from '../projects/views/use-project-calendars';
import type { ProjectContext } from '../types';
import { DayDialog, type DayTyped } from './DayDialog';
import { PhoneDialog } from './PhoneDialog';

/** Jours sans journal montrés à la fois. */
const MISSING_SHOWN = 5;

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
  /** Saisie commencée sur une autre date, à ajouter à cette journée. */
  typed?: DayTyped;
}

/** Ce que compare chaque titre (D-1544) ; la météo et les travaux sont des textes. */
const SORTS: SortColumns<SiteDay> = {
  date: { value: (d) => d.date },
  people: { value: (d) => d.people, first: -1 },
  deliveries: { value: (d) => d.deliveries.length + d.receipts.length || null, first: -1 },
  incidents: { value: (d) => d.incidents.length || null, first: -1 },
};

function Days({ ctx, config, days, today, month, writable, onEdit }: { ctx: ProjectContext; config: SitelogConfig; days: readonly SiteDay[]; today: string; month: string; writable: boolean; onEdit: (d: SiteDay, from: HTMLElement) => void }) {
  const sort = useTableSort(`sitelog ${ctx.project.id}`, days, SORTS);
  const rows = useSliced()(sort.rows, month);
  const follow = followType(ctx);
  const canFollow = follow !== null && itemWritable(ctx.project, ctx.method.definition, follow.key);
  const followed = useMemo(() => incidentFollower(ctx.items, follow?.key, follow?.roles?.description), [ctx.items, follow]);
  // Une colonne que la méthode ne suit pas ne se montre pas.
  const has = {
    weather: !!(config.morningField ?? config.afternoonField ?? config.lowField ?? config.highField ?? config.lostHoursField),
    crew: !!config.crewField,
    work: !!config.workField,
    deliveries: !!config.deliveriesField || days.some((d) => d.receipts.length > 0),
    incidents: !!config.incidentsField,
  };
  const span = 1 + Object.values(has).filter(Boolean).length + (writable ? 1 : 0);
  const none = <span className="muted">—</span>;
  return (
    <div className="table-wrap">
      <table className="table sitelog-table">
        <caption className="sr-only">Journées du chantier</caption>
        <thead>
          <tr>
            <SortTh by={sort} id="date">Journée</SortTh>
            {has.weather && <th scope="col">Météo</th>}
            {has.crew && <SortTh by={sort} id="people" className="sitelog-crew-column">Effectifs</SortTh>}
            {has.work && <th scope="col">Travaux</th>}
            {has.deliveries && <SortTh by={sort} id="deliveries">Livraisons</SortTh>}
            {has.incidents && <SortTh by={sort} id="incidents">Incidents</SortTh>}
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
                {dayDoubts(d, today).map((text) => (
                  <div key={text} className="sitelog-note">
                    À vérifier : {text}
                  </div>
                ))}
                {d.photos > 0 && <div className="sitelog-note">{plural(d.photos, 'photo', 'photos')}</div>}
              </td>
              {has.weather && (
                <td>
                  {weatherText(d) || none}
                  {d.lostHours > 0 && <div className="sitelog-note">{formatAmount(d.lostHours)} h perdues</div>}
                </td>
              )}
              {has.crew && (
                <td>
                  {d.people === null && d.crewOther.length === 0 && none}
                  {d.people !== null && plural(d.people, 'personne', 'personnes', 'Personne')}
                  {[...d.crew.map((c) => `${c.company}\u00a0: ${c.people}`), ...d.crewOther].map((line, n) => (
                    <div key={n} className="sitelog-note">
                      {line}
                    </div>
                  ))}
                </td>
              )}
              {has.work && <td className="sitelog-work">{d.work || none}</td>}
              {has.deliveries && (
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
              )}
              {has.incidents && (
                <td>
                  {d.incidents.length === 0 ? (
                    none
                  ) : (
                    <ul>
                      {d.incidents.map((x, n) => {
                        const title = incidentTitle(d, x);
                        const known = followed(d, x);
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
                                  onClick={() => ctx.createItem(follow.key, { title, ...(follow.roles?.description ? { fields: { [follow.roles.description]: incidentNote(d, x) } } : {}) })}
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
              )}
              {writable && (
                <td>
                  <Button size="sm" aria-label={`Modifier la journée ${d.date ? `du ${formatDate(d.date)}` : d.ref}`} onClick={(e) => onEdit(d, e.currentTarget)}>
                    Modifier…
                  </Button>
                </td>
              )}
            </tr>
          ))}
          <MoreRow slice={rows} what="journées" span={span} />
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
  const [phone, setPhone] = useState<Asked['end'] | null>(null);
  const companies = useMemo(() => crewCompanies(def, days, ctx.items), [def, days, ctx.items]);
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
  const open = (id: string | null, date: string, end: Asked['end'], typed?: DayTyped) => setAsked({ item: ctx.items.find((i) => i.id === id) ?? null, date, end, ...(typed ? { typed } : {}) });
  const note = (date: string, from: HTMLElement) => {
    const day = days.find((d) => d.date === date);
    if (!day && bySheet) return ctx.createItem(config.typeKey, { title: siteDayTitle(date), fields: { [config.dateField]: date } });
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
        {writable && (
          <Button
            onClick={(e) => {
              const end = rowGestureFocus(e.currentTarget);
              setPhone(() => end);
            }}
          >
            Noter avec un téléphone…
          </Button>
        )}
        {days.length > 0 && <RegisterExportButton key={month} register="sitelog" project={ctx.project} month={month} />}
      </PageActions>
      {writable && (
        <TwinCardsNotice
          module="sitelog"
          project={ctx.project}
          items={ctx.items}
          nameOf={(i) => i.title}
          lead={(n) => plural(n, 'journée est notée deux fois', 'journées sont notées deux fois')}
          whyNot={(i) => itemRightNote(ctx.project, def, i.typeKey, 'delete')}
          openItem={ctx.openItem}
        />
      )}
      {days.length === 0 ? (
        <EmptyState title="Aucune journée notée dans ce projet.">Notez chaque jour la météo, qui était là, ce qui a été livré et ce qui s’est mal passé.</EmptyState>
      ) : (
        <>
          <KeyFigures figures={sitelogFigures(sitelogTotals(shown), config)} label="Journal en bref" testId="sitelog" />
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
          <Days ctx={ctx} config={config} days={shown} today={today} month={month} writable={writable} onEdit={(d, from) => open(d.id, d.date ?? '', rowGestureFocus(from))} />
        </>
      )}
      {phone && (
        <PhoneDialog
          projectId={ctx.project.id}
          projectName={ctx.project.name}
          onClose={() => {
            setPhone(null);
            phone(true);
          }}
        />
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
          typed={asked.typed}
          onOther={(id, typed) => open(id, days.find((d) => d.id === id)?.date ?? '', asked.end, typed)}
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
  const { config, days, today } = useDays(ctx);
  // Une date à venir est une faute de frappe, pas la dernière journée du chantier (D-1498).
  const last = days.find((d) => d.date !== null && d.date <= today);
  return (
    <SpaceCard
      title="Journal de chantier"
      testId="sitelog"
      figures={config ? sitelogFigures(sitelogTotals(days), config) : []}
      lines={(last?.incidents ?? []).map((text) => ({ id: last!.id, text: `${formatDate(last!.date!)} : ${text}` }))}
      nothing={!!config && days.length === 0}
      empty={!config ? 'Réglage de la méthode à corriger dans le Studio.' : last ? `Dernière journée notée : ${formatDate(last.date!)}.` : 'Aucune journée datée jusqu’à aujourd’hui.'}
      more="Voir le journal"
      onOpen={ctx.openItem}
      onMore={() => ctx.showTab('sitelog')}
    />
  );
}
