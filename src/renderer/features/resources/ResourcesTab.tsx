/**
 * Onglet « Ressources » d'un projet (BAO-5, UC-18) : affectations des éléments à plusieurs personnes (parts en %), personnes du
 * projet avec leur charge prévue, et — pour qui a le droit des taux — taux et coût prévus. La fiche ressource s'ouvre depuis le nom
 * d'une personne. Lecture par `readProjectResources` (droit lu sans trace, aucun refus inscrit) ; le serveur rend la charge par
 * personne à tout lecteur, et ni taux ni coût sans le droit : l'écran ne calcule rien et le dit.
 */
import { useId, useState } from 'react';
import type { ProjectResources, ResourceItem } from '../../../core/contracts/api/resources';
import { projectWritable } from '../../../core/domain/project-writable';
import { formatAmount } from '../../../core/finance/format';
import { ASSIGNMENT_PARTS_MAX } from '../../../core/resources';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { usePeopleChanged } from '../../components/people-context';
import { permissionFor } from '../../components/permissions';
import { NoRightNote } from '../../components/pilot-rights';
import { useToast } from '../../components/toast';
import { Button, ErrorBanner, Modal, Spinner } from '../../components/ui';
import type { ProjectContext } from '../types';
import { ResourceCardDialog } from './ResourceCardDialog';
import {
  checkDraft,
  costText,
  NO_ASSIGN_RIGHT,
  NO_RATE_ACCESS,
  NOT_WRITABLE,
  partsText,
  personRows,
  rateCellText,
  readNote,
  REST_RULE,
  RESOURCES_INTRO,
  RESOURCES_STATION_NOTE,
  restText,
  type DraftPart,
} from './resources-messages';
import { readProjectResources } from './resources-read';
import './resources.css';

/** Fenêtre d'affectation d'un élément : une ligne par personne, sa part en %. Valeurs absolues : la liste remplace les parts de l'élément. */
function AssignDialog({ projectId, item, people, onClose, onSaved }: { projectId: string; item: ResourceItem; people: ProjectResources['people']; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const id = useId();
  const known = item.parts.filter((p) => p.personId !== null);
  const [draft, setDraft] = useState<DraftPart[]>(known.length ? known.map((p) => ({ personId: p.personId!, percent: String(p.percent).replace('.', ',') })) : [{ personId: '', percent: '' }]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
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
      footer={
        <>
          <Button variant="primary" onClick={() => void save()} disabled={busy || !check.ok} data-resources="enregistrer-affectations">
            Enregistrer
          </Button>
          <Button onClick={onClose} disabled={busy}>
            Annuler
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
        <NoRightNote>La liste des personnes est vide ou vous ne la lisez pas : inscrivez d’abord les personnes dans la liste des personnes (rubrique « Charge »).</NoRightNote>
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

export function ResourcesTab({ ctx }: { ctx: ProjectContext }) {
  const projectId = ctx.project.id;
  const q = useQuery(
    () => readProjectResources(projectId),
    [projectId],
    (n) => n.some((x) => x.projectId === projectId || x.entityKind.startsWith('resource_') || x.entityKind.startsWith('access_') || x.entityKind === 'workspace'),
  );
  usePeopleChanged(q.reload);
  // Droit d'affecter, lu sans trace ; tant qu'il n'est pas lu, aucun bouton d'écriture.
  const right = useQuery(() => permissionFor('resources.assign', projectId), [projectId], (n) => n.some((x) => x.entityKind.startsWith('access_') || x.entityKind === 'workspace'));
  const [assigning, setAssigning] = useState<ResourceItem | null>(null);
  const [card, setCard] = useState<string | null>(null);
  const read = q.data;
  if (q.error) return <ErrorBanner error={q.error} title="Impossible de lire les ressources du projet." />;
  if (read === undefined) return <Spinner />;
  if (read.state !== 'read') return <NoRightNote>{readNote(read.state)}</NoRightNote>;
  const r = read.data;
  if (!r.configured) {
    return (
      <p className="muted" data-resources="non-configure">
        La méthode de ce projet ne configure pas la charge : il n’y a ni charge à affecter ni coût à prévoir.
      </p>
    );
  }
  const writable = projectWritable(ctx.project);
  const canAssign = writable && right.data === 'yes';
  const rows = personRows(r);
  return (
    <div className="finance" data-resources="onglet">
      <p className="small" role="note">
        {RESOURCES_INTRO}
      </p>
      <section className="finance-block" aria-labelledby="resources-assign-title" data-resources="affectations">
        <h2 id="resources-assign-title">Affectations des éléments</h2>
        {!writable ? <NoRightNote>{NOT_WRITABLE}</NoRightNote> : right.data !== undefined && right.data !== 'yes' && <NoRightNote>{NO_ASSIGN_RIGHT}</NoRightNote>}
        {r.items.length === 0 ? (
          <p className="muted small">Aucun élément d’un type qui porte une charge.</p>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Élément</th>
                  <th scope="col" className="finance-num">
                    Charge ({r.unit})
                  </th>
                  <th scope="col">Personnes affectées</th>
                  <th scope="col">Reste</th>
                  {canAssign && <th scope="col">Action</th>}
                </tr>
              </thead>
              <tbody>
                {r.items.map((it) => (
                  <tr key={it.itemId} data-item={it.ref}>
                    <th scope="row">
                      <button type="button" className="link-button" onClick={() => ctx.openItem(it.itemId)}>
                        <span className="ref">{it.ref}</span> {it.title}
                      </button>
                      {it.done && <span className="muted small"> (terminé)</span>}
                    </th>
                    <td className="finance-num">{it.load === null ? <span className="muted">—</span> : formatAmount(it.load)}</td>
                    <td data-resources="parts-element">{partsText(it.parts)}</td>
                    <td data-resources="reste-element">{restText(it.rest, it.person)}</td>
                    {canAssign && (
                      <td>
                        <Button size="sm" onClick={() => setAssigning(it)} aria-label={`Affecter ${it.ref} ${it.title}`}>
                          Affecter
                        </Button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="small muted">{REST_RULE}</p>
      </section>

      <section className="finance-block" aria-labelledby="resources-people-title" data-resources="personnes">
        <h2 id="resources-people-title">Personnes du projet</h2>
        {!r.rateAccess && <NoRightNote>{NO_RATE_ACCESS}</NoRightNote>}
        {rows.length === 0 && r.people.length === 0 ? (
          <p className="muted small">Aucune personne ne porte de charge dans ce projet.</p>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Personne</th>
                  <th scope="col" className="finance-num">
                    Charge prévue ({r.unit})
                  </th>
                  {r.rateAccess && <th scope="col">Taux</th>}
                  {r.rateAccess && (
                    <th scope="col" className="finance-num">
                      Coût prévu ({r.currency})
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {rows.map((p) => (
                  <tr key={p.key} data-person={p.label}>
                    <th scope="row">
                      {p.personId ? (
                        <button type="button" className="link-button" onClick={() => setCard(p.personId)} aria-label={`Ouvrir la fiche ressource de ${p.label}`}>
                          {p.label}
                        </button>
                      ) : (
                        <>
                          {p.label} {p.outside && <span className="muted small">(hors de la liste des personnes)</span>}
                        </>
                      )}
                    </th>
                    <td className="finance-num">{p.load === null ? <span className="muted">—</span> : formatAmount(p.load)}</td>
                    {r.rateAccess && <td data-resources="taux">{rateCellText(p.rate)}</td>}
                    {r.rateAccess && (
                      <td className="finance-num" data-resources="cout">
                        {p.cost ? costText(p.cost, r.currency, r.unit) : <span className="muted">—</span>}
                      </td>
                    )}
                  </tr>
                ))}
                {r.people.filter((x) => !rows.some((row) => row.personId === x.personId)).map((x) => (
                  <tr key={x.personId} data-person={x.name}>
                    <th scope="row">
                      <button type="button" className="link-button" onClick={() => setCard(x.personId)} aria-label={`Ouvrir la fiche ressource de ${x.name}`}>
                        {x.name}
                      </button>
                    </th>
                    <td className="finance-num">
                      <span className="muted">—</span>
                    </td>
                    {r.rateAccess && <td data-resources="taux">—</td>}
                    {r.rateAccess && (
                      <td className="finance-num">
                        <span className="muted">—</span>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="small muted">Le nom d’une personne ouvre sa fiche ressource. Les personnes viennent de la liste des personnes (rubrique « Charge »).</p>
      </section>

      {r.cost && (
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
              <table className="table" data-resources="cout-elements">
                <thead>
                  <tr>
                    <th scope="col">Élément</th>
                    <th scope="col" className="finance-num">
                      Charge ({r.unit})
                    </th>
                    <th scope="col" className="finance-num">
                      Coût prévu ({r.currency})
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {r.cost.items.map((it) => (
                    <tr key={it.itemId} data-item={it.ref}>
                      <th scope="row">
                        <span className="ref">{it.ref}</span> {it.title}
                        {it.done && <span className="muted small"> (terminé : hors du coût restant)</span>}
                      </th>
                      <td className="finance-num">{formatAmount(it.load)}</td>
                      <td className="finance-num">{costText(it, r.currency, r.unit)}</td>
                    </tr>
                  ))}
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
