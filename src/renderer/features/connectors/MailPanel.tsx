/**
 * Section « Messagerie » de la page « Connecteurs » (mission 4 (b)) : comptes IMAP/SMTP d'un projet, mot de passe dans
 * le coffre du poste, test sans lecture ni envoi, lecture seule des derniers messages, message → proposition à valider,
 * envoi après aperçu exact et accord explicite, trace des envois (sans le texte).
 *
 * Aperçu et accord (CF-COURRIEL-SUITES, BAO-9-D4) : ceux de la boîte commune (`components/send-by-mail/ExactPreview.tsx`
 * et `consent.ts`), comme le panneau de réunion `features/mailsend/`. Un aperçu et un accord ne valent que pour une
 * saisie exacte et un compte ; toute saisie changée, tout envoi (réussi ou refusé) les
 * vide. L'aperçu et l'envoi partent par `call`. Les champs, le bouton « Voir le message exact » et le découpage des adresses (l'espace sépare
 * aussi) sont ceux de ce panneau.
 *
 * Mandat D-288, tranche envois (L2bis-A7) : réglage « Envoi seul » — une messagerie sans boîte à lire (relais SMTP de
 * l'organisation) ; l'identifiant peut rester vide pour un relais ouvert à ce poste (aucun mot de passe alors).
 */
import { MoreHelp } from '../../components/MoreHelp';
import { useEffect, useId, useRef, useState } from 'react';
import type { MailAccount, MailListing, MailSendTrace, ConnectorRemoteTest } from '../../../core/contracts/api/connectors';
import { openInvitations } from '../../../core/connectors/mail/invited';
import { mailNeedsSecret, sendOutcomeLabel } from '../../../core/connectors/send-choice';
import type { MethodDefinition } from '../../../core/contracts/method';
import { toIsoDate } from '../../../core/domain/dates';
import { findType, roleDate } from '../../../core/domain/method-model';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { afterInput, askPreview, attemptSend, consentOf, inputKeyOf, NOTHING, previewOf, withConsent, type SendInput, type SendState } from '../../components/send-by-mail/consent';
import { ExactPreview, sentNotice } from '../../components/send-by-mail/ExactPreview';
import { MAIL_LOGIN_LABELS, MAIL_LOGIN_SERVERS } from '../../../core/connectors/mail/login';
import { AccountHead, TestResult, type RareGesture } from './AccountSection';
import { FolderChoice } from './mail/FolderChoice';
import { LoginBadge, LoginFields, LoginPanel, loginReady, NO_LOGIN, usePendingRefresh, type LoginChoice } from './mail/MailLogin';
import { MessageFiles } from './mail/MessageFiles';
import '../../components/send-by-mail/send-by-mail.css';
import { plural } from '../../components/text';
import { Badge, Button, ErrorBanner, FormField, formatDateTime } from '../../components/ui';
import { useRunner } from '../../components/use-runner';

type Security = 'tls' | 'starttls' | 'none';
const SECURITY_WORDS: Record<Security, string> = { tls: 'TLS', starttls: 'STARTTLS', none: 'liaison non chiffrée' };

function NewAccount({ onDone, onCancel }: { onDone: () => void; onCancel: () => void }) {
  const uid = useId();
  const projects = useQuery(() => call('projects.list', { status: ['active'] }), []);
  const [projectId, setProjectId] = useState('');
  const [label, setLabel] = useState('');
  const [imapHost, setImapHost] = useState('');
  const [imapPort, setImapPort] = useState('993');
  const [imapSec, setImapSec] = useState<Security>('tls');
  const [username, setUsername] = useState('');
  const [mailbox, setMailbox] = useState('INBOX');
  const [withSmtp, setWithSmtp] = useState(false);
  // Envoi seul (tranche envois) : aucune boîte lue, le serveur d'envoi est exigé.
  const [sendOnly, setSendOnly] = useState(false);
  const smtpOn = sendOnly || withSmtp;
  const [smtpHost, setSmtpHost] = useState('');
  const [smtpPort, setSmtpPort] = useState('587');
  const [smtpSec, setSmtpSec] = useState<Security>('starttls');
  const [from, setFrom] = useState('');
  // D-588 : par un compte Google ou Microsoft, les serveurs sont connus et ne se saisissent pas.
  const [login, setLogin] = useState<LoginChoice>(NO_LOGIN);
  const known = login.provider ? MAIL_LOGIN_SERVERS[login.provider] : null;
  const { busy, error, run } = useRunner();
  const chosenProject = projectId || projects.data?.[0]?.id || '';
  const submit = () =>
    run(async () => {
      await call('connectors.mailCreate', {
        projectId: chosenProject,
        label: label.trim(),
        ...(sendOnly ? {} : { imap: { ...(known?.imap ?? { host: imapHost.trim(), port: Number(imapPort), security: imapSec }), username: username.trim(), mailbox: mailbox.trim() } }),
        ...(smtpOn ? { smtp: { ...(known?.smtp ?? { host: smtpHost.trim(), port: Number(smtpPort), security: smtpSec }), username: username.trim(), from: from.trim() || (known ? username.trim() : '') } } : {}),
        ...(login.provider ? { login: { provider: login.provider, clientId: login.clientId.trim(), ...(login.provider === 'microsoft' ? { tenant: login.tenant.trim() } : {}) } } : {}),
      });
      onDone();
    });
  const security = (id: string, v: Security, set: (s: Security) => void) => (
    <select id={id} value={v} onChange={(e) => set(e.target.value as Security)}>
      <option value="tls">TLS</option>
      <option value="starttls">STARTTLS</option>
      <option value="none">Aucune (ce poste seulement)</option>
    </select>
  );
  return (
    <section className="connectors-card" aria-labelledby={`${uid}-t`}>
      <h3 id={`${uid}-t`}>Nouveau compte de messagerie</h3>
      <div className="connectors-grid">
        <FormField label="Projet" htmlFor={`${uid}-p`}>
          <select id={`${uid}-p`} value={chosenProject} onChange={(e) => setProjectId(e.target.value)}>
            {(projects.data ?? []).map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </FormField>
        <FormField label="Nom du compte" htmlFor={`${uid}-l`}>
          <input id={`${uid}-l`} value={label} onChange={(e) => setLabel(e.target.value)} />
        </FormField>
      </div>
      <label className="connectors-check">
        <input type="checkbox" checked={sendOnly} onChange={(e) => setSendOnly(e.target.checked)} /> Envoi seul (relais de l’organisation, sans boîte à lire)
      </label>
      <LoginFields value={login} onChange={setLogin} />
      <div className="connectors-grid">
        {!sendOnly && !known && (
          <>
            <FormField label="Serveur IMAP" htmlFor={`${uid}-ih`}>
              <input id={`${uid}-ih`} value={imapHost} onChange={(e) => setImapHost(e.target.value)} placeholder="imap.exemple.fr" />
            </FormField>
            <FormField label="Port IMAP" htmlFor={`${uid}-ip`}>
              <input id={`${uid}-ip`} type="number" value={imapPort} onChange={(e) => setImapPort(e.target.value)} />
            </FormField>
            <FormField label="Sécurité IMAP" htmlFor={`${uid}-is`}>
              {security(`${uid}-is`, imapSec, setImapSec)}
            </FormField>
          </>
        )}
        <FormField
          label={known ? 'Adresse de la boîte' : 'Identifiant'}
          htmlFor={`${uid}-u`}
          hint={
            known
              ? 'La connexion se fait après la création, dans votre navigateur. Pour une boîte partagée, saisissez son adresse.'
              : sendOnly
                ? 'Laissez vide si le relais n’en demande pas (relais ouvert à ce poste). Sinon, le mot de passe se saisit après la création ; il reste dans le coffre du poste.'
                : 'Le mot de passe (d’application) se saisit après la création ; il reste dans le coffre du poste.'
          }
        >
          <input id={`${uid}-u`} value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="off" />
        </FormField>
        {!sendOnly && (
          <FormField label="Boîte lue" htmlFor={`${uid}-m`} hint="Lecture seule : rien n’est marqué lu, déplacé ni supprimé.">
            <input id={`${uid}-m`} value={mailbox} onChange={(e) => setMailbox(e.target.value)} />
          </FormField>
        )}
      </div>
      {!sendOnly && (
        <label className="connectors-check">
          <input type="checkbox" checked={withSmtp} onChange={(e) => setWithSmtp(e.target.checked)} /> Envoi de messages (SMTP), chaque envoi confirmé
        </label>
      )}
      {smtpOn && (
        <div className="connectors-grid">
          {!known && (
            <>
              <FormField label="Serveur SMTP" htmlFor={`${uid}-sh`}>
                <input id={`${uid}-sh`} value={smtpHost} onChange={(e) => setSmtpHost(e.target.value)} placeholder="smtp.exemple.fr" />
              </FormField>
              <FormField label="Port SMTP" htmlFor={`${uid}-sp`}>
                <input id={`${uid}-sp`} type="number" value={smtpPort} onChange={(e) => setSmtpPort(e.target.value)} />
              </FormField>
              <FormField label="Sécurité SMTP" htmlFor={`${uid}-ss`}>
                {security(`${uid}-ss`, smtpSec, setSmtpSec)}
              </FormField>
            </>
          )}
          <FormField label="Adresse d’expéditeur" htmlFor={`${uid}-f`}>
            <input id={`${uid}-f`} value={from} onChange={(e) => setFrom(e.target.value)} placeholder="nom@exemple.fr" />
          </FormField>
        </div>
      )}
      <ErrorBanner error={error} />
      <div className="connectors-actions">
        <Button variant="primary" disabled={busy || !label.trim() || (known ? !username.trim() : sendOnly ? !smtpHost.trim() || !from.trim() : !imapHost.trim()) || !loginReady(login) || !chosenProject} onClick={() => void submit()}>
          Créer le compte
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          Annuler
        </Button>
      </div>
    </section>
  );
}

/** Réunions citées par leur titre ; au-delà, leur nombre. */
const NAMED = 3;

/**
 * Retrait d'un compte (connecteurs-11), avec la confirmation employée pour un canal. Ce qui s'en sert encore est dit avant : les
 * réunions à venir, ou sans date, dont des invités ont une invitation partie par ce compte. `sends` : `undefined` tant que les
 * envois ne sont pas lus, `null` s'ils n'ont pas pu l'être.
 */
function RemoveAccount({ a, method, sends, onRemoved, onKeep }: { a: MailAccount; method: MethodDefinition | undefined; sends: readonly MailSendTrace[] | null | undefined; onRemoved: () => void; onKeep: () => void }) {
  const { busy, error, run } = useRunner();
  const ids = openInvitations(sends ?? []).map((x) => x.meetingId);
  const read = useQuery(() => (ids.length ? call('items.list', { projectId: a.projectId, ids }) : Promise.resolve([])), [a.projectId, ids.join()]);
  const today = toIsoDate(new Date());
  const used = (read.data ?? []).filter((m) => ids.includes(m.id) && (roleDate(method && findType(method, m.typeKey), m.fields, 'date') ?? today) >= today).map((m) => m.title);
  const unread = sends === null || read.failed;
  const more = used.length - NAMED;
  return (
    <div role="group" aria-label={`Retirer « ${a.label} »`} data-mail-remove>
      <p className="small">
        {a.login ? 'La connexion au compte sera effacée de ce poste.' : a.hasSecret ? 'Son mot de passe sera effacé du coffre de ce poste.' : 'Ce poste n’a pas de mot de passe utilisable pour ce compte.'}{' '}
        {a.smtp ? 'Le projet ne pourra plus envoyer par ce compte.' : 'Ses messages ne pourront plus être lus ici.'}
        {sends?.length ? ` La trace de ses envois (${sends.length}) reste.` : ''}
      </p>
      {used.length > 0 && (
        <p className="small" data-mail-remove-used>
          <strong>Des réunions s’en servent</strong> : {used.slice(0, NAMED).map((t) => `« ${t} »`).join(', ')}
          {more > 0 ? ` et ${plural(more, 'autre', 'autres')}` : ''}. Après le retrait, vous ne pourrez plus annuler leurs invitations ni lire les réponses.
        </p>
      )}
      {unread && <p className="small">Les réunions qui s’en servent n’ont pas pu être lues.</p>}
      <ErrorBanner error={error} />
      <div className="connectors-actions">
        <Button
          variant="danger"
          size="sm"
          disabled={busy || (!unread && (sends === undefined || read.data === undefined))}
          onClick={() =>
            void run(async () => {
              await call('connectors.mailArchive', { id: a.id, rev: a.rev });
              onRemoved();
            })
          }
        >
          Retirer le compte
        </Button>
        <Button size="sm" disabled={busy} onClick={onKeep}>
          Garder
        </Button>
      </div>
    </div>
  );
}

function AccountCard({ a, onChanged }: { a: MailAccount; onChanged: () => void }) {
  const uid = useId();
  const project = useQuery(() => call('projects.get', { id: a.projectId }), [a.projectId]);
  const actionTypes = (project.data?.method.definition.objectTypes ?? []).filter((t) => t.traits.includes('action'));
  const documentTypes = (project.data?.method.definition.objectTypes ?? []).filter((t) => t.traits.includes('document')).map((t) => ({ key: t.key, label: t.label }));
  const sends = useQuery(() => call('connectors.mailSends', { id: a.id }), [a.id], (n) => n.some((x) => x.entityKind === 'mail_account'));
  const [removing, setRemoving] = useState(false);
  const [secret, setSecret] = useState('');
  // Connexion par un compte Google ou Microsoft (D-588) : secret d'application facultatif, puis les deux gestes de l'en-tête.
  const [appSecret, setAppSecret] = useState('');
  const [choosingFolder, setChoosingFolder] = useState(false);
  const login = a.login ?? null;
  usePendingRefresh(login?.state ?? 'connected', onChanged);
  const [test, setTest] = useState<ConnectorRemoteTest | null>(null);
  const [listing, setListing] = useState<MailListing | null>(null);
  const [withText, setWithText] = useState(true);
  const [to, setTo] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  // Aperçu et accord de la boîte commune (`consent.ts`).
  const [state, setState] = useState<SendState>(NOTHING);
  const [notice, setNotice] = useState<string | null>(null);
  const { busy, error, run } = useRunner();
  // Découpage des adresses de ce panneau : la virgule, le point-virgule et l'espace séparent.
  const what: SendInput = { kind: 'smtp', input: { id: a.id, to: to.split(/[,;\s]+/).filter(Boolean), subject, body } };
  const currentWhat = useRef(what);
  currentWhat.current = what;
  const inputKey = inputKeyOf(what);
  const preview = previewOf(state, inputKey);
  const consent = consentOf(state, inputKey);
  // Toute saisie changée (destinataires, objet, texte) vide l'aperçu et l'accord, pour de bon.
  useEffect(() => setState((s) => afterInput(s, inputKey)), [inputKey]);
  const requestPreview = () =>
    run(async () => {
      setState(NOTHING);
      const asked = currentWhat.current;
      const next = await askPreview(inputKeyOf(asked), asked);
      // La saisie a pu changer pendant l'attente : l'aperçu d'une autre saisie n'est pas gardé.
      setState(afterInput(next, inputKeyOf(currentWhat.current)));
    });
  const send = () =>
    run(async () => {
      const attempt = await attemptSend(state, inputKey, what);
      setState(attempt.state);
      if (attempt.error) throw attempt.error;
      if (!attempt.sent) return;
      setNotice(sentNotice(attempt.sent));
      sends.reload();
    });
  const connect = () =>
    run(async () => {
      await call('connectors.mailConnect', { id: a.id, ...(appSecret.trim() ? { appSecret: appSecret.trim() } : {}) });
      setAppSecret('');
      onChanged();
    });
  const disconnect = () =>
    run(async () => {
      await call('connectors.mailDisconnect', { id: a.id });
      onChanged();
    });
  // Compte Google ou Microsoft pas encore connecté : rien à tester ni à lire, seul « Se connecter » est montré.
  const unreachable = !!login && !a.hasSecret;
  // Courriel de test (D-1022) : à l'adresse d'expédition du compte, dès que la messagerie peut envoyer.
  const sendable = !!a.smtp && (a.hasSecret || !mailNeedsSecret(a));
  const sendTest = () =>
    run(async () => {
      setNotice(null);
      const sent = await call('connectors.mailTestSend', { id: a.id });
      sends.reload();
      setNotice(`Courriel de test envoyé à ${sent.recipients.join(', ')}. Vérifiez qu’il arrive dans votre boîte.`);
    });
  const rare: RareGesture[] = a.archivedAt
    ? []
    : [
        ...(a.imap && a.hasSecret ? [{ label: 'Changer de dossier…', onSelect: () => setChoosingFolder(true) }] : []),
        ...(login?.state === 'connected' ? [{ label: 'Se déconnecter', onSelect: () => void disconnect() }] : []),
      ];
  const badge = a.archivedAt ? (
    <Badge tone="neutral">Retiré</Badge>
  ) : login ? (
    <span data-mail-login={login.state}>
      <LoginBadge state={login.state} />
    </span>
  ) : a.hasSecret ? (
    <Badge tone="success">Mot de passe enregistré</Badge>
  ) : mailNeedsSecret(a) ? (
    <Badge tone="warning">Mot de passe à saisir</Badge>
  ) : (
    <Badge tone="neutral">Sans identification</Badge>
  );
  return (
    <li className="connectors-account" data-mail-account={a.label}>
      <AccountHead name={a.label} state={badge} busy={busy} rare={rare}>
        {!a.archivedAt && (
          <>
            {login && login.state !== 'connected' && (
              <Button size="sm" disabled={busy} onClick={() => void connect()}>
                {login.state === 'pending' ? 'Recommencer la connexion' : `Se connecter avec ${MAIL_LOGIN_LABELS[login.provider]}`}
              </Button>
            )}
            {login?.state === 'pending' && (
              <Button size="sm" disabled={busy} onClick={() => void disconnect()}>
                Annuler la connexion
              </Button>
            )}
            {!unreachable && (
              <Button size="sm" disabled={busy} onClick={() => void run(async () => setTest(await call('connectors.mailTest', { id: a.id })))}>
                Tester
              </Button>
            )}
            {sendable && (
              <Button size="sm" disabled={busy} onClick={() => void sendTest()}>
                M’envoyer un courriel de test
              </Button>
            )}
            {a.imap && !unreachable && (
              <Button size="sm" disabled={busy} onClick={() => void run(async () => setListing(await call('connectors.mailMessages', { id: a.id })))}>
                Lire les derniers messages
              </Button>
            )}
          </>
        )}
      </AccountHead>
      <p className="muted small" data-mail-kind={a.imap ? 'boite' : 'envoi-seul'}>
        {project.data?.project.name ?? '…'} —{' '}
        {a.imap
          ? `IMAP ${a.imap.host}:${a.imap.port} (${SECURITY_WORDS[a.imap.security]}), boîte « ${a.imap.mailbox} » en lecture seule${a.smtp ? ` ; envoi par ${a.smtp.host}:${a.smtp.port} (${SECURITY_WORDS[a.smtp.security]}) depuis ${a.smtp.from}` : ' ; pas d’envoi'}`
          : `envoi seul par ${a.smtp?.host ?? ''}:${a.smtp?.port ?? ''} (${SECURITY_WORDS[a.smtp?.security ?? 'tls']}) depuis ${a.smtp?.from ?? ''} ; aucune boîte lue`}
      </p>
      {!a.archivedAt && (
        <>
          {login && <LoginPanel login={login} appSecret={appSecret} onAppSecret={setAppSecret} />}
          {/* Relais ouvert à ce poste, sans identifiant (tranche envois) : aucun mot de passe à saisir. */}
          {mailNeedsSecret(a) && !login && (
            <div className="connectors-entry">
              <FormField label="Mot de passe (d’application)" htmlFor={`${uid}-s`}>
                <input id={`${uid}-s`} type="password" value={secret} onChange={(e) => setSecret(e.target.value)} autoComplete="off" />
              </FormField>
              <Button
                disabled={busy || !secret}
                onClick={() =>
                  void run(async () => {
                    await call('connectors.mailSetSecret', { id: a.id, secret });
                    setSecret('');
                    onChanged();
                  })
                }
              >
                Enregistrer dans le coffre
              </Button>
            </div>
          )}
          {choosingFolder && a.imap && a.hasSecret && <FolderChoice account={a} onChanged={onChanged} onClose={() => setChoosingFolder(false)} />}
          {test && <TestResult test={test} mark="mail" />}
          {sendable && sends.data && !sends.data.some((x) => x.outcome === 'sent') && !notice && <p className="muted small">Rien n’est encore parti de cette messagerie. Envoyez-vous un courriel de test pour vérifier l’envoi.</p>}
          {notice && (
            <p role="status" className="small">
              {notice}
            </p>
          )}
          {listing && listing.messages.length > 0 && !!actionTypes[0]?.roles?.description && (
            <label className="checkbox-row small">
              <input type="checkbox" checked={withText} onChange={(e) => setWithText(e.target.checked)} /> Reprendre le texte du courriel dans la description de l’action proposée
            </label>
          )}
          {listing && (
            <table className="table connectors-rows" aria-label={`Messages de « ${listing.mailbox} »`}>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>De</th>
                  <th>Objet et début du texte</th>
                  <th>
                    <span className="sr-only">Gestes</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {listing.messages.map((m) => (
                  <tr key={m.key} data-mail-message={m.subject}>
                    <td>{m.date ? formatDateTime(m.date) : '—'}</td>
                    <td>{m.from}</td>
                    <td>
                      <strong>{m.subject || '(sans objet)'}</strong>
                      <div className="muted small">{m.snippet}</div>
                      <MessageFiles accountId={a.id} messageKey={m.key} types={documentTypes} />
                    </td>
                    <td>
                      {m.proposalId ? (
                        <Badge tone="neutral">Déjà proposé</Badge>
                      ) : (
                        <Button
                          disabled={busy || !actionTypes.length}
                          onClick={() =>
                            void run(async () => {
                              await call('connectors.mailPropose', { id: a.id, key: m.key, targetTypeKey: actionTypes[0]!.key, withText });
                              setNotice(`« ${m.subject || '(sans objet)'} » proposé comme ${actionTypes[0]!.label.toLowerCase()} : à valider dans la rubrique « Propositions » du projet.`);
                              setListing(await call('connectors.mailMessages', { id: a.id }));
                            })
                          }
                        >
                          Proposer une action
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {a.smtp && (
            <fieldset className="connectors-fieldset">
              <legend>Envoyer un message</legend>
              <FormField label="Destinataires" htmlFor={`${uid}-to`} hint="Adresses séparées par des virgules.">
                <input id={`${uid}-to`} value={to} onChange={(e) => setTo(e.target.value)} />
              </FormField>
              <FormField label="Objet" htmlFor={`${uid}-subj`}>
                <input id={`${uid}-subj`} value={subject} onChange={(e) => setSubject(e.target.value)} />
              </FormField>
              <FormField label="Texte" htmlFor={`${uid}-body`}>
                <textarea id={`${uid}-body`} rows={5} value={body} onChange={(e) => setBody(e.target.value)} />
              </FormField>
              <div className="connectors-actions">
                <Button disabled={busy || !to.trim() || !subject.trim() || !body.trim()} onClick={() => void requestPreview()}>
                  Voir le message exact
                </Button>
              </div>
              {preview && <ExactPreview preview={preview} consent={consent} busy={busy} onConsent={(checked) => setState((st) => withConsent(st, inputKey, checked))} onSend={() => void send()} />}
            </fieldset>
          )}
          <ErrorBanner error={error} />
          {removing ? (
            <RemoveAccount a={a} method={project.data?.method.definition} sends={sends.failed ? null : sends.data} onRemoved={onChanged} onKeep={() => setRemoving(false)} />
          ) : (
            <div className="connectors-actions">
              <Button size="sm" onClick={() => setRemoving(true)}>
                Retirer…
              </Button>
            </div>
          )}
        </>
      )}
      {(sends.data ?? []).length > 0 && (
        <details>
          <summary>Envois ({sends.data!.length})</summary>
          <ul className="connectors-lines small">
            {sends.data!.map((s) => (
              <li key={s.id}>
                {formatDateTime(s.at)} par {s.by} — {s.cancel ? 'annulation ' : ''}« {s.subject} » à {s.recipients.join(', ')}{s.attachment ? `, pièce jointe ${s.attachment.fileName}` : ''} — {sendOutcomeLabel(s)}
              </li>
            ))}
          </ul>
        </details>
      )}
    </li>
  );
}

/**
 * Audit de simplicité (S4, D-450) : le compte se crée depuis « Nouvelle connexion », en tête de la page (genre
 * « Compte de messagerie ») ; la région ne s'affiche que s'il existe un compte ou pendant la création.
 */
export function MailPanel({ creating, onCreatingChange }: { creating: boolean; onCreatingChange: (creating: boolean) => void }) {
  const uid = useId();
  const accounts = useQuery(() => call('connectors.mailAccounts'), [], (n) => n.some((x) => x.entityKind === 'mail_account' || x.entityKind === 'project'));
  if (!creating && !accounts.error && (accounts.data ?? []).length === 0) return null;
  const active = (accounts.data ?? []).filter((a) => !a.archivedAt);
  const removed = (accounts.data ?? []).filter((a) => a.archivedAt);
  const cards = (list: readonly MailAccount[]) => (
    <ul className="connectors-accounts">
      {list.map((a) => (
        <AccountCard key={`${a.id}-${a.rev}-${a.hasSecret}`} a={a} onChanged={() => accounts.reload()} />
      ))}
    </ul>
  );
  const setCreating = onCreatingChange;
  return (
    <section className="connectors-region" aria-labelledby={`${uid}-title`}>
      <h2 id={`${uid}-title`}>Messagerie</h2>
      <MoreHelp lead="Un message reçu devient une proposition à valider ; chaque envoi est montré puis confirmé.">
        <p>
          La boîte est ouverte en lecture seule. Utilisez « Tester » avant le premier envoi. Aucun texte de message n’est conservé, hors d’une proposition.
        </p>
      </MoreHelp>
      {creating && (
        <NewAccount
          onDone={() => {
            setCreating(false);
            accounts.reload();
          }}
          onCancel={() => setCreating(false)}
        />
      )}
      <ErrorBanner error={accounts.error} />
      {cards(active)}
      {/* Un compte retiré ne sert plus ; la trace de ses envois se lit encore. */}
      {removed.length > 0 && (
        <details>
          <summary>Comptes retirés ({removed.length})</summary>
          {cards(removed)}
        </details>
      )}
    </section>
  );
}
