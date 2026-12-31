/**
 * « Liste des personnes » (RES-PERS ; UC-18, UC-16, UC-36) : les personnes proposées dans les champs « personne » (personnes
 * inscrites), leurs autres écritures, les fusions proposées et confirmées.
 * Rubrique « Personnes » du menu (D-328), et fenêtre ouverte depuis la charge du projet et la charge partagée (`PeopleListDialog`).
 * D-328 : la capacité de chaque personne (une seule, commune à tous les projets et au portefeuille) se lit et se modifie ici aussi.
 * D-728 à D-730 : un profil à pourvoir s'inscrit et se confie ici ; les compétences se notent en mots libres.
 * Minimisation : un nom, les autres écritures, des compétences sans niveau ; rien d'autre. Chaque écriture relit la liste et prévient les
 * champs « personne » et la charge (`notifyPeopleChanged`), le module n'écrivant aucun événement.
 */
import { Avatar } from '../../components/Avatar';
import { Sign } from '../../components/icons';
import { MenuButton, type MenuEntry } from '../../components/Menu';
import { SortTh, useTableSort } from '../../components/table-sort/TableSort';
import { useRowMenu, type RowMenu } from '../../components/RowMenu';
import { MoreHelp } from '../../components/MoreHelp';
import { OtherActions } from '../../components/OtherActions';
import { useMemo, useState, type FormEvent } from 'react';
import type { PeopleState, PersonRecord } from '../../../core/contracts/api/people';
import type { PersonCapacity } from '../../../core/contracts/api/resources';
import { capacityChanged } from '../../components/person-capacity';
import { capacityText, PersonCapacityEditor } from '../../components/PersonCapacityEditor';
import { FillProfileDialog } from '../../components/FillProfile';
import { FILL, fillLabel, PROFILE_BADGE, PROFILE_CHECK } from '../../components/profile-text';
import { skillKey, skillsIn } from '../../../core/people/profiles';
import type { SortColumns } from '../../../core/domain/table-sort';
import { directoryOf, mergeProposals, PERSON_NAME_MAX, type MergeProposal } from '../../../core/people';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { askConfirm } from '../../components/confirm-dialog';
import { notifyPeopleChanged, usePeopleChanged } from '../../components/people-context';
import { MergeDialog } from './merge-dialog';
import { EverythingDialog } from './EverythingDialog';
import { useLockGuard } from '../../components/leave-guard';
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
  PEOPLE_MERGE_RULE,
  PEOPLE_SECTION_LABEL,
  PEOPLE_STATION_NOTE,
  proposalText,
  RENAME_NOTE,
  unmergedToast,
} from './people-messages';
import './people.css';

/** En dessous, la liste se lit d'un coup d'œil : pas de recherche. */
const SEARCH_FROM = 5;

/** « Capacité » : deux unités ou deux périodes ne se comparent pas, elles se suivent. */
function personSorts(capacities: readonly PersonCapacity[]): SortColumns<PersonRecord> {
  return {
    name: { value: (p) => p.name },
    skills: { value: (p) => p.skills?.join(', ') },
    capacity: { value: (p) => capacities.filter((c) => c.personId === p.id).flatMap((c) => [`${c.unit} ${c.period}`, c.capacity]).slice(0, 2), first: -1 },
  };
}

function PersonRow({
  p,
  busy,
  run,
  capacities,
  member,
  knownMe,
  menu,
}: {
  menu: RowMenu;
  p: PersonRecord;
  /** Fiche d'un membre de l'équipe : elle reste dans la liste, et « moi » ne se choisit pas. `rename` : un administrateur la renomme. */
  member: { rename: boolean } | null;
  /** L'équipe sait déjà qui vous êtes : « C'est moi » serait refusé. */
  knownMe: boolean;
  /** D-328 : capacités de la personne ; `null` : illisibles. */
  capacities: readonly PersonCapacity[] | null;
  busy: boolean;
  run: (work: () => Promise<PeopleState>, done?: string) => Promise<boolean>;
}) {
  const [renaming, setRenaming] = useState<string | null>(null);
  const [everything, setEverything] = useState(false);
  const [filling, setFilling] = useState(false);
  const submitRename = async (e: FormEvent) => {
    e.preventDefault();
    if (renaming === null) return;
    if (await run(() => call('people.rename', { id: p.id, name: renaming }))) setRenaming(null);
  };
  const remove = async () => {
    const ok = await askConfirm({
      title: p.profile ? 'Retirer ce profil de la liste ?' : 'Retirer cette personne de la liste ?',
      message: p.profile
        ? `Le profil « ${p.name} » ne sera plus proposé dans les champs « personne ». Ses compétences, son taux et sa capacité seront effacés aussi. Un profil encore cité quelque part ne peut pas être retiré.`
        : `« ${p.name} » ne sera plus proposée dans les champs « personne »${p.aliases.length ? ', et ses autres écritures ne seront plus comptées avec elle' : ''}. Ses compétences, son taux et sa capacité seront effacés aussi. Une personne encore citée quelque part ne peut pas être retirée.`,
      confirmLabel: 'Retirer de la liste',
      cancelLabel: 'Garder',
    });
    if (ok) await run(() => call('people.remove', { id: p.id }));
  };
  const unmerge = async (alias: string) => {
    const ok = await askConfirm({
      title: 'Défaire cette fusion ?',
      message: `« ${alias} » ne sera plus comptée avec « ${p.name} » : elle redeviendra un nom à part et une ressource à part dans la charge. Une fiche qui avait d’autres écritures (un ancien nom, par exemple) revient dans la liste avec elles. Sinon, le nom reste hors liste. Aucun élément n’est modifié.`,
      confirmLabel: 'Défaire la fusion',
      cancelLabel: 'Garder la fusion',
      danger: false,
    });
    if (ok) await run(() => call('people.unmerge', { id: p.id, alias }), unmergedToast(p.name, alias));
  };
  const wait = busy ? { disabled: 'Patientez : un enregistrement est en cours.' } : {};
  const entries: MenuEntry[] = [
    ...(p.me || knownMe || p.profile ? [] : [{ key: 'moi', label: 'C’est moi', ...wait, onSelect: () => void run(() => call('people.setMe', { id: p.id }), `« ${p.name} » est marquée « moi »`) }]),
    ...(p.me || member
      ? []
      : [
          p.profile
            ? { key: 'profil', label: 'C’est une personne, pas un profil', ...wait, onSelect: () => void run(() => call('people.setProfile', { id: p.id, profile: false }), `« ${p.name} » est maintenant une personne`) }
            : { key: 'profil', label: 'C’est un profil à pourvoir', ...wait, onSelect: () => void run(() => call('people.setProfile', { id: p.id, profile: true }), `« ${p.name} » est maintenant un profil à pourvoir`) },
        ]),
    // FDP-08 (D-469) : demande d'accès d'une personne ; lecture seule.
    { key: 'tout', label: 'Tout ce qui la concerne', testId: 'people-tout', ...wait, onSelect: () => setEverything(true) },
    ...(member ? [] : [{ key: 'retirer', label: 'Retirer de la liste…', testId: 'people-retirer', separatorBefore: true, ...wait, onSelect: () => void remove() }]),
  ];
  // Clic droit (D-1541) : les boutons de la ligne, puis les gestes de son menu.
  const rowEntries: MenuEntry[] = [
    ...(p.profile ? [{ key: 'confier', label: FILL, ...wait, onSelect: () => setFilling(true) }] : []),
    ...((!member || member.rename) && renaming === null ? [{ key: 'renommer', label: 'Renommer', ...wait, onSelect: () => setRenaming(p.name) }] : []),
    ...entries,
  ];
  return (
    <tr data-person={p.name} data-person-me={p.me ? 'oui' : undefined} onContextMenu={menu.on(p.name, () => rowEntries)}>
      <th scope="row">
        {renaming === null ? (
          <span className="people-who">
            <Avatar name={p.name} />
            <span>{p.name}</span>
            {p.profile && (
              <>
                {' '}
                <span className="badge" data-people="profil">
                  {PROFILE_BADGE}
                </span>
              </>
            )}
            {member && (
              <>
                {' '}
                <span className="badge" title="Cette personne est dans votre équipe.">
                  Équipe
                </span>
              </>
            )}
            {p.me && (
              <>
                {' '}
                <span className="badge badge-info" data-people="moi">
                  {ME_BADGE}
                </span>
              </>
            )}
          </span>
        ) : (
          <form onSubmit={submitRename} className="people-form">
            <input aria-label={`Nouveau nom de ${p.name}`} value={renaming} maxLength={PERSON_NAME_MAX} onChange={(e) => setRenaming(e.target.value)} disabled={busy} />
            <Button data-shortcut="save" size="sm" type="submit" variant="primary" disabled={busy || !renaming.trim()}>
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
      <td data-people="competences">
        <Skills p={p} busy={busy} run={run} />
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
                <Button size="sm" variant="ghost" disabled={busy} onClick={() => void unmerge(a.name)} aria-label={`Défaire la fusion de « ${a.name} » avec « ${p.name} »`}>
                  Défaire la fusion
                </Button>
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
            <PersonCapacityEditor person={p} capacities={capacities} />
          </details>
        )}
      </td>
      <td className="people-gestures">
        <div className="people-actions">
          {p.profile && (
            <Button size="sm" disabled={busy} onClick={() => setFilling(true)} aria-label={fillLabel(p.name)}>
              {FILL}
            </Button>
          )}
          {(!member || member.rename) && (
            <Button size="sm" variant="ghost" disabled={busy || renaming !== null} onClick={() => setRenaming(p.name)} aria-label={`Renommer ${p.name}`}>
              Renommer
            </Button>
          )}
          {/* Un seul geste visible par personne ; les autres, plus rares, dans le menu de la ligne. */}
          <MenuButton floating bare label={<Sign kind="more" />} ariaLabel={`Autres gestes pour ${p.name}`} entries={entries} />
          {filling && <FillProfileDialog profile={p.name} onClose={() => setFilling(false)} />}
          {everything && <EverythingDialog person={p} onClose={() => setEverything(false)} />}
        </div>
      </td>
    </tr>
  );
}

/** Compétences d'une fiche (D-729) : des mots séparés par des virgules. */
function Skills({ p, busy, run }: { p: PersonRecord; busy: boolean; run: (work: () => Promise<PeopleState>, done?: string) => Promise<boolean> }) {
  const [draft, setDraft] = useState<string | null>(null);
  useLockGuard(draft !== null && draft !== (p.skills ?? []).join(', '), 'refuse');
  if (draft === null) {
    return (
      <span className="people-skills">
        {p.skills && <span>{p.skills.join(', ')}</span>}
        <Button size="sm" variant="ghost" disabled={busy} onClick={() => setDraft((p.skills ?? []).join(', '))} aria-label={`${p.skills ? 'Modifier' : 'Noter'} les compétences de ${p.name}`}>
          {p.skills ? 'Modifier' : 'Noter'}
        </Button>
      </span>
    );
  }
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (await run(() => call('people.setSkills', { id: p.id, skills: skillsIn(draft) }))) setDraft(null);
  };
  return (
    <form onSubmit={(e) => void submit(e)} className="people-form">
      <input aria-label={`Compétences de ${p.name}, séparées par des virgules`} placeholder="Java, base de données" value={draft} onChange={(e) => setDraft(e.target.value)} disabled={busy} autoFocus />
      <Button data-shortcut="save" size="sm" type="submit" variant="primary" disabled={busy}>
        Enregistrer
      </Button>
      <Button size="sm" onClick={() => setDraft(null)} disabled={busy}>
        Annuler
      </Button>
    </form>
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

export function PeopleList() {
  const toast = useToast();
  const list = useQuery(() => call('people.list', undefined), [], (n) => n.some((x) => x.entityKind === 'workspace'));
  usePeopleChanged(list.reload);
  // D-328 : la capacité unique de chaque personne.
  const caps = useQuery(() => call('resources.capacities', undefined), [], capacityChanged);
  usePeopleChanged(caps.reload);
  // Illisible, ou sans équipe : la liste garde tous ses gestes, et la partie locale tranche.
  const team = useQuery(() => call('team.overview'), [], (n) => n.some((x) => x.entityKind === 'team' || x.entityKind === 'workspace')).data;
  const memberOf = (id: string) => (team?.kind === 'active' && team.members.some((m) => m.personId === id) ? { rename: team.members.some((m) => m.me && m.admin) } : null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [name, setName] = useState('');
  const [asProfile, setAsProfile] = useState(false);
  const [search, setSearch] = useState('');
  const [keep, setKeep] = useState('');
  const [absorb, setAbsorb] = useState('');
  const [merging, setMerging] = useState<readonly [string, string] | null>(null);
  // D-1245 : demande d'accès d'une personne hors de la liste (un invité, le contact d'un fournisseur).
  const [outside, setOutside] = useState('');
  const [answering, setAnswering] = useState<string | null>(null);

  const people = useMemo(() => list.data?.people ?? [], [list.data]);
  // Un nom, une autre écriture ou une compétence ; ni casse ni accents.
  const wanted = skillKey(search);
  const shown = wanted === '' ? people : people.filter((p) => [p.name, ...p.aliases.map((a) => a.name), ...(p.skills ?? [])].some((x) => skillKey(x).includes(wanted)));
  const columns = useMemo(() => personSorts(caps.data ?? []), [caps.data]);
  const sort = useTableSort('people', shown, columns);
  const menu = useRowMenu();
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
    const done = asProfile ? `« ${name.trim()} » est dans la liste comme profil à pourvoir` : `« ${name.trim()} » est dans la liste des personnes`;
    if (await run(() => call(asProfile ? 'people.ensureProfile' : 'people.add', { name }), done)) {
      setName('');
      setAsProfile(false);
    }
  };
  const askMerge = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setMerging([keep.trim(), absorb.trim()]);
  };

  return (
    <div className="people-page" data-people="page">
      {/* Audit de simplicité (S3) : une phrase, le détail replié. */}
      <MoreHelp lead="Les personnes que l’on choisit dans les champs « personne » des projets.">
        <p>{PEOPLE_INTRO}</p>
        <p data-people="moi-note">{ME_NOTE}</p>
        <p className="people-note" role="note" data-people="poste">
          {PEOPLE_STATION_NOTE}
        </p>
      </MoreHelp>
      <ErrorBanner error={list.error ?? error} />
      {!list.data ? (
        !list.error && <Spinner />
      ) : (
        <>
          <section aria-labelledby="people-list-title" data-people="liste">
            <h3 id="people-list-title" aria-level={2}>Personnes ({people.length})</h3>
            {/* Audit de simplicité (S4, D-450) : inscrire une personne, le geste de la page, avant la liste. */}
            <div className="people-tools">
            <form className="people-form" onSubmit={add} data-people="ajout">
              <div>
                <label htmlFor="people-new-name">{asProfile ? 'Profil à inscrire' : 'Personne à inscrire'}</label>
                <input id="people-new-name" value={name} maxLength={PERSON_NAME_MAX} onChange={(e) => setName(e.target.value)} disabled={busy} />
              </div>
              <Button type="submit" disabled={busy || !name.trim()}>
                {asProfile ? '+ Profil' : '+ Personne'}
              </Button>
              <label className="check">
                <input type="checkbox" checked={asProfile} disabled={busy} onChange={(e) => setAsProfile(e.target.checked)} /> {PROFILE_CHECK}
              </label>
            </form>
            {(people.length >= SEARCH_FROM || search !== '') && (
              <div className="people-form" role="search">
                <div>
                  <label htmlFor="people-search">Rechercher un nom ou une compétence</label>
                  <input id="people-search" type="search" value={search} onChange={(e) => setSearch(e.target.value)} />
                </div>
              </div>
            )}
            </div>
            {people.length === 0 ? (
              <p className="muted">Aucune personne inscrite. Une personne choisie dans un champ « personne » y est inscrite.</p>
            ) : shown.length === 0 ? (
              <p className="muted" role="status">Personne dans la liste ne correspond à cette recherche.</p>
            ) : (
              <>
              {menu.menu}
              <div className="table-wrap">
                <table aria-label="Personnes" className="table">
                  <thead>
                    <tr>
                      <SortTh by={sort} id="name">Personne</SortTh>
                      <SortTh by={sort} id="skills">Compétences</SortTh>
                      <th scope="col">Autres façons d’écrire le nom</th>
                      <SortTh by={sort} id="capacity">Capacité (tous les projets)</SortTh>
                      <th scope="col">
                        <span className="sr-only">Modifier</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {sort.rows.map((p) => (
                      <PersonRow
                        key={p.id}
                        p={p}
                        member={memberOf(p.id)}
                        knownMe={team?.kind === 'active' && team.members.some((m) => m.me && m.personId !== null)}
                        busy={busy}
                        run={run}
                        menu={menu}
                        capacities={caps.data ? caps.data.filter((c) => c.personId === p.id) : null}
                      />
                    ))}
                  </tbody>
                </table>
              </div>
              </>
            )}
          </section>
          <section aria-label="Fusionner deux écritures d’une même personne" data-people="fusions">
            {/* S4 (D-450) : le titre et la règle seulement quand une fusion est proposée ; sinon, le geste replié seul. */}
            {proposals.length > 0 && (
              <>
                <h3 id="people-merge-title" aria-level={2}>Fusionner deux écritures d’une même personne</h3>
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
                    <Button size="sm" disabled={busy} onClick={() => setMerging(p.names)} aria-label={`Fusionner « ${p.names[0]} » et « ${p.names[1]} »…`}>
                      Fusionner…
                    </Button>
                  </li>
                ))}
              </ul>
            )}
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
          </section>
          <OtherActions label="Répondre à une personne qui n’est pas dans la liste…" openWhen={outside !== ''} testId="people-hors-liste">
            <form
              className="people-form"
              onSubmit={(e) => {
                e.preventDefault();
                setAnswering(outside.trim());
              }}
            >
              <div>
                <label htmlFor="people-outside">Prénom et nom</label>
                <input id="people-outside" value={outside} maxLength={PERSON_NAME_MAX} aria-describedby="people-outside-why" onChange={(e) => setOutside(e.target.value)} />
              </div>
              <Button type="submit" disabled={!outside.trim()}>
                Tout ce qui la concerne
              </Button>
            </form>
            <p className="hint" id="people-outside-why">
              Pour un invité, un inscrit ou le contact d’un fournisseur qui demande ses données. Son nom n’est pas ajouté à la liste.
            </p>
          </OtherActions>
          {answering !== null && <EverythingDialog person={{ name: answering }} onClose={() => setAnswering(null)} />}
          {distinct.length > 0 && (
            <section aria-labelledby="people-distinct-title" data-people="distinctes">
              <h3 id="people-distinct-title" aria-level={2}>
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
                    <Button
                      size="sm"
                      disabled={busy}
                      onClick={() => void run(() => call('people.unmarkDistinct', { names: [d.names[0], d.names[1]] }), againToast(d.names))}
                      aria-label={`${DISTINCT_AGAIN} la fusion de « ${d.names[0]} » et « ${d.names[1]} »`}
                    >
                      {DISTINCT_AGAIN}
                    </Button>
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
          people={people}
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
