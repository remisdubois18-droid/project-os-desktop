/**
 * Section « Outlook et Microsoft 365 » de la page « Connecteurs » (chantier CONN-M365 ; UC-39) : comptes de ce poste,
 * liste de ce que le service informatique doit déclarer, connexion (adresse d'autorisation **montrée avant** d'être
 * ouverte, à copier si le navigateur n'a pas pu être ouvert), test, déconnexion, et relevé de l'agenda d'une période
 * proposé comme réunions d'un projet — rien n'entre dans le projet sans l'accord de la personne. Relevé : événements
 * privés, personnels ou confidentiels écartés par défaut (et dits) ; date et heure montrées ; **aucune ligne retenue
 * d'office**, la personne coche celles qui concernent le projet, puis accepte (relance 1, constat I1).
 *
 * Aucun jeton ne passe par cet écran : l'API n'en rend jamais.
 */
import { MoreHelp } from '../../../components/MoreHelp';
import { useEffect, useId, useState } from 'react';
import type { ConnectorAnalysis, ConnectorRemoteTest, M365Account, M365AgendaEntry, M365AgendaReading, SyncChoices } from '../../../../core/contracts/api/connectors';
import { m365Requirements } from '../../../../core/connectors/microsoft/config';
import { agendaWhen } from '../../../../core/connectors/microsoft/events';
import { toIsoDate } from '../../../../core/domain/dates';
import { call } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { exceptProjectContent } from '../../../api/refresh';
import { Badge, Button, ErrorBanner, FormField, formatDateTime } from '../../../components/ui';
import { plural } from '../../../components/text';
import { MicrosoftDocuments } from './MicrosoftDocuments';
import { MicrosoftPlanner } from './MicrosoftPlanner';
import { M365_STATE_LABELS, M365_STATE_TONES } from './shared';
import { useRunner } from '../../../components/use-runner';

const SENSITIVITY_LABELS: Record<M365AgendaEntry['sensitivity'], string> = { normal: 'normal', personal: 'personnel', private: 'privé', confidential: 'confidentiel' };

/** Ce que le service informatique déclare dans Microsoft Entra pour les usages cochés. */
export function Requirements({ uses }: { uses: { invitation: boolean; mail: boolean; files?: boolean; planner?: boolean; agenda?: boolean } }) {
  const r = m365Requirements(uses);
  return (
    <div className="small" aria-label="À déclarer par le service informatique" data-m365-requirements>
      <p>
        <strong>À faire déclarer par le service informatique de l’organisation</strong> (Microsoft Entra, inscription d’une application) :
      </p>
      <ul>
        <li>Plateforme : {r.platform}</li>
        <li>
          Adresse de retour (URI de redirection) : <code>{r.redirectUri}</code>
        </li>
        <li>Comptes pris en charge : {r.accountTypes}</li>
        <li>
          Permissions déléguées de Microsoft Graph :
          <ul>
            {r.permissions.map((p) => (
              <li key={p.scope}>
                <code>{p.scope}</code> — {p.purpose}
              </li>
            ))}
          </ul>
        </li>
        <li>À communiquer en retour : {r.toProvide.join(' ; ')}</li>
      </ul>
      {r.notes.map((n) => (
        <p key={n} className="muted">
          {n}
        </p>
      ))}
    </div>
  );
}

function NewAccount({ onDone, onCancel }: { onDone: () => void; onCancel: () => void }) {
  const uid = useId();
  const [label, setLabel] = useState('');
  const [clientId, setClientId] = useState('');
  const [tenant, setTenant] = useState('');
  const [invitation, setInvitation] = useState(true);
  const [mail, setMail] = useState(true);
  const [files, setFiles] = useState(false);
  const [planner, setPlanner] = useState(false);
  const [agenda, setAgenda] = useState(false);
  const [authority, setAuthority] = useState('');
  const [graph, setGraph] = useState('');
  const { busy, error, run } = useRunner();
  const submit = () =>
    run(async () => {
      await call('connectors.m365Create', {
        label: label.trim(),
        clientId: clientId.trim(),
        tenant: tenant.trim(),
        uses: { invitation, mail, files, planner, agenda },
        ...(authority.trim() ? { authority: authority.trim() } : {}),
        ...(graph.trim() ? { graph: graph.trim() } : {}),
      });
      onDone();
    });
  return (
    <fieldset className="connectors-fieldset">
      <legend>Nouveau compte Microsoft 365</legend>
      <FormField label="Nom du compte" htmlFor={`${uid}-label`} required>
        <input id={`${uid}-label`} value={label} onChange={(e) => setLabel(e.target.value)} />
      </FormField>
      <FormField label="Identifiant d’application (client)" htmlFor={`${uid}-client`} required hint="Communiqué par le service informatique. Project OS n’en fournit aucun.">
        <input id={`${uid}-client`} value={clientId} onChange={(e) => setClientId(e.target.value)} placeholder="00000000-0000-0000-0000-000000000000" />
      </FormField>
      <FormField label="Annuaire (locataire)" htmlFor={`${uid}-tenant`} required hint="Identifiant ou nom de domaine de l’annuaire de l’organisation.">
        <input id={`${uid}-tenant`} value={tenant} onChange={(e) => setTenant(e.target.value)} />
      </FormField>
      <p className="hint">La lecture de l’agenda est toujours demandée. Cochez seulement ce dont vous avez besoin : chaque usage ajoute une permission.</p>
      <label className="connectors-check">
        <input type="checkbox" checked={invitation} onChange={(e) => setInvitation(e.target.checked)} /> Inviter à une réunion par Outlook
      </label>
      <label className="connectors-check">
        <input type="checkbox" checked={mail} onChange={(e) => setMail(e.target.checked)} /> Envoyer un courriel depuis mon compte
      </label>
      <label className="connectors-check">
        <input type="checkbox" checked={files} onChange={(e) => setFiles(e.target.checked)} /> Documents OneDrive et SharePoint (déposer un document du projet, reprendre un fichier)
      </label>
      <label className="connectors-check">
        <input type="checkbox" checked={planner} onChange={(e) => setPlanner(e.target.checked)} /> Tâches Planner (les proposer comme actions d’un projet)
      </label>
      <label className="connectors-check">
        <input type="checkbox" checked={agenda} onChange={(e) => setAgenda(e.target.checked)} /> Agenda dans les deux sens (échanger les dates d’un projet avec un agenda)
      </label>
      <details>
        <summary>Adresses (nuage national ou souverain)</summary>
        <FormField label="Adresse de connexion" htmlFor={`${uid}-authority`} hint="Vide : https://login.microsoftonline.com">
          <input id={`${uid}-authority`} value={authority} onChange={(e) => setAuthority(e.target.value)} />
        </FormField>
        <FormField label="Adresse de Microsoft Graph" htmlFor={`${uid}-graph`} hint="Vide : https://graph.microsoft.com">
          <input id={`${uid}-graph`} value={graph} onChange={(e) => setGraph(e.target.value)} />
        </FormField>
      </details>
      <Requirements uses={{ invitation, mail, files, planner, agenda }} />
      <ErrorBanner error={error} />
      <div className="connectors-actions">
        <Button variant="primary" disabled={busy || !label.trim() || !clientId.trim() || !tenant.trim()} onClick={() => void submit()}>
          Créer le compte
        </Button>
        <Button disabled={busy} onClick={onCancel}>
          Annuler
        </Button>
      </div>
    </fieldset>
  );
}

function Agenda({ account }: { account: M365Account }) {
  const uid = useId();
  const projects = useQuery(() => call('projects.list', { status: ['active'] }), []);
  // DATA-N13 : date du jour du poste (et non en heure universelle, décalée d'un jour entre minuit et 1 ou 2 h à Paris).
  const today = toIsoDate(new Date());
  const [projectId, setProjectId] = useState('');
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [filePath, setFilePath] = useState('');
  const [includeSensitive, setIncludeSensitive] = useState(false);
  const [reading, setReading] = useState<M365AgendaReading | null>(null);
  // Choix ligne à ligne et analyse qui leur correspond (son empreinte ne vaut qu'avec eux).
  const [choices, setChoices] = useState<SyncChoices>({});
  const [analysis, setAnalysis] = useState<ConnectorAnalysis | null>(null);
  const [consent, setConsent] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const { busy, error, run } = useRunner();
  const chosen = projectId || projects.data?.[0]?.id || '';
  const reset = () => {
    setReading(null);
    setAnalysis(null);
    setChoices({});
    setConsent(false);
    setNotice(null);
  };
  const choose = () =>
    run(async () => {
      const path = await call('shell.chooseSaveFile', { title: 'Relevé de l’agenda Outlook', defaultPath: 'agenda-outlook.ics', filters: [{ name: 'Agenda iCalendar', extensions: ['ics'] }] });
      if (path) {
        setFilePath(path);
        reset();
      }
    });
  const read = () =>
    run(async () => {
      reset();
      const r = await call('connectors.m365Agenda', { id: account.id, projectId: chosen, from, to, filePath, ...(includeSensitive ? { includeSensitive: true } : {}) });
      setReading(r);
      // Rien n'est retenu d'office : le relevé rend chaque événement nouveau « ne pas ajouter ».
      setChoices(r.choices);
      setAnalysis(r.analysis);
    });
  /** Retenir ou laisser une ligne : l'accord tombe, l'analyse est refaite avec les nouveaux choix. */
  const keep = (rowId: string, kept: boolean) =>
    run(async () => {
      if (!reading) return;
      const previous = choices;
      const next: SyncChoices = { ...choices, rows: { ...choices.rows, [rowId]: kept ? 'create' : 'skip' } };
      setConsent(false);
      // La case suit le geste tout de suite ; si l'analyse échoue, le choix précédent est rétabli (les choix montrés
      // et l'analyse, dont l'empreinte ne vaut qu'avec eux, restent toujours d'accord).
      setChoices(next);
      try {
        setAnalysis(await call('connectors.analyse', { id: reading.connectionId, choices: next }));
      } catch (e) {
        setChoices(previous);
        throw e;
      }
    });
  const apply = () =>
    run(async () => {
      if (!reading || !analysis) return;
      const sync = await call('connectors.apply', { id: reading.connectionId, fingerprint: analysis.fingerprint, choices });
      setNotice(`${plural(sync.counts.toProject, 'réunion ajoutée ou mise à jour', 'réunions ajoutées ou mises à jour')} dans le projet.`);
      setReading(null);
      setAnalysis(null);
      setChoices({});
      setConsent(false);
    });
  const toProject = analysis?.counts.toProject ?? 0;
  const whenOf = new Map((reading?.entries ?? []).filter((e) => e.rowId).map((e) => [e.rowId!, e]));
  return (
    <fieldset className="connectors-fieldset" data-m365-agenda={account.id}>
      <legend>Proposer des réunions de mon agenda à un projet</legend>
      <FormField label="Projet" htmlFor={`${uid}-project`}>
        <select id={`${uid}-project`} value={chosen} onChange={(e) => { setProjectId(e.target.value); reset(); }}>
          {(projects.data ?? []).map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </FormField>
      <FormField label="Du" htmlFor={`${uid}-from`}>
        <input id={`${uid}-from`} type="date" value={from} onChange={(e) => { setFrom(e.target.value); reset(); }} />
      </FormField>
      <FormField label="Au" htmlFor={`${uid}-to`} hint="Dates comprises ; 366 jours au plus.">
        <input id={`${uid}-to`} type="date" value={to} onChange={(e) => { setTo(e.target.value); reset(); }} />
      </FormField>
      <label className="connectors-check">
        <input type="checkbox" checked={includeSensitive} onChange={(e) => { setIncludeSensitive(e.target.checked); reset(); }} /> Lire aussi mes événements privés, personnels ou confidentiels
      </label>
      <p className="hint">
        Par défaut, les événements marqués « privé », « personnel » ou « confidentiel » dans Outlook sont écartés : ils ne sont ni enregistrés dans le relevé ni montrés ici. Le relevé est enregistré dans un fichier d’agenda (.ics) que vous choisissez, hors de l’Espace de travail. Aucun événement n’entre dans le projet sans que vous l’ayez retenu, ligne par ligne, puis accepté.
      </p>
      <div className="connectors-actions">
        <Button disabled={busy} onClick={() => void choose()}>
          Choisir le fichier du relevé…
        </Button>
        <span className="small">{filePath || 'Aucun fichier choisi.'}</span>
      </div>
      <div className="connectors-actions">
        <Button disabled={busy || !chosen || !filePath || !from || !to} onClick={() => void read()}>
          Lire mon agenda
        </Button>
      </div>
      {reading && analysis && (
        <div aria-label="Réunions lues dans l’agenda" data-m365-reading>
          <p className="small">
            {plural(reading.events, 'événement lu', 'événements lus')} du {reading.from} au {reading.to} (heures en {reading.timeZone}).
            {reading.skipped > 0 ? ` ${plural(reading.skipped, 'événement illisible ignoré', 'événements illisibles ignorés')}.` : ''}
          </p>
          {reading.withheld > 0 && (
            <p className="small" role="status" data-m365-withheld>
              {plural(reading.withheld, 'événement privé, personnel ou confidentiel écarté', 'événements privés, personnels ou confidentiels écartés')} : ni enregistré dans le relevé, ni montré ici.
            </p>
          )}
          {reading.alreadyInProject > 0 && (
            <p className="small" role="status" data-m365-linked>
              {plural(reading.alreadyInProject, 'événement non reproposé', 'événements non reproposés')} : créé par une invitation envoyée depuis une réunion de ce projet (pas de doublon).
            </p>
          )}
          {[...reading.problems, ...analysis.problems, ...analysis.warnings].map((p) => (
            <p key={p} className="small" role="status">
              {p}
            </p>
          ))}
          <table className="table" aria-label="Réunions proposées">
            <thead>
              <tr>
                <th>Retenir</th>
                <th>Date et heure</th>
                <th>Événement</th>
                <th>Ce qui sera fait</th>
              </tr>
            </thead>
            <tbody>
              {analysis.rows.map((row) => {
                const entry = whenOf.get(row.id);
                const choosable = row.allowed.includes('create') && row.allowed.includes('skip');
                return (
                  <tr key={row.id}>
                    <td>
                      {choosable ? (
                        <input type="checkbox" aria-label={`Retenir « ${row.title} »`} disabled={busy} checked={(choices.rows?.[row.id] ?? row.decision) === 'create'} onChange={(e) => void keep(row.id, e.target.checked)} />
                      ) : (
                        '—'
                      )}
                    </td>
                    <td>{entry ? agendaWhen(entry) : '—'}</td>
                    <td>
                      {row.title}
                      {entry && entry.sensitivity !== 'normal' ? ` (${SENSITIVITY_LABELS[entry.sensitivity]})` : ''}
                    </td>
                    <td>
                      {row.status === 'create' ? 'Nouvelle réunion' : row.status === 'update' ? 'Réunion déjà dans le projet : mise à jour' : row.status === 'unchanged' ? 'Déjà dans le projet, inchangée' : row.status === 'skip' ? 'Non retenu (rien n’est fait)' : row.status === 'signal' ? 'Signalé (rien n’est fait)' : row.status === 'error' ? `Erreur : ${row.errors.join(' ')}` : 'Rien'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {toProject > 0 && analysis.problems.length === 0 ? (
            <>
              <label className="connectors-check">
                <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /> J’accepte que {plural(toProject, 'réunion soit ajoutée ou mise à jour', 'réunions soient ajoutées ou mises à jour')} dans ce projet.
              </label>
              <Button variant="primary" disabled={busy || !consent} onClick={() => void apply()}>
                Ajouter au projet
              </Button>
            </>
          ) : (
            <p className="small">Rien n’est retenu pour l’instant : cochez les événements à ajouter au projet.</p>
          )}
        </div>
      )}
      {notice && (
        <p role="status" className="small">
          {notice}
        </p>
      )}
      <ErrorBanner error={error} />
    </fieldset>
  );
}

function AccountCard({ account, onChange }: { account: M365Account; onChange: () => void }) {
  const [test, setTest] = useState<ConnectorRemoteTest | null>(null);
  const { busy, error, run } = useRunner();
  const pending = account.pending;
  // Connexion en cours : l'état est relu jusqu'au retour du navigateur (ou l'échéance).
  useEffect(() => {
    if (account.state !== 'pending') return undefined;
    const timer = window.setInterval(onChange, 1500);
    return () => window.clearInterval(timer);
  }, [account.state, onChange]);
  return (
    <li className="card" data-m365-account={account.label}>
      <h3>
        {account.label} <Badge tone={M365_STATE_TONES[account.state]}>{M365_STATE_LABELS[account.state]}</Badge>
      </h3>
      <p className="small">
        {account.username ? `${account.displayName ? `${account.displayName} — ` : ''}${account.username}` : 'Aucun compte connecté pour l’instant.'}
      </p>
      <p className="small muted">
        Application {account.clientId}, annuaire {account.tenant}. Permissions demandées : {account.scopes.join(', ')}. Créé le {formatDateTime(account.createdAt)} par {account.createdBy}.
      </p>
      {account.state === 'locked' && <p role="status">Le coffre des secrets de ce poste est verrouillé : déverrouillez-le pour utiliser ce compte.</p>}
      {account.state === 'reconnect' && <p role="status">La connexion n’est plus valable sur ce poste : reconnectez le compte. Rien n’est lu ni envoyé d’ici là.</p>}
      {account.lastError && (
        <p role="alert" className="small">
          Dernière connexion non aboutie : {account.lastError}
        </p>
      )}
      {pending && (
        <div aria-label="Connexion en cours" data-m365-pending>
          <p className="small">
            {pending.opened
              ? 'Votre navigateur a été ouvert sur la page de connexion de Microsoft. Terminez-y la connexion : cette page se met à jour toute seule.'
              : 'Ouvrez l’adresse ci-dessous dans votre navigateur (copiez-la), terminez-y la connexion, puis revenez ici.'}{' '}
            Vérifiez qu’elle commence bien par <code>{account.authority}</code>. Valable jusqu’à {formatDateTime(pending.expiresAt)}.
          </p>
          <textarea readOnly rows={4} value={pending.authorizationUrl} aria-label="Adresse de connexion à ouvrir dans le navigateur" onFocus={(e) => e.currentTarget.select()} />
          <p className="small muted">Le retour se fait sur ce poste seulement ({pending.redirectUri}). Votre mot de passe n’est jamais saisi dans Project OS.</p>
        </div>
      )}
      {!account.mine && <p role="status">Ce compte a été relié sous un autre profil ({account.createdBy}). Pour vous en servir, retirez-le, puis reliez-le à nouveau.</p>}
      <div className="connectors-actions">
        {account.mine && account.state !== 'connected' && (
          <Button variant="primary" disabled={busy} onClick={() => void run(async () => { await call('connectors.m365Connect', { id: account.id }); onChange(); })}>
            {account.state === 'pending' ? 'Recommencer la connexion' : 'Se connecter'}
          </Button>
        )}
        {account.mine && account.state === 'connected' && (
          <Button disabled={busy} onClick={() => void run(async () => setTest(await call('connectors.m365Test', { id: account.id })))}>
            Tester
          </Button>
        )}
        {account.state !== 'disconnected' && (
          <Button disabled={busy} onClick={() => void run(async () => { await call('connectors.m365Disconnect', { id: account.id }); setTest(null); onChange(); })}>
            {account.state === 'pending' ? 'Annuler la connexion' : 'Déconnecter'}
          </Button>
        )}
        <Button disabled={busy} onClick={() => void run(async () => { await call('connectors.m365Archive', { id: account.id, rev: account.rev }); onChange(); })}>
          Retirer le compte
        </Button>
      </div>
      <p className="small muted">
        Déconnecter efface les jetons de ce poste. Pour retirer aussi l’autorisation donnée à l’application du côté de Microsoft, adressez-vous au service informatique ou à la page de votre compte Microsoft.
      </p>
      {test && (
        <ul className="small" aria-label="Résultat du test">
          {test.steps.map((s) => (
            <li key={s.label} data-m365-test={s.ok ? 'oui' : 'non'}>
              {s.label} : {s.detail}
            </li>
          ))}
        </ul>
      )}
      <ErrorBanner error={error} />
      {account.mine && account.state === 'connected' && <Agenda account={account} />}
      {account.mine && account.state === 'connected' && account.uses.files && <MicrosoftDocuments account={account} />}
      {account.mine && account.state === 'connected' && account.uses.planner && <MicrosoftPlanner account={account} />}
    </li>
  );
}

/**
 * Audit de simplicité (S4, D-450) : le compte se crée depuis « Nouvelle connexion », en tête de la page (genre
 * « Compte Microsoft 365 ») ; la région ne s'affiche que s'il existe un compte ou pendant la création.
 */
export function MicrosoftPanel({ creating, onCreatingChange }: { creating: boolean; onCreatingChange: (creating: boolean) => void }) {
  const accounts = useQuery(() => call('connectors.m365Accounts'), [], exceptProjectContent);
  if (!creating && !accounts.error && (accounts.data ?? []).length === 0) return null;
  return (
    <section aria-label="Outlook et Microsoft 365" data-m365-panel>
      <h2>Outlook et Microsoft 365</h2>
      <MoreHelp lead="Agenda, Teams, courriel, OneDrive et Planner, toujours après un aperçu et votre accord.">
        <p>
          Lire votre agenda Outlook pour proposer des réunions à un projet, inviter à une réunion (Teams compris) et envoyer un courriel depuis votre compte, déposer un document dans OneDrive ou SharePoint, reprendre des tâches Planner — toujours après un aperçu exact et votre accord. Les jetons de connexion restent dans le coffre de ce poste ; ce compte n’est pas partagé avec l’équipe.
        </p>
      </MoreHelp>
      <p className="hint">Il faut un identifiant d’application déclaré par le service informatique de votre organisation.</p>
      <ErrorBanner error={accounts.error} />
      <ul>
        {(accounts.data ?? []).map((a) => (
          <AccountCard key={a.id} account={a} onChange={accounts.reload} />
        ))}
      </ul>
      {creating && <NewAccount onDone={() => { onCreatingChange(false); accounts.reload(); }} onCancel={() => onCreatingChange(false)} />}
    </section>
  );
}
