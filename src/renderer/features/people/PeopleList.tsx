/**
 * « Liste des personnes » (RES-PERS ; UC-18, UC-16, UC-36) : les personnes proposées dans les champs « personne » — comptes
 * actifs de l'équipe (lus, jamais écrits ici) et personnes inscrites —, leurs autres écritures, les fusions proposées et confirmées.
 * Contenu d'une fenêtre ouverte depuis la charge du projet et la charge partagée (`PeopleListDialog`) : pas une rubrique du menu, les
 * modèles de menu n'étant pas attribués au chantier (demande écrite dans la fiche).
 * Minimisation : un nom, un compte lié facultatif, les autres écritures ; rien d'autre. Chaque écriture relit la liste et prévient les
 * champs « personne » et la charge (`notifyPeopleChanged`), le module n'écrivant aucun événement.
 */
import { useId, useMemo, useState, type FormEvent } from 'react';
import type { PeopleState, PersonAccountLinkRecord, PersonRecord } from '../../../core/contracts/api/people';
import { sameName } from '../../../core/domain/workcal-resolve';
import { directoryOf, mergeProposals, PERSON_NAME_MAX, type MergeProposal } from '../../../core/people';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { askConfirm } from '../../components/confirm-dialog';
import { notifyPeopleChanged, usePeopleChanged } from '../../components/people-context';
import { MergeDialog, mergeSelfOf, teamAccountsOf, useCanMerge, usePeopleRight } from './merge-dialog';
import { callIfAllowed } from '../../components/permissions';
import { NoRightNote } from '../../components/pilot-rights';
import { useToast } from '../../components/toast';
import { Button, ErrorBanner, formatDateTime, Modal, Spinner } from '../../components/ui';
import {
  accountLinkText,
  againToast,
  DISTINCT_AGAIN,
  DISTINCT_RULE,
  DISTINCT_SECTION_TITLE,
  linkConfirmText,
  PEOPLE_INTRO,
  PEOPLE_LIST_NO_RIGHT,
  PEOPLE_MERGE_RULE,
  PEOPLE_NO_RIGHT,
  PEOPLE_SECTION_LABEL,
  PEOPLE_STATION_NOTE,
  proposalText,
  RENAME_NOTE,
  SELF_LINK_NOTE,
  unmergedToast,
} from './people-messages';
import './people.css';

type Accounts = readonly { id: string; name: string }[];

/**
 * « Aucun compte » pour une personne qui a d'autres écritures : retirer le lien seul, ou reprendre une de ces écritures comme nom — ce
 * qui défait ce qu'un lien confirmé avait fait (nom pris au compte, ancien nom devenu une autre écriture). « Garder le lien » a le focus.
 */
function UnlinkDialog({ p, busy, onUnlink, onClose }: { p: PersonRecord; busy: boolean; onUnlink: (restoreName: string | null) => void; onClose: () => void }) {
  const group = useId();
  const [restore, setRestore] = useState<string | null>(null);
  return (
    <Modal
      title={`Délier « ${p.name} » de son compte ?`}
      onClose={onClose}
      footer={
        <>
          <Button variant="primary" onClick={() => onUnlink(restore)} disabled={busy} data-people="confirmer-deliaison">
            Délier
          </Button>
          <Button onClick={onClose} disabled={busy} data-autofocus>
            Garder le lien
          </Button>
        </>
      }
    >
      <fieldset className="people-keep">
        <legend>Nom de la personne une fois déliée</legend>
        <label className="checkbox">
          <input type="radio" name={group} checked={restore === null} disabled={busy} onChange={() => setRestore(null)} /> Garder « {p.name} » : seul le lien est retiré, ses autres écritures restent comptées avec elle.
        </label>
        {p.aliases.map((a) => (
          <label key={a.name} className="checkbox">
            <input type="radio" name={group} checked={restore === a.name} disabled={busy} onChange={() => setRestore(a.name)} /> Reprendre « {a.name} » : cette écriture redevient son nom, et « {p.name} » n’est plus
            comptée avec elle (défait un lien confirmé à un compte d’un autre nom).
          </label>
        ))}
      </fieldset>
      <p className="small muted">Les éléments des projets, les capacités et les jours de travail ne sont pas modifiés.</p>
    </Modal>
  );
}

function PersonRow({
  p,
  accounts,
  links,
  currentAccount,
  team,
  canEdit,
  canRemove,
  busy,
  run,
}: {
  p: PersonRecord;
  accounts: Accounts;
  /** EQUIPE-DROITS 5 : historique du lien de cette personne, plus récent d'abord ; absent : ce compte ne le reçoit pas, rien n'est montré. */
  links?: readonly PersonAccountLinkRecord[] | undefined;
  /** EQUIPE-DROITS 5a : compte courant (`access.status`) — jamais proposé pour une autre personne (on ne se relie pas soi-même) ; `null` : aucun. */
  currentAccount: string | null;
  team: boolean;
  canEdit: boolean;
  /** RES-PERS2 : droit de retirer lu à part (`people.remove`) — qui tient la liste l'a d'ordinaire (D-256), mais un rôle fait main peut ne pas l'accorder. */
  canRemove: boolean;
  busy: boolean;
  run: (work: () => Promise<PeopleState>, done?: string) => Promise<boolean>;
}) {
  const [renaming, setRenaming] = useState<string | null>(null);
  const [unlinking, setUnlinking] = useState(false);
  const account = p.accountId ? accounts.find((a) => a.id === p.accountId) : undefined;
  // Le compte déjà lié garde son option (ci-dessous) ; le compte courant n'est pas proposé (le serveur refuse le lien à soi).
  const free = accounts.filter((a) => a.id !== p.accountId && a.id !== currentAccount);
  // EQUIPE-DROITS 5 : noms tirés des comptes déjà lus (`null` : compte qui n'est plus actif) ; lien en cours : dernière ligne « posé » de ce compte.
  const linkText = (l: PersonAccountLinkRecord, form?: 'current') => {
    const nameOf = (id: string) => accounts.find((a) => a.id === id)?.name ?? null;
    return accountLinkText({ linked: l.linked, account: nameOf(l.accountId), by: nameOf(l.byAccountId), when: formatDateTime(l.at) }, form);
  };
  const posed = links?.find((l) => l.linked && l.accountId === p.accountId);
  /**
   * Choix dans la liste des comptes (B2) : le choix seul n'écrit rien quand il fusionnerait. Compte du même nom (ou d'une écriture déjà
   * fusionnée) : simple lien. Compte d'un autre nom : fenêtre de confirmation, puis appel avec la marque de confirmation. « Aucun
   * compte » : lien retiré, avec le choix de reprendre un ancien nom si la personne a d'autres écritures.
   */
  const changeAccount = async (value: string) => {
    if (value === '') {
      if (p.aliases.length === 0) await run(() => call('people.setAccount', { id: p.id, accountId: null }));
      else setUnlinking(true);
      return;
    }
    const account = accounts.find((a) => a.id === value);
    if (!account) return;
    if (sameName(account.name, p.name) || p.aliases.some((a) => sameName(a.name, account.name))) {
      await run(() => call('people.setAccount', { id: p.id, accountId: account.id }));
      return;
    }
    if (!(await askConfirm({ title: 'Lier à ce compte et fusionner les deux écritures ?', message: linkConfirmText(p.name, account.name.trim()), confirmLabel: 'Lier et fusionner', cancelLabel: 'Ne rien lier', danger: false }))) return;
    await run(() => call('people.setAccount', { id: p.id, accountId: account.id, confirmed: true }));
  };
  const unlink = async (restoreName: string | null) => {
    if (await run(() => call('people.setAccount', restoreName === null ? { id: p.id, accountId: null } : { id: p.id, accountId: null, restoreName }))) setUnlinking(false);
  };
  const submitRename = async (e: FormEvent) => {
    e.preventDefault();
    if (renaming === null) return;
    if (await run(() => call('people.rename', { id: p.id, name: renaming }))) setRenaming(null);
  };
  const remove = async () => {
    const ok = await askConfirm({
      title: 'Retirer cette personne de la liste ?',
      message: `« ${p.name} » ne sera plus proposée dans les champs « personne »${p.aliases.length ? ', et ses autres écritures ne seront plus comptées avec elle' : ''}. Les éléments des projets, les capacités et les jours de travail ne sont pas modifiés.`,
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
    <tr data-person={p.name}>
      <th scope="row">
        {renaming === null ? (
          p.name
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
      <td data-people="compte">
        {p.accountId === null ? (
          <span className="muted">sans compte</span>
        ) : account ? (
          <>
            compte de l’équipe{!sameName(account.name, p.name) && <span className="small muted"> — le compte s’appelle désormais « {account.name} » : renommez la personne pour suivre le compte</span>}
            {links && team && (
              <span className="small muted" data-people="lien-par" style={{ display: 'block' }}>
                {posed ? linkText(posed, 'current') : accountLinkText(null)}
              </span>
            )}
          </>
        ) : (
          <span className="muted">compte lié qui n’est plus actif</span>
        )}
        {links && links.length > 0 && (
          <details data-people="lien-historique">
            <summary>Historique du lien ({links.length})</summary>
            <ul className="people-aliases small muted">
              {links.map((l, i) => (
                <li key={`${l.at}|${i}`}>{linkText(l)}</li>
              ))}
            </ul>
          </details>
        )}
        {team && canEdit && (
          <label className="small" style={{ display: 'block' }}>
            <span className="sr-only">Compte lié à {p.name}</span>
            <select
              aria-label={`Compte lié à ${p.name}`}
              value={p.accountId ?? ''}
              disabled={busy}
              onChange={(e) => void changeAccount(e.target.value)}
            >
              <option value="">Aucun compte</option>
              {p.accountId !== null && <option value={p.accountId}>{account?.name ?? 'Compte lié'}</option>}
              {free.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </label>
        )}
        {unlinking && <UnlinkDialog p={p} busy={busy} onUnlink={(restoreName) => void unlink(restoreName)} onClose={() => setUnlinking(false)} />}
      </td>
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
      {canEdit && (
        <td>
          <div className="people-actions">
            <Button size="sm" disabled={busy || renaming !== null} onClick={() => setRenaming(p.name)} aria-label={`Renommer ${p.name}`}>
              Renommer
            </Button>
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
      <PeopleList />
    </Modal>
  );
}

export function PeopleList() {
  const toast = useToast();
  // I1 (relance 1) : lue seulement avec le droit (`null` : pas le droit — l'écran le dit, aucun refus inscrit au Journal).
  const list = useQuery(() => callIfAllowed('people.list', undefined), [], (n) => n.some((x) => x.entityKind.startsWith('access_') || x.entityKind === 'workspace'));
  usePeopleChanged(list.reload);
  const access = useQuery(() => call('access.status'), [], (n) => n.some((x) => x.entityKind.startsWith('access_') || x.entityKind === 'workspace'));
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

  const team = access.data?.team === true;
  const currentAccount = team ? (access.data?.currentAccount?.id ?? null) : null;
  const accounts: Accounts = useMemo(() => teamAccountsOf(access.data), [access.data]);
  const people = list.data?.people ?? [];
  // Comptes actifs qui ne sont pas (encore) une personne de la liste : proposés d'office dans les champs, affichés ici en lecture.
  const bare = accounts.filter((a) => !people.some((p) => p.accountId === a.id || sameName(p.name, a.name))).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  const known = useMemo(() => [...people.map((p) => p.name), ...accounts.map((a) => a.name)], [people, accounts]);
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
      <p>{PEOPLE_INTRO}</p>
      <p className="people-note small" role="note" data-people="poste">
        {PEOPLE_STATION_NOTE}
      </p>
      <ErrorBanner error={list.error ?? error} />
      {list.data === null ? <NoRightNote>{PEOPLE_LIST_NO_RIGHT}</NoRightNote> : canMerge === false && <NoRightNote>{PEOPLE_NO_RIGHT}</NoRightNote>}
      {!list.data ? (
        list.data !== null && !list.error && <Spinner />
      ) : (
        <>
          <section aria-labelledby="people-list-title" data-people="liste">
            <h3 id="people-list-title">Personnes ({people.length + bare.length})</h3>
            {team && canEdit && currentAccount !== null && people.length > 0 && (
              <p className="small muted" data-people="pas-soi">
                {SELF_LINK_NOTE}
              </p>
            )}
            {people.length + bare.length === 0 ? (
              <p className="muted">Aucune personne inscrite. Les champs « personne » gardent la saisie libre.</p>
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th scope="col">Personne</th>
                      <th scope="col">Compte</th>
                      <th scope="col">Autres écritures (fusions confirmées)</th>
                      {canEdit && <th scope="col">Gestes</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {people.map((p) => (
                      <PersonRow key={p.id} p={p} accounts={accounts} links={list.data?.accountLinks?.filter((l) => l.personId === p.id)} currentAccount={currentAccount} team={team} canEdit={canEdit} canRemove={canRemove} busy={busy} run={run} />
                    ))}
                    {bare.map((a) => (
                      <tr key={a.id} data-person={a.name}>
                        <th scope="row">{a.name}</th>
                        <td data-people="compte">compte de l’équipe</td>
                        <td>
                          <span className="muted">—</span>
                        </td>
                        {canEdit && (
                          <td>
                            <span className="small muted">géré dans « Comptes et droits »</span>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {canEdit && (
              <form className="people-form" onSubmit={add} data-people="ajout">
                <div>
                  <label htmlFor="people-new-name">Personne sans compte à inscrire</label>
                  <input id="people-new-name" value={name} maxLength={PERSON_NAME_MAX} onChange={(e) => setName(e.target.value)} disabled={busy} />
                </div>
                <Button type="submit" disabled={busy || !name.trim()}>
                  Inscrire dans la liste
                </Button>
              </form>
            )}
          </section>
          <section aria-labelledby="people-merge-title" data-people="fusions">
            <h3 id="people-merge-title">Fusionner deux écritures d’une même personne</h3>
            <p>{PEOPLE_MERGE_RULE}</p>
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
          self={mergeSelfOf(access.data, list.data)}
        />
      )}
    </div>
  );
}
