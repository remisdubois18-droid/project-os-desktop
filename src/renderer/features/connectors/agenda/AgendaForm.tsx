/** Agenda dans les deux sens (D-586) : relier un agenda à un projet, ou changer ses réglages. */
import { useId, useState } from 'react';
import { AGENDA_AHEAD_DEFAULT, AGENDA_BACK_DEFAULT, AGENDA_MAX_DAYS, type AgendaConnection, type AgendaServer } from '../../../../core/contracts/api/connectors-agenda';
import type { ChangeNotice } from '../../../../core/contracts/entities';
import type { AgendaCalendar, AgendaProvider } from '../../../../core/connectors/agenda/port';
import { call } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { Button, ErrorBanner, FormField } from '../../../components/ui';
import { useRunner } from '../../../components/use-runner';
import { AppPasswordHelp } from './AppPasswordHelp';
import { AGENDA_SOURCES } from './sources';

interface Settings {
  include: AgendaConnection['include'];
  proposeNew: boolean;
  backDays: string;
  aheadDays: string;
}
const DEFAULTS: Settings = { include: { actions: true, meetings: true, milestones: true }, proposeNew: true, backDays: String(AGENDA_BACK_DEFAULT), aheadDays: String(AGENDA_AHEAD_DEFAULT) };
const sent = (s: Settings) => ({ include: s.include, proposeNew: s.proposeNew, backDays: Number(s.backDays), aheadDays: Number(s.aheadDays) });
const valid = (s: Settings) => /^\d+$/.test(s.backDays) && /^[1-9]\d*$/.test(s.aheadDays) && Number(s.backDays) + Number(s.aheadDays) <= AGENDA_MAX_DAYS;

const changesAccounts = (notices: readonly ChangeNotice[]) => notices.some((x) => x.entityKind === 'm365_account' || x.entityKind === 'google_account');

function SettingsFields({ value, onChange }: { value: Settings; onChange: (s: Settings) => void }) {
  const uid = useId();
  const include = (key: keyof Settings['include'], label: string) => (
    <label>
      <input type="checkbox" checked={value.include[key]} onChange={(e) => onChange({ ...value, include: { ...value.include, [key]: e.target.checked } })} /> {label}
    </label>
  );
  return (
    <>
      <fieldset className="connectors-fieldset">
        <legend>Ce qui est échangé</legend>
        <div className="connectors-radios">
          {include('meetings', 'Réunions')}
          {include('actions', 'Échéances des actions')}
          {include('milestones', 'Jalons')}
          <label>
            <input type="checkbox" checked={value.proposeNew} onChange={(e) => onChange({ ...value, proposeNew: e.target.checked })} /> Proposer les nouveaux événements de l’agenda
          </label>
        </div>
      </fieldset>
      <div className="connectors-grid">
        <FormField label="Jours lus avant aujourd’hui" htmlFor={`${uid}-b`}>
          <input id={`${uid}-b`} type="number" min={0} max={AGENDA_MAX_DAYS} value={value.backDays} onChange={(e) => onChange({ ...value, backDays: e.target.value })} />
        </FormField>
        <FormField label="Jours lus après aujourd’hui" htmlFor={`${uid}-a`} hint={`${AGENDA_MAX_DAYS} jours en tout au plus.`}>
          <input id={`${uid}-a`} type="number" min={1} max={AGENDA_MAX_DAYS} value={value.aheadDays} onChange={(e) => onChange({ ...value, aheadDays: e.target.value })} />
        </FormField>
      </div>
    </>
  );
}

export function AgendaCreate({ projectId, onDone, onCancel }: { projectId?: string | undefined; onDone: (c: AgendaConnection) => void; onCancel: () => void }) {
  const uid = useId();
  const projects = useQuery(() => (projectId ? Promise.resolve([]) : call('projects.list', { status: ['active'] })), [projectId]);
  const [project, setProject] = useState('');
  const chosenProject = projectId ?? (project || projects.data?.[0]?.id || '');
  const [provider, setProvider] = useState<AgendaProvider>('caldav');
  const source = AGENDA_SOURCES.find((s) => s.provider === provider)!;
  const accounts = useQuery(() => source.accounts?.() ?? Promise.resolve([]), [provider], changesAccounts);
  const [account, setAccount] = useState('');
  const accountId = accounts.data?.some((a) => a.id === account) ? account : (accounts.data?.[0]?.id ?? '');
  const [url, setUrl] = useState('');
  const [auth, setAuth] = useState<AgendaServer['auth']>('basic');
  const [username, setUsername] = useState('');
  const [secret, setSecret] = useState('');
  const [calendars, setCalendars] = useState<AgendaCalendar[] | null>(null);
  const [calendarId, setCalendarId] = useState('');
  const [label, setLabel] = useState('');
  const [settings, setSettings] = useState(DEFAULTS);
  const { busy, error, run } = useRunner();
  // Une autre adresse ou un autre compte : la liste trouvée ne vaut plus.
  const changed = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setCalendars(null);
    setCalendarId('');
  };
  const from = () =>
    source.accounts
      ? { provider, accountId }
      : { provider, server: { url: url.trim(), auth, ...(auth === 'basic' ? { username: username.trim() } : {}) }, ...(auth === 'none' ? {} : { secret }) };
  const ready = source.accounts ? !!accountId : !!url.trim() && (auth === 'none' || !!secret) && (auth !== 'basic' || !!username.trim());
  const search = () =>
    run(async () => {
      const found = await call('connectors.agendaCalendars', from());
      setCalendars(found);
      setCalendarId(found[0]?.id ?? '');
      if (!label.trim()) setLabel(found[0]?.label ?? '');
    });
  const submit = () => run(async () => onDone(await call('connectors.agendaCreate', { ...from(), ...sent(settings), projectId: chosenProject, label: label.trim(), calendarId })));
  const picked = calendars?.find((c) => c.id === calendarId);
  return (
    <section className="connectors-card" aria-labelledby={`${uid}-t`} data-agenda-form>
      <h2 id={`${uid}-t`}>Relier un agenda</h2>
      <p className="muted">Le projet et l’agenda s’échangent leurs dates. Vous voyez chaque changement avant de l’accepter.</p>
      <div className="connectors-grid">
        {!projectId && (
          <FormField label="Projet" htmlFor={`${uid}-p`}>
            <select id={`${uid}-p`} value={chosenProject} onChange={(e) => setProject(e.target.value)}>
              {(projects.data ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </FormField>
        )}
        <FormField label="Service d’agenda" htmlFor={`${uid}-s`}>
          <select id={`${uid}-s`} value={provider} onChange={(e) => changed(setProvider)(e.target.value as AgendaProvider)}>
            {AGENDA_SOURCES.map((s) => (
              <option key={s.provider} value={s.provider}>
                {s.label}
              </option>
            ))}
          </select>
        </FormField>
      </div>
      {source.accounts ? (
        accounts.data && accounts.data.length === 0 ? (
          <p role="status">{source.noAccount}</p>
        ) : (
          <FormField label="Compte" htmlFor={`${uid}-c`}>
            <select id={`${uid}-c`} value={accountId} onChange={(e) => changed(setAccount)(e.target.value)}>
              {(accounts.data ?? []).map((a) => (
                <option key={a.id} value={a.id}>
                  {a.label}
                </option>
              ))}
            </select>
          </FormField>
        )
      ) : (
        <>
          <div className="connectors-grid">
            <FormField label="Adresse du serveur ou de l’agenda" htmlFor={`${uid}-u`} hint="Votre service informatique la connaît.">
              <input id={`${uid}-u`} value={url} onChange={(e) => changed(setUrl)(e.target.value)} placeholder="https://agenda.exemple.fr/dav/" />
            </FormField>
            <FormField label="Identification" htmlFor={`${uid}-m`}>
              <select id={`${uid}-m`} value={auth} onChange={(e) => changed(setAuth)(e.target.value as AgendaServer['auth'])}>
                <option value="basic">Identifiant et mot de passe</option>
                <option value="bearer">Jeton</option>
                <option value="none">Aucune</option>
              </select>
            </FormField>
            {auth === 'basic' && (
              <FormField label="Identifiant" htmlFor={`${uid}-n`}>
                <input id={`${uid}-n`} value={username} onChange={(e) => changed(setUsername)(e.target.value)} autoComplete="off" />
              </FormField>
            )}
            {auth !== 'none' && (
              <FormField label={auth === 'basic' ? 'Mot de passe d’application' : 'Jeton'} htmlFor={`${uid}-w`} hint="Gardé dans le coffre de ce poste seulement.">
                <input id={`${uid}-w`} type="password" value={secret} onChange={(e) => changed(setSecret)(e.target.value)} autoComplete="off" />
              </FormField>
            )}
          </div>
          {auth === 'basic' && <AppPasswordHelp />}
        </>
      )}
      {calendars && (
        <>
          <div className="connectors-grid">
            <FormField label="Agenda" htmlFor={`${uid}-g`}>
              <select id={`${uid}-g`} value={calendarId} onChange={(e) => setCalendarId(e.target.value)}>
                {calendars.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                    {c.writable ? '' : ' (lecture seule)'}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="Nom dans Project OS" htmlFor={`${uid}-l`}>
              <input id={`${uid}-l`} value={label} onChange={(e) => setLabel(e.target.value)} />
            </FormField>
          </div>
          {picked && !picked.writable && <p className="connectors-warning">Cet agenda est en lecture seule : Project OS lira ses changements, sans rien y écrire.</p>}
          <SettingsFields value={settings} onChange={setSettings} />
        </>
      )}
      <ErrorBanner error={error} />
      <div className="connectors-actions">
        {calendars ? (
          <Button variant="primary" disabled={busy || !calendarId || !label.trim() || !chosenProject || !valid(settings)} onClick={() => void submit()}>
            Relier cet agenda
          </Button>
        ) : (
          <Button variant="primary" disabled={busy || !ready} onClick={() => void search()}>
            {busy ? 'Recherche…' : 'Chercher les agendas'}
          </Button>
        )}
        <Button variant="ghost" onClick={onCancel}>
          Annuler
        </Button>
      </div>
    </section>
  );
}

export function AgendaEdit({ connection: c, onDone, onCancel }: { connection: AgendaConnection; onDone: () => void; onCancel: () => void }) {
  const uid = useId();
  const [label, setLabel] = useState(c.label);
  const [settings, setSettings] = useState<Settings>({ include: c.include, proposeNew: c.proposeNew, backDays: String(c.backDays), aheadDays: String(c.aheadDays) });
  const listAccounts = AGENDA_SOURCES.find((s) => s.provider === c.provider)?.accounts ?? null;
  const accounts = useQuery(() => listAccounts?.() ?? Promise.resolve([]), [c.provider], changesAccounts);
  const [account, setAccount] = useState(c.accountId ?? '');
  const others = (accounts.data ?? []).filter((a) => a.id !== c.accountId);
  const current = accounts.data?.find((a) => a.id === c.accountId)?.label ?? `${c.account?.label ?? 'Compte inconnu'} (${c.account?.removed ? 'retiré' : 'non connecté'})`;
  const { busy, error, run } = useRunner();
  return (
    <div data-agenda-settings>
      <FormField label="Nom dans Project OS" htmlFor={`${uid}-l`}>
        <input id={`${uid}-l`} value={label} onChange={(e) => setLabel(e.target.value)} />
      </FormField>
      {listAccounts && c.accountId && accounts.data && (
        <FormField label="Compte" htmlFor={`${uid}-c`} hint="Le compte choisi doit voir ce même agenda. Les liens avec le projet sont gardés.">
          <select id={`${uid}-c`} value={account} onChange={(e) => setAccount(e.target.value)}>
            <option value={c.accountId}>{current}</option>
            {others.map((a) => (
              <option key={a.id} value={a.id}>
                {a.label}
              </option>
            ))}
          </select>
        </FormField>
      )}
      <ErrorBanner error={accounts.error} />
      <SettingsFields value={settings} onChange={setSettings} />
      <ErrorBanner error={error} />
      <div className="connectors-actions">
        <Button
          variant="primary"
          disabled={busy || !label.trim() || !valid(settings)}
          onClick={() =>
            void run(async () => {
              await call('connectors.agendaUpdate', { id: c.id, rev: c.rev, label: label.trim(), ...sent(settings), ...(account && account !== c.accountId ? { accountId: account } : {}) });
              onDone();
            })
          }
        >
          Enregistrer
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          Annuler
        </Button>
      </div>
    </div>
  );
}
