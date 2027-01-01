/**
 * Onglet « Ressources » d'un projet (BAO-5, UC-18) : affectations des éléments à plusieurs personnes (parts en %), personnes du
 * projet avec leur charge prévue, taux et coût prévus. La fiche ressource s'ouvre depuis le nom d'une personne. Le serveur rend la
 * charge, les taux et les coûts : l'écran ne calcule rien.
 */
import type { SortColumns } from '../../../core/domain/table-sort';
import { SortTh, useTableSort } from '../../components/table-sort/TableSort';
import { useId, useMemo, useState } from 'react';
import type { ProjectResources, ResourceItem } from '../../../core/contracts/api/resources';
import { toIsoDate } from '../../../core/domain/dates';
import { projectWritable, readOnlyNote } from '../../../core/domain/project-writable';
import { formatAmount } from '../../../core/finance/format';
import { ASSIGNMENT_PARTS_MAX } from '../../../core/resources';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { usePeopleChanged, useProfileNames } from '../../components/people-context';
import { PROFILE_SUFFIX } from '../../components/profile-text';
import { useToast } from '../../components/toast';
import { useLockGuard } from '../../components/leave-guard';
import { MoreRow, useSliced } from '../../components/slice-row';
import { Button, ErrorBanner, Modal, Spinner } from '../../components/ui';
import type { ProjectContext } from '../types';
import { ResourceCardDialog } from './ResourceCardDialog';
import {
  checkDraft,
  costText,
  NOT_WRITABLE,
  partsText,
  personRows,
  type PersonRow,
  rateCellText,
  REST_RULE,
  RESOURCES_INTRO,
  RATES_HIDDEN,
  RESOURCES_STATION_NOTE,
  restText,
  type DraftPart,
} from './resources-messages';
import { TakeOverNotice } from '../../components/TakeOver';
import './resources.css';

/** Fenêtre d'affectation d'un élément : une ligne par personne, sa part en %. Valeurs absolues : la liste remplace les parts de l'élément. */
function AssignDialog({ projectId, item, people, onClose, onSaved }: { projectId: string; item: ResourceItem; people: ProjectResources['people']; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const id = useId();
  const known = item.parts.filter((p) => p.personId !== null);
  const profiles = useProfileNames();
  const [draft, setDraft] = useState<DraftPart[]>(known.length ? known.map((p) => ({ personId: p.personId!, percent: String(p.percent).replace('.', ',') })) : [{ personId: '', percent: '' }]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [startDraft] = useState(draft);
  // Verrouillage de l'espace (FDP-04) : lignes ajoutées ou retirées par des boutons, qu'une copie ne rendrait pas.
  const changed = draft !== startDraft;
  useLockGuard(changed, 'refuse');
  const check = checkDraft(draft);
  const removed = item.parts.filter((p) => p.personId === null);
  const set = (k: number, patch: Partial<DraftPart>) => setDraft(draft.map((d, i) => (i === k ? { ...d, ...patch } : d)));
  const save = async () => {
    if (!check.ok) return;
    setBusy(true);
    setError(null);
    try {
      await call('resources.assign', { projectId, itemId: item.itemId, parts: check.parts });
      toast.success(check.parts.length ? `Affectations de ${item.ref} enregistrées` : `Affectations de ${item.ref} retirées`);
      onSaved();
      onClose();
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      title={`Affecter — ${item.ref} ${item.title}`}
      onClose={onClose}
      unsaved={changed && !busy}
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>
            Annuler
          </Button>
          <Button data-shortcut="save" variant="primary" onClick={() => void save()} disabled={busy || !check.ok} data-resources="enregistrer-affectations">
            Enregistrer
          </Button>
        </>
      }
    >
      <ErrorBanner error={error} title="Affectations non enregistrées." />
      <p className="small">
        Charge de l’élément : {item.load === null ? 'aucune charge saisie (les parts compteront quand elle le sera)' : formatAmount(item.load)}. Personne du champ « personne » : {item.person ?? 'aucune'}.
      </p>
      {removed.length > 0 && (
        <p className="small" role="note" data-resources="personne-retiree">
          {partsText(removed)} : cette part n’a plus de personne (elle est comptée sans ressource et sans coût). Enregistrer la remplace par les parts ci-dessous.
        </p>
      )}
      {people.length === 0 ? (
        <p className="small muted" role="note">
          Aucune personne n’est inscrite. Ajoutez-les d’abord dans le Portefeuille, rubrique « Liste des personnes ».
        </p>
      ) : (
        <div className="resources-parts" data-resources="parts">
          {draft.map((d, k) => (
            <div className="resources-part" key={k}>
              <div>
                <label htmlFor={`${id}-p-${k}`}>Personne {k + 1}</label>
                <select id={`${id}-p-${k}`} value={d.personId} disabled={busy} onChange={(e) => set(k, { personId: e.target.value })}>
                  <option value="">— choisir —</option>
                  {people.map((p) => (
                    <option key={p.personId} value={p.personId}>
                      {p.name}
                      {profiles.has(p.name) && ` ${PROFILE_SUFFIX}`}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor={`${id}-v-${k}`}>Part {k + 1} (%)</label>
                <input id={`${id}-v-${k}`} inputMode="decimal" value={d.percent} disabled={busy} onChange={(e) => set(k, { percent: e.target.value })} />
              </div>
              <Button size="sm" disabled={busy} onClick={() => setDraft(draft.length > 1 ? draft.filter((_, i) => i !== k) : [{ personId: '', percent: '' }])} aria-label={`Retirer la part ${k + 1}`}>
                Retirer
              </Button>
            </div>
          ))}
          <div>
            <Button size="sm" disabled={busy || draft.length >= ASSIGNMENT_PARTS_MAX} onClick={() => setDraft([...draft, { personId: '', percent: '' }])} data-resources="ajouter-part">
              Ajouter une personne
            </Button>
          </div>
        </div>
      )}
      <p className="small" role="status" data-resources="total-parts">
        {check.ok ? `Total des parts : ${formatAmount(check.total)} % ; reste : ${restText(Math.round((100 - check.total) * 100) / 100, item.person)}.` : check.message}
      </p>
      <p className="small muted">{REST_RULE}</p>
    </Modal>
  );
}

type CostItem = NonNullable<ProjectResources['cost']>['items'][number];
/** Personne du projet ; `idle` : inscrite, sans charge ici. */
type PersonLine = PersonRow & { idle?: true };
const NO_ITEMS: readonly ResourceItem[] = [];
const NO_COSTS: readonly CostItem[] = [];
/** Ce que compare chaque titre (D-1544). */
const ITEM_SORTS: SortColumns<ResourceItem> = {
  ref: { value: (i) => i.ref },
  load: { value: (i) => i.load, first: -1 },
  parts: { value: (i) => i.parts.length || null, first: -1 },
  rest: { value: (i) => i.rest, first: -1 },
};
const COST_SORTS: SortColumns<CostItem> = { ref: { value: (i) => i.ref }, load: { value: (i) => i.load, first: -1 }, cost: { value: (i) => i.cost, first: -1 } };
const PERSON_SORTS: SortColumns<PersonLine> = { name: { value: (p) => p.label }, load: { value: (p) => p.load, first: -1 } };
/** Un coût réservé ne se devine pas par l'ordre : sans droit de le lire, sa colonne ne trie pas. */
const PERSON_COST_SORTS: SortColumns<PersonLine> = { ...PERSON_SORTS, cost: { value: (p) => p.cost?.cost, first: -1 } };
const personLines = (r: ProjectResources): PersonLine[] => {
  const rows = personRows(r);
  return [...rows, ...r.people.filter((x) => !rows.some((row) => row.personId === x.personId)).map((x): PersonLine => ({ key: x.personId, personId: x.personId, label: x.name, outside: false, load: null, rate: undefined, cost: null, idle: true }))];
};

export function ResourcesTab({ ctx }: { ctx: ProjectContext }) {
  const projectId = ctx.project.id;
  const q = useQuery(
    () => call('resources.project', { projectId }),
    [projectId],
    (n) => n.some((x) => x.projectId === projectId || x.entityKind.startsWith('resource_') || x.entityKind === 'workspace'),
  );
  usePeopleChanged(q.reload);
  const profiles = useProfileNames();
  const [assigning, setAssigning] = useState<ResourceItem | null>(null);
  const [card, setCard] = useState<string | null>(null);
  const cut = useSliced();
  const r = q.data;
  const people = useMemo(() => (r?.configured ? personLines(r) : []), [r]);
  const itemSort = useTableSort(`resource-items ${projectId}`, r?.items ?? NO_ITEMS, ITEM_SORTS);
  const costSort = useTableSort(`resource-costs ${projectId}`, r?.cost?.items ?? NO_COSTS, COST_SORTS);
  const personSort = useTableSort(`resource-people ${projectId}`, people, r?.ratesHidden ? PERSON_SORTS : PERSON_COST_SORTS);
  if (q.error) return <ErrorBanner error={q.error} title="Impossible de lire les ressources du projet." />;
  if (r === undefined) return <Spinner />;
  if (!r.configured) {
    return (
      <p className="muted" data-resources="non-configure">
        La méthode de ce projet ne configure pas la charge : il n’y a ni charge à affecter ni coût à prévoir.
      </p>
    );
  }
  const writable = projectWritable(ctx.project, 'temps');
  const today = toIsoDate(new Date());
  const [items, costs] = [cut(itemSort.rows, 'charge'), cut(costSort.rows, 'cout')];
  return (
    <div className="finance" data-resources="onglet">
      <p className="small" role="note">
        {RESOURCES_INTRO}
      </p>
      <TakeOverNotice project={ctx.project} writable={writable} />
      <section className="finance-block" aria-labelledby="resources-assign-title" data-resources="affectations">
        <h2 id="resources-assign-title">Affectations des éléments</h2>
        {!writable && (
          <p className="small muted" role="note">
            {readOnlyNote(ctx.project, 'temps') ?? NOT_WRITABLE}
          </p>
        )}
        {r.items.length === 0 ? (
          <p className="muted small">Aucun élément d’un type qui porte une charge.</p>
        ) : (
          <div className="table-wrap">
            <table aria-label="Affectations des éléments" className="table">
              <thead>
                <tr>
                  <SortTh by={itemSort} id="ref">Élément</SortTh>
                  <SortTh by={itemSort} id="load" className="finance-num">
                    Charge ({r.unit})
                  </SortTh>
                  <SortTh by={itemSort} id="parts">Personnes affectées</SortTh>
                  <SortTh by={itemSort} id="rest">Reste</SortTh>
                  {writable && <th scope="col">Action</th>}
                </tr>
              </thead>
              <tbody>
                {items.shown.map((it) => (
                  <tr key={it.itemId} data-item={it.ref}>
                    <th scope="row">
                      <button type="button" className="link-button" onClick={() => ctx.openItem(it.itemId)}>
                        <span className="ref">{it.ref}</span> {it.title}
                      </button>
                      {it.done && <span className="muted small"> (terminé)</span>}
                    </th>
                    <td className="finance-num">{it.load === null ? <span className="muted">—</span> : formatAmount(it.load)}</td>
                    <td data-resources="parts-element">{partsText(it.parts)}</td>
                    <td data-resources="reste-element">{restText(it.rest, it.person, it.parts)}</td>
                    {writable && (
                      <td>
                        <Button size="sm" onClick={() => setAssigning(it)} aria-label={`Affecter ${it.ref} ${it.title}`}>
                          Affecter
                        </Button>
                      </td>
                    )}
                  </tr>
                ))}
                <MoreRow slice={items} what="éléments" span={writable ? 5 : 4} />
              </tbody>
            </table>
          </div>
        )}
        <p className="small muted">{REST_RULE}</p>
      </section>

      <section className="finance-block" aria-labelledby="resources-people-title" data-resources="personnes">
        <h2 id="resources-people-title">Personnes du projet</h2>
        {people.length === 0 ? (
          <p className="muted small">Aucune personne ne porte de charge dans ce projet.</p>
        ) : (
          <div className="table-wrap">
            <table aria-label="Personnes du projet" className="table">
              <thead>
                <tr>
                  <SortTh by={personSort} id="name">Personne</SortTh>
                  <SortTh by={personSort} id="load" className="finance-num">
                    Charge prévue ({r.unit})
                  </SortTh>
                  <th scope="col">Taux</th>
                  <SortTh by={personSort} id="cost" className="finance-num">
                    Coût prévu ({r.currency})
                  </SortTh>
                </tr>
              </thead>
              <tbody>
                {personSort.rows.map((p) => (
                  <tr key={p.key} data-person={p.label}>
                    <th scope="row">
                      {p.personId ? (
                        <button type="button" className="link-button" onClick={() => setCard(p.personId)} aria-label={`Ouvrir la fiche ressource de ${p.label}`}>
                          {p.label}
                          {profiles.has(p.label) && ` ${PROFILE_SUFFIX}`}
                        </button>
                      ) : (
                        <>
                          {p.label} {p.outside && <span className="muted small">(hors de la liste des personnes)</span>}
                        </>
                      )}
                    </th>
                    <td className="finance-num">{p.load === null ? <span className="muted">—</span> : formatAmount(p.load)}</td>
                    <td data-resources="taux">{p.idle ? '—' : rateCellText(p.rate, today)}</td>
                    <td className="finance-num" data-resources="cout">
                      {p.cost && !r.ratesHidden ? costText(p.cost, r.currency, r.unit) : <span className="muted">—</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="small muted">Le nom d’une personne ouvre sa fiche ressource. Les personnes viennent du Portefeuille, rubrique « Liste des personnes ».</p>
      </section>

      {r.ratesHidden && (
        <p className="muted" role="note" data-resources="taux-reserves">
          {RATES_HIDDEN}
        </p>
      )}
      {r.cost && !r.ratesHidden && (
        <section className="finance-block" aria-labelledby="resources-cost-title" data-resources="cout-prevu">
          <h2 id="resources-cost-title">Coût prévu des ressources</h2>
          <p data-resources="cout-total">
            <strong>Coût total : {costText(r.cost.total, r.currency, r.unit)}</strong> pour {formatAmount(r.cost.total.load)} {r.unit} de charge, éléments terminés compris.
          </p>
          <p data-resources="cout-restant">
            Coût restant : {costText(r.cost.remaining, r.currency, r.unit)} pour {formatAmount(r.cost.remaining.load)} {r.unit} de charge des éléments non terminés.
          </p>
          {r.cost.notApplied.length > 0 && (
            <div className="finance-ignored" role="note" data-resources="taux-non-appliques">
              <p>
                <strong>Taux non appliqués</strong>
              </p>
              <ul>
                {r.cost.notApplied.map((n) => (
                  <li key={n.personId}>{n.text}</li>
                ))}
              </ul>
            </div>
          )}
          {r.cost.items.length > 0 && (
            <div className="table-wrap">
              <table aria-label="Coût prévu des ressources" className="table" data-resources="cout-elements">
                <thead>
                  <tr>
                    <SortTh by={costSort} id="ref">Élément</SortTh>
                    <SortTh by={costSort} id="load" className="finance-num">
                      Charge ({r.unit})
                    </SortTh>
                    <SortTh by={costSort} id="cost" className="finance-num">
                      Coût prévu ({r.currency})
                    </SortTh>
                  </tr>
                </thead>
                <tbody>
                  {costs.shown.map((it) => (
                    <tr key={it.itemId} data-item={it.ref}>
                      <th scope="row">
                        <span className="ref">{it.ref}</span> {it.title}
                        {it.done && <span className="muted small"> (terminé : hors du coût restant)</span>}
                      </th>
                      <td className="finance-num">{formatAmount(it.load)}</td>
                      <td className="finance-num">{costText(it, r.currency, r.unit)}</td>
                    </tr>
                  ))}
                  <MoreRow slice={costs} what="éléments" span={3} />
                </tbody>
              </table>
            </div>
          )}
          <ul className="finance-explain">
            {r.cost.explanations.map((e, k) => (
              <li key={k}>{e}</li>
            ))}
          </ul>
        </section>
      )}
      <p className="small muted" role="note" data-resources="propre-au-poste">
        {RESOURCES_STATION_NOTE}
      </p>
      {assigning && <AssignDialog projectId={projectId} item={assigning} people={r.people} onClose={() => setAssigning(null)} onSaved={q.reload} />}
      {card && <ResourceCardDialog personId={card} projectId={projectId} projectName={ctx.project.name} unit={r.unit} currency={r.currency} onClose={() => setCard(null)} />}
    </div>
  );
}
