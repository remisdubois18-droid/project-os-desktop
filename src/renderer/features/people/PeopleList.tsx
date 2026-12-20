/**
 * « Liste des personnes » (RES-PERS ; UC-18, UC-16, UC-36) : les personnes proposées dans les champs « personne » (personnes
 * inscrites), leurs autres écritures, les fusions proposées et confirmées.
 * Rubrique « Personnes » du menu (D-328), et fenêtre ouverte depuis la charge du projet et la charge partagée (`PeopleListDialog`).
 * D-328 : la capacité de chaque personne (une seule, commune à tous les projets et au portefeuille) se lit et se modifie ici aussi.
 * Audit du 18/12/2026 (TRV-06, chantier U5) : chaque nom ouvre les éléments ouverts de la personne, tous projets (emplacement `usePersonWorkDialog`).
 * Minimisation : un nom et les autres écritures ; rien d'autre. Chaque écriture relit la liste et prévient les
 * champs « personne » et la charge (`notifyPeopleChanged`), le module n'écrivant aucun événement.
 */
import { MoreHelp } from '../../components/MoreHelp';
import { OtherActions } from '../../components/OtherActions';
import { useMemo, useState, type FormEvent } from 'react';
import type { PeopleState, PersonRecord } from '../../../core/contracts/api/people';
import type { PersonCapacity } from '../../../core/contracts/api/resources';
import { capacityChanged } from '../../components/person-capacity';
import { capacityText, PersonCapacityEditor } from '../../components/PersonCapacityEditor';
import { directoryOf, mergeProposals, PERSON_NAME_MAX, type MergeProposal } from '../../../core/people';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { askConfirm } from '../../components/confirm-dialog';
import { notifyPeopleChanged, usePeopleChanged, usePersonWorkDialog } from '../../components/people-context';
import { MergeDialog, useCanMerge, usePeopleRight } from './merge-dialog';
import { NoRightNote } from '../../components/pilot-rights';
import { useToast } from '../../components/toast';
import { Button, ErrorBanner, formatDateTime, Modal, Spinner } from '../../components/ui';
import {
  againToast,
  DISTINCT_AGAIN,
  DISTINCT_RULE,
  DISTINCT_SECTION_TITLE,
  ME_BADGE,
  ME_NOTE,
  PEOPLE_INTRO,
  PEOPLE_LIST_NO_RIGHT,
  PEOPLE_MERGE_RULE,
  PEOPLE_NO_RIGHT,
  PEOPLE_SECTION_LABEL,
  PEOPLE_STATION_NOTE,
  proposalText,
  RENAME_NOTE,
  unmergedToast,
} from './people-messages';
import './people.css';

function PersonRow({
  p,
  canEdit,
  canRemove,
  busy,
  run,
  capacities,
  onShowWork,
}: {
  p: PersonRecord;
  /** TRV-06 : ouvre les éléments ouverts de la personne, tous projets ; `null` : aucune fenêtre inscrite, le nom reste du texte. */
  onShowWork: (() => void) | null;
  /** D-328 : capacités de la personne ; `null` : illisibles. */
  capacities: readonly PersonCapacity[] | null;
  canEdit: boolean;
  /** RES-PERS2 : droit de retirer lu à part (`people.remove`) — qui tient la liste l'a d'ordinaire (D-256), mais un rôle fait main peut ne pas l'accorder. */
  canRemove: boolean;
  busy: boolean;
  run: (work: () => Promise<PeopleState>, done?: string) => Promise<boolean>;
}) {
  const [renaming, setRenaming] = useState<string | null>(null);
  const submitRename = async (e: FormEvent) => {
    e.preventDefault();
    if (renaming === null) return;
    if (await run(() => call('people.rename', { id: p.id, name: renaming }))) setRenaming(null);
  };
  const remove = async () => {
    const ok = await askConfirm({
      title: 'Retirer cette personne de la liste ?',
      message: `« ${p.name} » ne sera plus proposée dans les champs « personne »${p.aliases.length ? ', et ses autres écritures ne seront plus comptées avec elle' : ''}. Une personne encore responsable d’éléments ne peut pas être retirée.`,
      confirmLabel: 'Retirer de la liste',
      cancelLabel: 'Garder',
    });
    if (ok) await run(() => call('people.remove', { id: p.id }));
  };
  const unmerge = async (alias: string) => {
    const ok = await askConfirm({
      title: 'Défaire cette fusion ?',
      message: `« ${alias} » ne sera plus comptée avec « ${p.name} » : elle redeviendra un nom à part, hors liste, et une ressource à part dans la charge. Aucun élément n’est modifié.`,
      confirmLabel: 'Défaire la fusion',
      cancelLabel: 'Garder la fusion',
      danger: false,
    });
    if (ok) await run(() => call('people.unmerge', { id: p.id, alias }), unmergedToast(p.name, alias));
  };
  return (
    <tr data-person={p.name} data-person-me={p.me ? 'oui' : undefined}>
      <th scope="row">
        {renaming === null ? (
          <>
            {onShowWork ? (
              <button type="button" className="link-button" onClick={onShowWork} title="Voir ses éléments ouverts, tous projets" data-people="voir-elements">
                {p.name}
                <span className="sr-only"> : voir ses éléments ouverts</span>
              </button>
            ) : (
              p.name
            )}
            {p.me && (
              <>
                {' '}
                <span className="badge badge-info" data-people="moi">
                  {ME_BADGE}
                </span>
              </>
            )}
          </>
        ) : (
          <form onSubmit={submitRename} className="people-form">
            <input aria-label={`Nouveau nom de ${p.name}`} value={renaming} maxLength={PERSON_NAME_MAX} onChange={(e) => setRenaming(e.target.value)} disabled={busy} />
            <Button size="sm" type="submit" variant="primary" disabled={busy || !renaming.trim()}>
              Enregistrer le nom
            </Button>
            <Button size="sm" onClick={() => setRenaming(null)} disabled={busy}>
              Annuler
            </Button>
            <span className="small muted" data-people="note-renommer">
              {RENAME_NOTE}
            </span>
          </form>
        )}
      </th>
      <td data-people="ecritures">
        {p.aliases.length === 0 ? (
          <span className="muted">—</span>
        ) : (
          <ul className="people-aliases">
            {p.aliases.map((a) => (
              <li key={a.name} data-alias={a.name}>
                <span>{a.name}</span>
                <span className="small muted">
                  confirmée par {a.confirmedBy}, le {formatDateTime(a.confirmedAt)}
                </span>
                {canEdit && (
                  <Button size="sm" disabled={busy} onClick={() => void unmerge(a.name)} aria-label={`Défaire la fusion de « ${a.name} » avec « ${p.name} »`}>
                    Défaire la fusion
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </td>
      <td data-people="capacite">
        {capacities === null ? (
          <span className="muted">—</span>
        ) : (
          <details>
            <summary>{capacities.length === 0 ? 'Aucune' : capacities.map(capacityText).join(' ; ')}</summary>
            <PersonCapacityEditor person={p} capacities={capacities} disabled={!canEdit} />
          </details>
        )}
      </td>
      {canEdit && (
        <td>
          <div className="people-actions">
            <Button size="sm" disabled={busy || renaming !== null} onClick={() => setRenaming(p.name)} aria-label={`Renommer ${p.name}`}>
              Renommer
            </Button>
            {!p.me && (
              <Button size="sm" disabled={busy} onClick={() => void run(() => call('people.setMe', { id: p.id }), `« ${p.name} » est marquée « moi »`)}>
                C’est moi<span className="sr-only"> : {p.name}</span>
              </Button>
            )}
            {canRemove && (
              <Button size="sm" disabled={busy} onClick={() => void remove()} aria-label={`Retirer ${p.name} de la liste`}>
                Retirer
              </Button>
            )}
          </div>
        </td>
      )}
    </tr>
  );
}

/** La fenêtre « Liste des personnes ». */
export function PeopleListDialog({ onClose }: { onClose: () => void }) {
  return (
    <Modal title={PEOPLE_SECTION_LABEL} onClose={onClose} wide>
      <PeopleList onLeave={onClose} />
    </Modal>
  );
}

/** D-328 : rubrique « Liste des personnes » du menu. */
export function PeoplePage() {
  return (
    <div className="page people-section">
      <header className="page-header">
        <h1>{PEOPLE_SECTION_LABEL}</h1>
      </header>
      <PeopleList />
    </div>
  );
}

/** `onLeave` : la liste est dans une fenêtre, à fermer quand un élément d'une personne est ouvert dans son projet (TRV-06). */
export function PeopleList({ onLeave }: { onLeave?: () => void } = {}) {
  const toast = useToast();
  // I1 (relance 1) : lue seulement avec le droit (`null` : pas le droit — l'écran le dit, aucun refus inscrit au Journal).
  const list = useQuery(() => call('people.list', undefined), [], (n) => n.some((x) => x.entityKind === 'workspace'));
  usePeopleChanged(list.reload);
  // D-328 : la capacité unique de chaque personne.
  const caps = useQuery(() => call('resources.capacities', undefined), [], capacityChanged);
  usePeopleChanged(caps.reload);
  const canMerge = useCanMerge();
  const canEdit = canMerge === true;
  // RES-PERS2 : droits lus à part, capacité par capacité — retirer, lever un refus mémorisé.
  const canRemove = usePeopleRight('people.remove') === true;
  const canUnmark = usePeopleRight('people.unmarkDistinct') === true;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [name, setName] = useState('');
  const [keep, setKeep] = useState('');
  const [absorb, setAbsorb] = useState('');
  const [merging, setMerging] = useState<readonly [string, string] | null>(null);
  const [showing, setShowing] = useState<string | null>(null);
  const PersonWork = usePersonWorkDialog();

  const people = list.data?.people ?? [];
  const known = useMemo(() => people.map((p) => p.name), [people]);
  const proposals: MergeProposal[] = useMemo(
    // RES-PERS2 : `directoryOf`, seule fabrique de la liste lue par un calcul — les paires refusées ne sont plus proposées.
    () => mergeProposals(known, list.data ? directoryOf(list.data) : null),
    [known, list.data],
  );
  const distinct = list.data?.distinct ?? [];

  const run = async (work: () => Promise<PeopleState>, done?: string): Promise<boolean> => {
    setBusy(true);
    setError(null);
    try {
      await work();
      notifyPeopleChanged();
      if (done) toast.success(done);
      return true;
    } catch (e) {
      setError(toApiError(e));
      return false;
    } finally {
      setBusy(false);
    }
  };
  const add = async (e: FormEvent) => {
    e.preventDefault();
    if (await run(() => call('people.add', { name }), `« ${name.trim()} » est dans la liste des personnes`)) setName('');
  };
  const askMerge = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setMerging([keep.trim(), absorb.trim()]);
  };

  return (
    <div className="people-page" data-people="page">
      {/* Audit de simplicité (S3) : une phrase, le détail replié. */}
      <MoreHelp lead={`Les personnes que l’on choisit dans les champs « personne » des projets.${PersonWork ? ' Un nom montre ses éléments ouverts, dans tous les projets.' : ''}`}>
        <p>{PEOPLE_INTRO}</p>
        <p data-people="moi-note">{ME_NOTE}</p>
        <p className="people-note" role="note" data-people="poste">
          {PEOPLE_STATION_NOTE}
        </p>
      </MoreHelp>
      <ErrorBanner error={list.error ?? error} />
      {list.data === null ? <NoRightNote>{PEOPLE_LIST_NO_RIGHT}</NoRightNote> : canMerge === false && <NoRightNote>{PEOPLE_NO_RIGHT}</NoRightNote>}
      {!list.data ? (
        list.data !== null && !list.error && <Spinner />
      ) : (
        <>
          <section aria-labelledby="people-list-title" data-people="liste">
            <h3 id="people-list-title">Personnes ({people.length})</h3>
            {/* Audit de simplicité (S4, D-450) : inscrire une personne, le geste de la page, avant la liste. */}
            {canEdit && (
              <form className="people-form" onSubmit={add} data-people="ajout">
                <div>
                  <label htmlFor="people-new-name">Personne à inscrire</label>
                  <input id="people-new-name" value={name} maxLength={PERSON_NAME_MAX} onChange={(e) => setName(e.target.value)} disabled={busy} />
                </div>
                <Button type="submit" disabled={busy || !name.trim()}>
                  Inscrire dans la liste
                </Button>
              </form>
            )}
            {people.length === 0 ? (
              <p className="muted">Aucune personne inscrite. Une personne choisie dans un champ « personne » y est inscrite.</p>
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th scope="col">Personne</th>
                      <th scope="col">Autres façons d’écrire le nom</th>
                      <th scope="col">Capacité (tous les projets)</th>
                      {canEdit && <th scope="col">Modifier</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {people.map((p) => (
                      <PersonRow
                        key={p.id}
                        p={p}
                        canEdit={canEdit}
                        canRemove={canRemove}
                        busy={busy}
                        run={run}
                        capacities={caps.data ? caps.data.filter((c) => c.personId === p.id) : null}
                        onShowWork={PersonWork ? () => setShowing(p.name) : null}
                      />
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
          <section aria-label="Fusionner deux écritures d’une même personne" data-people="fusions">
            {/* S4 (D-450) : le titre et la règle seulement quand une fusion est proposée ; sinon, le geste replié seul. */}
            {proposals.length > 0 && (
              <>
                <h3 id="people-merge-title">Fusionner deux écritures d’une même personne</h3>
                <MoreHelp>
                  <p>{PEOPLE_MERGE_RULE}</p>
                </MoreHelp>
              </>
            )}
            {proposals.length > 0 && (
              <ul className="people-aliases" data-people="propositions-liste">
                {proposals.map((p) => (
                  <li key={p.names.join('\u0000')} data-people-proposal={p.names.join(' | ')}>
                    <span>{proposalText(p)}</span>
                    {canEdit && (
                      <Button size="sm" disabled={busy} onClick={() => setMerging(p.names)} aria-label={`Fusionner « ${p.names[0]} » et « ${p.names[1]} »…`}>
                        Fusionner…
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {canEdit && (
              <OtherActions label="Fusionner deux autres écritures…" openWhen={keep !== '' || absorb !== ''}>
              <form className="people-form" onSubmit={askMerge} data-people="fusion-libre">
                <div>
                  <label htmlFor="people-merge-a">Première écriture</label>
                  <input id="people-merge-a" value={keep} maxLength={PERSON_NAME_MAX} onChange={(e) => setKeep(e.target.value)} disabled={busy} />
                </div>
                <div>
                  <label htmlFor="people-merge-b">Seconde écriture</label>
                  <input id="people-merge-b" value={absorb} maxLength={PERSON_NAME_MAX} onChange={(e) => setAbsorb(e.target.value)} disabled={busy} />
                </div>
                <Button type="submit" disabled={busy || !keep.trim() || !absorb.trim() || keep.trim() === absorb.trim()}>
                  Fusionner…
                </Button>
              </form>
              </OtherActions>
            )}
          </section>
          {distinct.length > 0 && (
            <section aria-labelledby="people-distinct-title" data-people="distinctes">
              <h3 id="people-distinct-title">
                {DISTINCT_SECTION_TITLE} ({distinct.length})
              </h3>
              <p className="small">{DISTINCT_RULE}</p>
              <ul className="people-aliases">
                {distinct.map((d) => (
                  <li key={d.names.join('\u0000')} data-people-distinct={d.names.join(' | ')}>
                    <span>
                      « {d.names[0]} » et « {d.names[1]} »
                    </span>
                    <span className="small muted">
                      noté par {d.decidedBy}, le {formatDateTime(d.decidedAt)}
                    </span>
                    {canUnmark && (
                      <Button
                        size="sm"
                        disabled={busy}
                        onClick={() => void run(() => call('people.unmarkDistinct', { names: [d.names[0], d.names[1]] }), againToast(d.names))}
                        aria-label={`${DISTINCT_AGAIN} la fusion de « ${d.names[0]} » et « ${d.names[1]} »`}
                      >
                        {DISTINCT_AGAIN}
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
      {showing !== null && PersonWork && <PersonWork name={showing} directory={list.data ? directoryOf(list.data) : null} onClose={() => setShowing(null)} {...(onLeave ? { onLeave } : {})} />}
      {merging && (
        <MergeDialog
          names={merging}
          refusable={proposals.some((p) => (p.names[0] === merging[0] && p.names[1] === merging[1]) || (p.names[0] === merging[1] && p.names[1] === merging[0]))}
          listed={people.map((p) => p.name)}
          known={known}
          onClose={() => setMerging(null)}
          onDone={() => {
            setMerging(null);
            setKeep('');
            setAbsorb('');
          }}
        />
      )}
    </div>
  );
}
