/**
 * Section « Messagerie » de la page « Connecteurs » (mission 4 (b)) : comptes IMAP/SMTP d'un projet, mot de passe dans
 * le coffre du poste, test sans lecture ni envoi, lecture seule des derniers messages, message → proposition à valider,
 * envoi après aperçu exact et accord explicite, trace des envois (sans le texte).
 *
 * Aperçu et accord (CF-COURRIEL-SUITES, BAO-9-D4) : ceux de la boîte commune (`components/send-by-mail/ExactPreview.tsx`
 * et `consent.ts`), comme le panneau de réunion `features/mailsend/`. Un aperçu et un accord ne valent que pour une
 * saisie exacte et un compte ; toute saisie changée, tout avis sur les comptes ou les droits, tout envoi (réussi ou
 * refusé) les vide. L'aperçu et l'envoi partent par `callFor`, épinglés au compte du poste lu (`access.status`, lecture
 * sans trace) à l'instant où l'aperçu est demandé : si le compte du poste change avant l'envoi, le noyau refuse sans
 * rien lire ni écrire. Les champs, le bouton « Voir le message exact » et le découpage des adresses (l'espace sépare
 * aussi) sont ceux de ce panneau.
 *
 * Tranche CF-E0 (fiche `connecteurs-familles` v11) : bandeau d'équipe en tête du panneau — comptes de messagerie et
 * propositions créés ici restent sur ce poste.
 *
 * Mandat D-288, tranche envois (L2bis-A7) : réglage « Envoi seul » — une messagerie sans boîte à lire (relais SMTP de
 * l'organisation) ; l'identifiant peut rester vide pour un relais ouvert à ce poste (aucun mot de passe alors).
 */
import { useEffect, useId, useRef, useState } from 'react';
import type { MailAccount, MailListing, ConnectorRemoteTest } from '../../../core/contracts/api/connectors';
import { mailNeedsSecret } from '../../../core/connectors/send-choice';
import { accountOfStatus, call, onAppEvent, toApiError, type AccountPin, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { afterInput, afterNotices, askPreview, attemptSend, consentOf, inputKeyOf, NOTHING, previewOf, withConsent, type SendInput, type SendState } from '../../components/send-by-mail/consent';
import { ExactPreview, sentNotice } from '../../components/send-by-mail/ExactPreview';
import '../../components/send-by-mail/send-by-mail.css';
import { Badge, Button, EmptyState, ErrorBanner, FormField, formatDateTime } from '../../components/ui';
import { TeamNotice } from './TeamNotice';

type Security = 'tls' | 'starttls' | 'none';

function useRun(): [boolean, ApiError | null, (fn: () => Promise<void>) => Promise<void>] {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusy(false);
    }
  };
  return [busy, error, run];
}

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
  const [busy, error, run] = useRun();
  const chosenProject = projectId || projects.data?.[0]?.id || '';
  const submit = () =>
    run(async () => {
      await call('connectors.mailCreate', {
        projectId: chosenProject,
        label: label.trim(),
        ...(sendOnly ? {} : { imap: { host: imapHost.trim(), port: Number(imapPort), security: imapSec, username: username.trim(), mailbox: mailbox.trim() } }),
        ...(smtpOn ? { smtp: { host: smtpHost.trim(), port: Number(smtpPort), security: smtpSec, username: username.trim(), from: from.trim() } } : {}),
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
    <section className="card connectors-mail-new" aria-labelledby={`${uid}-t`}>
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
      <div className="connectors-grid">
        {!sendOnly && (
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
          label="Identifiant"
          htmlFor={`${uid}-u`}
          hint={
            sendOnly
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
          <FormField label="Serveur SMTP" htmlFor={`${uid}-sh`}>
            <input id={`${uid}-sh`} value={smtpHost} onChange={(e) => setSmtpHost(e.target.value)} placeholder="smtp.exemple.fr" />
          </FormField>
          <FormField label="Port SMTP" htmlFor={`${uid}-sp`}>
            <input id={`${uid}-sp`} type="number" value={smtpPort} onChange={(e) => setSmtpPort(e.target.value)} />
          </FormField>
          <FormField label="Sécurité SMTP" htmlFor={`${uid}-ss`}>
            {security(`${uid}-ss`, smtpSec, setSmtpSec)}
          </FormField>
          <FormField label="Adresse d’expéditeur" htmlFor={`${uid}-f`}>
            <input id={`${uid}-f`} value={from} onChange={(e) => setFrom(e.target.value)} placeholder="nom@exemple.fr" />
          </FormField>
        </div>
      )}
      <ErrorBanner error={error} />
      <div className="connectors-actions">
        <Button variant="primary" disabled={busy || !label.trim() || (sendOnly ? !smtpHost.trim() || !from.trim() : !imapHost.trim()) || !chosenProject} onClick={() => void submit()}>
          Créer le compte
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          Annuler
        </Button>
      </div>
    </section>
  );
}

function AccountCard({ a, onChanged }: { a: MailAccount; onChanged: () => void }) {
  const uid = useId();
  const project = useQuery(() => call('projects.get', { id: a.projectId }), [a.projectId]);
  const actionTypes = (project.data?.method.definition.objectTypes ?? []).filter((t) => t.traits.includes('action'));
  const sends = useQuery(() => call('connectors.mailSends', { id: a.id }), [a.id], (n) => n.some((x) => x.entityKind === 'mail_account'));
  const [secret, setSecret] = useState('');
  const [test, setTest] = useState<ConnectorRemoteTest | null>(null);
  const [listing, setListing] = useState<MailListing | null>(null);
  const [to, setTo] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  // Aperçu et accord de la boîte commune (`consent.ts`) ; `pin` : compte du poste lu quand l'aperçu a été demandé.
  const [state, setState] = useState<SendState>(NOTHING);
  const [pin, setPin] = useState<AccountPin>(undefined);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, error, run] = useRun();
  // Découpage des adresses de ce panneau : la virgule, le point-virgule et l'espace séparent.
  const what: SendInput = { kind: 'smtp', input: { id: a.id, to: to.split(/[,;\s]+/).filter(Boolean), subject, body } };
  const currentWhat = useRef(what);
  currentWhat.current = what;
  const inputKey = inputKeyOf(pin, what);
  const preview = previewOf(state, inputKey);
  const consent = consentOf(state, inputKey);
  // Toute saisie changée (destinataires, objet, texte) vide l'aperçu et l'accord, pour de bon.
  useEffect(() => setState((s) => afterInput(s, inputKey)), [inputKey]);
  // Tout avis sur les comptes ou les droits (`access.*`) vide l'aperçu et l'accord.
  useEffect(() => onAppEvent('data.changed', (notices) => setState((s) => afterNotices(s, notices))), []);
  const requestPreview = () =>
    run(async () => {
      setState(NOTHING);
      // Compte du poste à cet instant (lecture sans trace) : l'aperçu puis l'envoi lui sont épinglés.
      const account = accountOfStatus(await call('access.status'));
      const asked = currentWhat.current;
      const next = await askPreview(account, inputKeyOf(account, asked), asked);
      setPin(account);
      // La saisie a pu changer pendant l'attente : l'aperçu d'une autre saisie n'est pas gardé.
      setState(afterInput(next, inputKeyOf(account, currentWhat.current)));
    });
  const send = () =>
    run(async () => {
      const attempt = await attemptSend(state, pin, inputKey, what);
      setState(attempt.state);
      if (attempt.error) throw attempt.error;
      if (!attempt.sent) return;
      setNotice(sentNotice(attempt.sent));
      sends.reload();
    });
  return (
    <li className="card connectors-mail-account" data-mail-account={a.label}>
      <h3>
        {a.label}{' '}
        {a.archivedAt ? (
          <Badge tone="neutral">Retiré</Badge>
        ) : a.hasSecret ? (
          <Badge tone="success">Mot de passe enregistré</Badge>
        ) : mailNeedsSecret(a) ? (
          <Badge tone="warning">Mot de passe à saisir</Badge>
        ) : (
          <Badge tone="neutral">Sans identification</Badge>
        )}
      </h3>
      <p className="muted small" data-mail-kind={a.imap ? 'boite' : 'envoi-seul'}>
        {project.data?.project.name ?? '…'} —{' '}
        {a.imap
          ? `IMAP ${a.imap.host}:${a.imap.port} (${a.imap.security}), boîte « ${a.imap.mailbox} » en lecture seule${a.smtp ? ` ; envoi par ${a.smtp.host}:${a.smtp.port} (${a.smtp.security}) depuis ${a.smtp.from}` : ' ; pas d’envoi'}`
          : `envoi seul par ${a.smtp?.host ?? ''}:${a.smtp?.port ?? ''} (${a.smtp?.security ?? ''}) depuis ${a.smtp?.from ?? ''} ; aucune boîte lue`}
      </p>
      {!a.archivedAt && (
        <>
          <div className="providers-row">
            {/* Relais ouvert à ce poste, sans identifiant (tranche envois) : aucun mot de passe à saisir. */}
            {mailNeedsSecret(a) && (
              <>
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
              </>
            )}
            <Button disabled={busy} onClick={() => void run(async () => setTest(await call('connectors.mailTest', { id: a.id })))}>
              Tester
            </Button>
            {a.imap && (
              <Button disabled={busy} onClick={() => void run(async () => setListing(await call('connectors.mailMessages', { id: a.id })))}>
                Lire les derniers messages
              </Button>
            )}
          </div>
          {test && (
            <ul className="small" aria-label="Résultat du test">
              {test.steps.map((s) => (
                <li key={s.label} data-mail-test={s.ok ? 'oui' : 'non'}>
                  {s.label} : {s.detail}
                </li>
              ))}
            </ul>
          )}
          {notice && (
            <p role="status" className="small">
              {notice}
            </p>
          )}
          {listing && (
            <table className="table" aria-label={`Messages de « ${listing.mailbox} »`}>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>De</th>
                  <th>Objet et début du texte</th>
                  <th />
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
                    </td>
                    <td>
                      {m.proposalId ? (
                        <Badge tone="neutral">Déjà proposé</Badge>
                      ) : (
                        <Button
                          disabled={busy || !actionTypes.length}
                          onClick={() =>
                            void run(async () => {
                              await call('connectors.mailPropose', { id: a.id, key: m.key, targetTypeKey: actionTypes[0]!.key });
                              setNotice(`« ${m.subject} » proposé comme ${actionTypes[0]!.label.toLowerCase()} : à valider dans l’onglet « Propositions » du projet.`);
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
              <Button disabled={busy || !to.trim() || !subject.trim() || !body.trim()} onClick={() => void requestPreview()}>
                Voir le message exact
              </Button>
              {preview && <ExactPreview preview={preview} consent={consent} busy={busy} onConsent={(checked) => setState((st) => withConsent(st, inputKey, checked))} onSend={() => void send()} />}
            </fieldset>
          )}
          <ErrorBanner error={error} />
        </>
      )}
      {(sends.data ?? []).length > 0 && (
        <details>
          <summary>Envois ({sends.data!.length})</summary>
          <ul className="small">
            {sends.data!.map((s) => (
              <li key={s.id}>
                {formatDateTime(s.at)} par {s.by} — « {s.subject} » à {s.recipients.join(', ')}{s.attachment ? `, pièce jointe ${s.attachment.fileName}` : ''} — {s.outcome === 'sent' ? 'envoyé' : `échec : ${s.error ?? ''}`}
              </li>
            ))}
          </ul>
        </details>
      )}
    </li>
  );
}

export function MailPanel() {
  const uid = useId();
  const [creating, setCreating] = useState(false);
  const accounts = useQuery(() => call('connectors.mailAccounts'), [], (n) => n.some((x) => x.entityKind === 'mail_account'));
  return (
    <section className="connectors-mail" aria-labelledby={`${uid}-title`}>
      <header className="connectors-mail-header">
        <h2 id={`${uid}-title`}>Messagerie</h2>
        <Button onClick={() => setCreating(true)}>Nouveau compte de messagerie</Button>
      </header>
      <TeamNotice genre="mail" place="mail" />
      <p className="muted small">
        IMAP en lecture seule et SMTP (testés sur serveur simulé ; compatibilité avec votre serveur à vérifier par le test). Un message devient une proposition à
        valider ; chaque envoi est montré puis confirmé. Aucun texte de message n’est conservé, hors d’une proposition.
      </p>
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
      {accounts.data && accounts.data.length === 0 && !creating && <EmptyState title="Aucun compte de messagerie">Ajoutez un compte pour lire une boîte et proposer des actions.</EmptyState>}
      <ul className="connectors-mail-accounts">
        {(accounts.data ?? []).map((a) => (
          <AccountCard key={`${a.id}-${a.rev}-${a.hasSecret}`} a={a} onChanged={() => accounts.reload()} />
        ))}
      </ul>
    </section>
  );
}
