/**
 * Onglet « Invités et programme » (D-1110 à D-1113 ; UC-16) : la grille du programme par salle, les invités et leur réponse, puis l'accueil du
 * jour. Ajouter, inviter, noter une réponse et une arrivée se font d'ici.
 */
import type { SortColumns } from '../../../core/domain/table-sort';
import { SortTh, useTableSort } from '../../components/table-sort/TableSort';
import { useMemo, useRef, useState } from 'react';
import { deliverableMove } from '../../../core/deliverables/follow-up';
import { toIsoDate } from '../../../core/domain/dates';
import { findType, findWorkflow } from '../../../core/domain/method-model';
import { findsName } from '../../../core/domain/person-name';
import { itemRightNote, itemWritable } from '../../../core/domain/project-writable';
import { declinedStateOf, DOOR_NOTES, expectedAt, GUEST_STATUS_LABELS, guestFigures, guestsOverview, inOrder, isAtDoor, programmeOverview, resolveGuestsConfig, toInvite, type GuestRow, type GuestsPart, type GuestStatus } from '../../../core/guests';
import { call } from '../../api/client';
import { formatDate } from '../../components/dates';
import { KeyFigures } from '../../components/KeyFigures';
import { MoreHelp } from '../../components/MoreHelp';
import { PageActions } from '../../components/page-actions';
import { RegisterExportButton } from '../../components/print/RegisterExportButton';
import { SpaceCard } from '../../components/SpaceCard';
import { plural } from '../../components/text';
import { TwinCardsNotice } from '../../components/TwinCardsNotice';
import { Badge, Button, EmptyState, ErrorBanner, FormField, Tabs } from '../../components/ui';
import { useRunner } from '../../components/use-runner';
import type { ProjectContext } from '../types';
import { AddGuestsDialog } from './AddGuestsDialog';
import { DoorDialog } from './DoorDialog';
import { InviteDialog } from './InviteDialog';
import { ProgrammeGrid } from './ProgrammeGrid';

const TONES: Record<GuestStatus, string> = { to_invite: 'warning', invited: 'info', coming: 'success', declined: 'neutral' };
const STATUS_ORDER = Object.keys(TONES);
/** Ce que compare chaque titre (D-1544). Invitation : par date d'envoi, celles qui restent à envoyer à la fin. */
const GUEST_SORTS: SortColumns<GuestRow> = {
  name: { value: (g) => g.name },
  invited: { value: (g) => g.invitedOn },
  status: { value: (g) => STATUS_ORDER.indexOf(g.status) },
};
/** Accueil : le nom seul. Une ligne qu'on vient de cocher ne change pas de place sous la main. */
const DOOR_SORTS: SortColumns<GuestRow> = { name: { value: (g) => g.name } };
type View = 'programme' | 'guests' | 'arrivals';

function useOverview(ctx: ProjectContext) {
  const def = ctx.method.definition;
  const state = useMemo(() => resolveGuestsConfig(def), [def]);
  const today = toIsoDate(new Date());
  const programme = useMemo(() => (state.config?.programme ? programmeOverview(def, state.config.programme, ctx.items) : null), [def, state, ctx.items]);
  const guests = useMemo(() => (state.config?.guests ? guestsOverview(def, state.config.guests, ctx.items) : null), [def, state, ctx.items]);
  return { state, today, programme, guests };
}

/** Texte cherché dans le nom ou l'organisation, mots dans n'importe quel ordre (D-1500). */
const finds = (g: GuestRow, text: string) => findsName(`${g.name} ${g.organisation ?? ''}`, text);

function Guests({ ctx, config, rows, momentTitles, may }: { ctx: ProjectContext; config: GuestsPart; rows: readonly GuestRow[]; momentTitles: ReadonlyMap<string, string>; may: boolean }) {
  const def = ctx.method.definition;
  const { run, error, busy } = useRunner({ once: true });
  const items = useMemo(() => new Map(ctx.items.map((i) => [i.id, i])), [ctx.items]);
  const sort = useTableSort(`guests ${ctx.project.id}`, rows, GUEST_SORTS);
  const declined = declinedStateOf(def, config);
  const answer = (g: GuestRow, to: string | null, label: string) => {
    const item = items.get(g.id);
    if (!item || to === null || item.state === to) return null;
    return (
      <Button
        size="sm"
        variant={g.status === 'invited' || g.status === 'to_invite' ? 'secondary' : 'ghost'}
        disabled={busy}
        aria-label={`${label} : ${g.name}`}
        onClick={() => {
          // Un commentaire, une condition ou un passage réservé : la fiche le demande et le dit.
          if (deliverableMove(def, item, to) !== 'direct' || findWorkflow(def, item.typeKey)?.transitions?.some((t) => t.to === to && (t.roles?.length || t.otherPerson))) return ctx.openItem(g.id);
          void run(() => call('items.transition', { id: item.id, rev: item.rev, to }), 'Réponse notée.');
        }}
      >
        {label}
      </Button>
    );
  };
  return (
    <>
      <ErrorBanner error={error} title="Réponse non enregistrée." />
      <div className="table-wrap">
        <table className="table guests-table">
          <caption className="sr-only">Invités et leur réponse</caption>
          <thead>
            <tr>
              <SortTh by={sort} id="name">Personne</SortTh>
              <SortTh by={sort} id="invited">Invitation</SortTh>
              <SortTh by={sort} id="status">Réponse</SortTh>
              {may && <th scope="col">Gestes</th>}
            </tr>
          </thead>
          <tbody>
            {sort.rows.map((g) => (
              <tr key={g.id} data-guest={g.ref} data-status={g.status}>
                <th scope="row">
                  <button type="button" className="link-button" onClick={() => ctx.openItem(g.id)}>
                    {g.name}
                  </button>
                  {g.organisation && <div className="small muted">{g.organisation}</div>}
                </th>
                <td>
                  {g.momentIds.flatMap((id) => momentTitles.get(id) ?? []).join(', ') || 'Tout l’événement'}
                  <div className="small muted">{g.invitedOn ? `Envoyée le ${formatDate(g.invitedOn)}` : g.email ? 'Pas encore envoyée' : 'Sans adresse de courriel'}</div>
                </td>
                <td>
                  <Badge tone={TONES[g.status]}>{GUEST_STATUS_LABELS[g.status]}</Badge>
                  {g.companions > 0 && <div className="small muted">avec {plural(g.companions, 'personne', 'personnes')}</div>}
                </td>
                {may && (
                  <td>
                    <div className="guests-gestures">
                      {answer(g, config.comingState, 'Vient')}
                      {answer(g, declined, 'Ne vient pas')}
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

/** Accompagnants comptés à l'accueil : écrits en quittant la case, seulement s'ils changent. */
function Companions({ guest, off, onSave }: { guest: GuestRow; off: boolean; onSave: (n: number) => void }) {
  const [text, setText] = useState(String(guest.companions));
  const leave = () => {
    const n = Number(text);
    if (text.trim() === '' || !Number.isInteger(n) || n < 0) setText(String(guest.companions));
    else if (n !== guest.companions) onSave(n);
  };
  return <input type="number" className="guests-count" min={0} step={1} aria-label={`Accompagnants : ${guest.name}`} value={text} disabled={off} onChange={(e) => setText(e.target.value)} onBlur={leave} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />;
}

function Arrivals({ ctx, config, rows, may }: { ctx: ProjectContext; config: GuestsPart; rows: readonly GuestRow[]; may: boolean }) {
  const { run, error } = useRunner();
  const items = useMemo(() => new Map(ctx.items.map((i) => [i.id, i])), [ctx.items]);
  // L'un après l'autre : quitter la case du nombre en cochant l'arrivée fait deux écritures de la même fiche, aucune ne se perd.
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const revs = useRef(new Map<string, number>());
  const sort = useTableSort(`guests-door ${ctx.project.id}`, rows, DOOR_SORTS);
  const write = (g: GuestRow, fields: Record<string, unknown>) =>
    run(() => {
      const next = queue.current.then(async () => {
        const saved = await call('items.update', { id: g.id, rev: Math.max(items.get(g.id)!.rev, revs.current.get(g.id) ?? 0), fields } as never);
        revs.current.set(g.id, saved.rev);
      });
      queue.current = next.catch(() => undefined);
      return next;
    });
  return (
    <>
      <ErrorBanner error={error} title="Accueil non enregistré." />
      <div className="table-wrap">
        <table className="table guests-table">
          <caption className="sr-only">Accueil des personnes attendues</caption>
          <thead>
            <tr>
              <th scope="col">Arrivée</th>
              <SortTh by={sort} id="name">Personne</SortTh>
              <th scope="col">Accompagnants</th>
            </tr>
          </thead>
          <tbody>
            {sort.rows.map((g) => (
              <tr key={g.id} data-guest={g.ref}>
                <td>
                  <input
                    type="checkbox"
                    aria-label={`Arrivée : ${g.name}`}
                    checked={g.present}
                    disabled={!may}
                    onChange={(e) => void write(g, { [config.presentField!]: e.target.checked })}
                  />
                </td>
                <th scope="row">
                  {g.name}
                  {g.organisation && <div className="small muted">{g.organisation}</div>}
                  {DOOR_NOTES[g.status] && <div className="small muted">{DOOR_NOTES[g.status]}</div>}
                </th>
                <td>{config.companionsField ? <Companions key={`${g.companions}-${error ? 1 : 0}`} guest={g} off={!may} onSave={(n) => void write(g, { [config.companionsField!]: n })} /> : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

export function GuestsTab({ ctx }: { ctx: ProjectContext }) {
  const { state, today, programme, guests } = useOverview(ctx);
  const [tab, setTab] = useState<View>(programme ? 'programme' : 'guests');
  const [show, setShow] = useState<'' | GuestStatus>('');
  const [text, setText] = useState('');
  const [open, setOpen] = useState<'add' | 'invite' | 'door' | null>(null);
  const config = state.config;
  if (!config) {
    return (
      <div className="banner banner-error" role="alert">
        <strong>Réglage du programme et des invités à corriger dans la méthode :</strong>
        <ul>
          {state.issues.map((i, n) => (
            <li key={n}>{i.message}</li>
          ))}
        </ul>
      </div>
    );
  }
  const def = ctx.method.definition;
  const part = config.guests;
  const mayGuest = !!part && itemWritable(ctx.project, def, part.typeKey);
  const mayMoment = !!config.programme && itemWritable(ctx.project, def, config.programme.typeKey);
  const moments = programme ? inOrder(programme) : [];
  const titles = new Map(moments.map((m) => [m.id, m.title]));
  const rows = (guests?.guests ?? []).filter((g) => (show === '' || g.status === show) && finds(g, text));
  // Une personne qui n'avait pas répondu se présente quand même : la recherche la trouve parmi tous les invités (D-1260).
  const atDoor = (guests?.guests ?? []).filter((g) => (isAtDoor(g) || text.trim() !== '') && finds(g, text)).sort((a, b) => Number(isAtDoor(b)) - Number(isAtDoor(a)));
  const tabs: { key: View; label: string }[] = [
    ...(programme ? [{ key: 'programme' as const, label: `Programme (${programme.moments.length})` }] : []),
    ...(guests ? [{ key: 'guests' as const, label: `Invités (${guests.counts.guests})` }] : []),
    ...(guests && part?.presentField ? [{ key: 'arrivals' as const, label: `Accueil (${guests.counts.arrived} sur ${guests.counts.atDoor})` }] : []),
  ];
  const search = (
    <FormField label="Rechercher" htmlFor="guests-search">
      <input id="guests-search" type="search" value={text} onChange={(e) => setText(e.target.value)} />
    </FormField>
  );
  const body = () => {
    if (tab === 'programme' && programme)
      return programme.moments.length === 0 ? (
        <EmptyState title="Aucun temps dans le programme.">Ajoutez les moments de l’événement, avec leur date, leur horaire et leur salle : la grille se dessine seule.</EmptyState>
      ) : (
        <ProgrammeGrid programme={programme} open={ctx.openItem} expected={(id) => (guests ? expectedAt(guests, id) : null)} />
      );
    if (!guests || !part) return null;
    if (guests.counts.guests === 0) return <EmptyState title="Aucun invité dans ce projet.">Collez une liste de noms, avec leur adresse de courriel si vous voulez les inviter d’ici.</EmptyState>;
    if (tab === 'guests')
      return (
        <>
          <div className="guests-head">
            <FormField label="Montrer" htmlFor="guests-show">
              <select id="guests-show" value={show} onChange={(e) => setShow(e.target.value as '' | GuestStatus)}>
                <option value="">Tous les invités</option>
                {(Object.keys(GUEST_STATUS_LABELS) as GuestStatus[]).map((s) => (
                  <option key={s} value={s}>
                    {GUEST_STATUS_LABELS[s]}
                  </option>
                ))}
              </select>
            </FormField>
            {search}
          </div>
          {rows.length === 0 ? <p className="muted">Aucun invité dans ce cas.</p> : <Guests ctx={ctx} config={part} rows={rows} momentTitles={titles} may={mayGuest} />}
        </>
      );
    return (
      <>
        <div className="guests-head">
          <FormField label="Chercher parmi tous les invités" htmlFor="guests-search">
            <input id="guests-search" type="search" value={text} onChange={(e) => setText(e.target.value)} />
          </FormField>
          {guests.counts.atDoor > 0 && <RegisterExportButton register="guests" project={ctx.project} arrivals />}
          {mayGuest && <Button onClick={() => setOpen('door')}>Accueil au téléphone…</Button>}
        </div>
        {guests.counts.atDoor > 0 && (
          <p className="small muted" role="status">
            {plural(guests.counts.arrived, 'personne arrivée', 'personnes arrivées', 'Aucune arrivée')} sur {guests.counts.atDoor}, accompagnants compris.
          </p>
        )}
        {atDoor.length === 0 ? <p className="muted">{text.trim() ? 'Personne de ce nom parmi les invités.' : 'Personne n’a encore dit qu’il viendrait. Cherchez un nom pour noter son arrivée.'}</p> : <Arrivals ctx={ctx} config={part} rows={atDoor} may={mayGuest} />}
      </>
    );
  };
  const guestFirst = tab !== 'programme';
  // UXE-20 : le bouton plein est toujours le premier, celui de l'affichage ouvert.
  const addGuests = mayGuest && (
    <Button key="guests" variant={guestFirst ? 'primary' : 'secondary'} data-shortcut={guestFirst ? 'new' : undefined} onClick={() => setOpen('add')}>
      Ajouter des invités…
    </Button>
  );
  const addMoment = mayMoment && (
    <Button key="moment" variant={guestFirst ? 'secondary' : 'primary'} data-shortcut={guestFirst ? undefined : 'new'} onClick={() => ctx.createItem(config.programme!.typeKey)}>
      + {findType(def, config.programme!.typeKey)!.label}
    </Button>
  );
  return (
    <section className="guests-tab" aria-labelledby="guests-title">
      <h2 id="guests-title" className="sr-only">
        Invités et programme
      </h2>
      <PageActions>
        {guestFirst ? [addGuests, addMoment] : [addMoment, addGuests]}
        {mayGuest && guests && toInvite(guests, null).length > 0 && <Button onClick={() => setOpen('invite')}>Envoyer les invitations…</Button>}
        {(programme?.moments.length ?? 0) + (guests?.counts.guests ?? 0) > 0 && <RegisterExportButton register="guests" project={ctx.project} />}
      </PageActions>
      <MoreHelp lead="Le programme se lit par salle, et chaque invité garde sa réponse.">
        <p>
          La grille lit la date, l’horaire et le lieu de chaque temps fort : « 14 h – 15 h 30 », « 9h-12h ». Un temps annulé n’y figure pas. Chaque invitation part séparément : personne ne voit les adresses des autres.
        </p>
      </MoreHelp>
      {guests && guests.counts.guests > 0 && <KeyFigures figures={guestFigures(guests)} label="Invités en bref" testId="invites" />}
      {mayGuest && guests && (
        <TwinCardsNotice
          module="guests"
          project={ctx.project}
          items={ctx.items}
          nameOf={(i) => String(i.fields[part!.nameField] || i.title)}
          lead={(n) => plural(n, 'personne est notée deux fois', 'personnes sont notées deux fois')}
          whyNot={(i) => itemRightNote(ctx.project, def, i.typeKey, 'delete')}
          openItem={ctx.openItem}
        />
      )}
      {tabs.length > 1 ? (
        <Tabs tabs={tabs} active={tab} onChange={setTab} label="Programme, invités ou accueil">
          {body()}
        </Tabs>
      ) : (
        body()
      )}
      {open === 'add' && part && guests && <AddGuestsDialog ctx={ctx} config={part} overview={guests} moments={moments} onClose={() => setOpen(null)} />}
      {open === 'door' && <DoorDialog projectId={ctx.project.id} projectName={ctx.project.name} onClose={() => setOpen(null)} />}
      {open === 'invite' && part && guests && <InviteDialog ctx={ctx} config={part} overview={guests} moments={moments} today={today} onClose={() => setOpen(null)} />}
    </section>
  );
}

/** Encart du tableau de bord : les chiffres des invités et ce qui se croise dans le programme ; aucun nom. */
export function GuestsCard({ ctx }: { ctx: ProjectContext }) {
  const { state, programme, guests } = useOverview(ctx);
  const lines = (programme?.moments ?? []).filter((m) => m.roomClash.length + m.speakerClash.length > 0).map((m) => ({ id: m.id, text: `${m.title} : ${m.roomClash.length > 0 ? 'salle prise deux fois' : 'personne prise deux fois'}`, danger: true }));
  const fixed = programme ? programme.moments.length - programme.undated.length : 0;
  return (
    <SpaceCard
      title="Invités et programme"
      testId="invites"
      figures={guests && guests.counts.guests > 0 ? guestFigures(guests) : programme ? [{ key: 'moments', label: 'Temps du programme avec une date', value: `${fixed} sur ${programme.moments.length}` }] : []}
      lines={lines}
      nothing={!!state.config && !!programme && !!guests && programme.moments.length === 0 && guests.counts.guests === 0}
      empty={state.config ? 'Aucun croisement dans le programme.' : 'Réglage de la méthode à corriger dans le Studio.'}
      more="Voir le programme et les invités"
      onOpen={ctx.openItem}
      onMore={() => ctx.showTab('guests')}
    />
  );
}
