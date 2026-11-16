/**
 * Section « Point de synchronisation de l'équipe » (UC-42, R-22 ; chantier K, missions 2 et 3) : adresse du point,
 * profil d'hébergement décrit par ses faits, jeton de ce poste (coffre du poste), essai de connexion ; mission 3 :
 * inscription de ce poste (nœud gardé dans le coffre), synchronisation, journal des opérations (« écrite localement, non
 * synchronisée », refusées, interrompues ; opérations reçues non appliquées) ; écrans C7 (d) point déménagé et (e) sortie
 * de ce poste (`PointMoveLeave`) ; tranche T1c de `sync-documents` : travail non retenu par l'équipe (dossier de
 * récupération, `RecoveryFolder`, D-SD-9 A). Rien n'est activé pour un espace individuel.
 */
import { useId, useState } from 'react';
import type { SyncHostingProfile } from '../../../core/contracts/api/sync';
import { ApiError, call, toApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Badge, Button, ErrorBanner, FormField, Spinner, formatDateTime } from '../../components/ui';
import { useToast } from '../../components/toast';
import { describeFiles, describeNotPlaced } from '../../../core/sync/files-summary';
import { CertificateField, certificateParam, displayPin, removePinParams } from './CertificateField';
import { ConflictsSection } from './ConflictsSection';
import { PointMoveLeave } from './PointMoveLeave';
import { RecoveryFolder } from './RecoveryFolder';
import { ContentProblems, HolderNotice, ReceivedDivergence } from './ReceivedDivergence';
import { plural } from '../../components/text';
import { useVaultChangeWatcher } from '../../api/vault-reload';
import { askConfirm } from '../../components/confirm-dialog';

const NODE_LABELS = {
  individual: 'espace individuel',
  unavailable: 'coffre du poste indisponible : inscription impossible',
  'not-registered': 'poste non inscrit au point',
  unreadable: 'coffre du poste verrouillé ou illisible : déverrouillez-le (bandeau du coffre) ; poste traité comme non inscrit en attendant (file conservée, non envoyée) ; s’il reste illisible, réinscrivez ce poste',
  registered: 'poste inscrit',
} as const;

const TOKEN_LABELS = {
  absent: 'aucun jeton sur ce poste',
  ok: 'jeton enregistré sur ce poste pour cette adresse',
  'other-address': 'jeton saisi pour une autre adresse : jamais envoyé, à ressaisir',
  unavailable: 'coffre du poste indisponible : aucun jeton ne peut être enregistré',
  unreadable: 'coffre du poste verrouillé ou illisible : déverrouillez-le (bandeau du coffre) ; s’il reste illisible, ressaisissez le jeton de ce poste puis réinscrivez ce poste',
} as const;

export function SyncPage() {
  const id = useId();
  const toast = useToast();
  const status = useQuery(() => call('sync.status'), []);
  const journal = useQuery(() => call('sync.journal', { limit: 100 }), []);
  // Coffre déverrouillé (ou verrouillé) pendant que la page est ouverte : l'état du jeton et du poste est relu (equipe-2).
  const veilleDuCoffre = useVaultChangeWatcher(() => {
    status.reload();
    journal.reload();
  });
  const [last, setLast] = useState<{ ok: boolean; message: string } | null>(null);
  const profiles = useQuery(() => call('sync.profiles'), [], () => false);
  const [url, setUrl] = useState<string | null>(null);
  const [profile, setProfile] = useState<SyncHostingProfile | null>(null);
  const [token, setToken] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const [test, setTest] = useState<{ ok: boolean; message: string } | null>(null);
  const [version, setVersion] = useState(0);
  const s = status.data;
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      status.reload();
      journal.reload();
      setVersion((v) => v + 1);
      return true;
    } catch (e) {
      setError(toApiError(e));
      return false;
    } finally {
      setBusy(false);
    }
  };
  const currentUrl = url ?? s?.point?.url ?? '';
  const currentProfile = profile ?? s?.point?.profile ?? 'poste';
  const facts = profiles.data?.find((p) => p.key === currentProfile);
  return (
    <div className="page sync">
      {veilleDuCoffre}
      <header className="page-header">
        <div>
          <h1>Point de synchronisation de l’équipe</h1>
          <p className="muted">
            Le même espace depuis plusieurs postes : un point de synchronisation installé là où l’équipe le décide (un poste, un serveur local ou un hébergement
            choisi). Aucun fournisseur, aucun abonnement imposé.
          </p>
        </div>
      </header>
      <ErrorBanner error={status.error ?? error} />
      {status.loading && !s && <Spinner />}
      {s && (
        <>
          <p>
            État : <Badge tone="warning">{s.statusLabel}</Badge>
          </p>
          {!s.available ? (
            <>
              <p className="banner banner-info" role="note">
                {s.reason}
              </p>
              {/* Après une sortie d'équipe, le travail non retenu gardé sur ce poste reste présenté (D-SD-9 A) ; rien en
                  mode individuel sans entrée. */}
              <RecoveryFolder version={version} onlyIfNotEmpty />
            </>
          ) : (
            <>
              <section className="card" aria-label="Adresse du point">
                <h2>Adresse du point</h2>
                {s.point && (
                  <p className="small muted">
                    {s.point.destination} — modifiée le {formatDateTime(s.point.updatedAt)} par {s.point.updatedBy}
                  </p>
                )}
                <FormField label="Adresse" htmlFor={`${id}-url`} hint="Adresse https du point (http seulement vers ce poste lui-même) : le jeton ne part jamais en clair.">
                  <input id={`${id}-url`} value={currentUrl} onChange={(e) => setUrl(e.target.value)} placeholder="https://serveur.exemple" />
                </FormField>
                <FormField label="Profil d’hébergement" htmlFor={`${id}-profile`}>
                  <select id={`${id}-profile`} value={currentProfile} onChange={(e) => setProfile(e.target.value as SyncHostingProfile)}>
                    {profiles.data?.map((p) => (
                      <option key={p.key} value={p.key}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </FormField>
                <CertificateField
                  id={`${id}-pin`}
                  value={pin}
                  onChange={setPin}
                  emptyMeans={s.point?.certificateSha256 ? 'Vide : l’empreinte déjà épinglée pour cette adresse est gardée.' : 'Vide : validation habituelle du certificat (autorité reconnue).'}
                />
                {s.point?.certificateSha256 && (
                  <p className="small" aria-label="Empreinte épinglée">
                    Empreinte épinglée pour cette adresse : <code>{displayPin(s.point.certificateSha256)}</code>{' '}
                    <Button
                      size="sm"
                      disabled={busy}
                      onClick={() => run(() => call('sync.configure', removePinParams(s.point!)))}
                    >
                      Retirer l’empreinte
                    </Button>
                  </p>
                )}
                {facts && (
                  <dl className="small" aria-label="Faits du profil">
                    <dt>Où sont les données</dt>
                    <dd>{facts.location}</dd>
                    <dt>Qui exploite</dt>
                    <dd>{facts.operator}</dd>
                    <dt>Sécurité</dt>
                    <dd>{facts.security}</dd>
                    <dt>Conservation</dt>
                    <dd>{facts.retention}</dd>
                  </dl>
                )}
                <div>
                  <Button
                    variant="primary"
                    disabled={busy || !currentUrl.trim() || !certificateParam(pin).ok}
                    onClick={async () => {
                      const p = certificateParam(pin);
                      if (!p.ok) return;
                      if (await run(() => call('sync.configure', { url: currentUrl.trim(), profile: currentProfile, ...(p.value ? { certificateSha256: p.value } : {}) }))) setPin('');
                    }}
                  >
                    Enregistrer l’adresse
                  </Button>
                  {s.point && (
                    <Button disabled={busy} onClick={() => run(() => call('sync.forget'))}>
                      Oublier l’adresse
                    </Button>
                  )}
                </div>
              </section>
              {s.point && (
                <section className="card" aria-label="Jeton de ce poste">
                  <h2>Jeton de ce poste</h2>
                  <p className="small">{TOKEN_LABELS[s.token]}. Le jeton reste dans le coffre de ce poste : jamais dans l’espace, la sauvegarde, l’export ni l’historique.</p>
                  {s.tokenExpiresAt ? (
                    <p className="small muted" data-testid="sync-token-expiry">
                      Échéance déclarée par le point : {formatDateTime(s.tokenExpiresAt)} — le jeton est renouvelé seul à la synchronisation.
                    </p>
                  ) : s.tokenNeverExpires ? (
                    <p className="small muted" data-testid="sync-token-expiry">
                      Ce jeton a été émis avant les jetons à durée de vie bornée : il sera remplacé seul au prochain échange. Le point le refusera après la date limite qu’il a fixée pour ces anciens jetons.
                    </p>
                  ) : null}
                  <HolderNotice node={s.node} />
                  <FormField label="Jeton" htmlFor={`${id}-token`}>
                    <input id={`${id}-token`} type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} />
                  </FormField>
                  <Button disabled={busy || token.length < 24 || s.token === 'unavailable'} onClick={async () => (await run(() => call('sync.setToken', { token }))) && setToken('')}>
                    Enregistrer le jeton
                  </Button>
                  <Button disabled={busy || s.token === 'absent'} onClick={() => run(() => call('sync.clearToken'))}>
                    Effacer le jeton
                  </Button>
                  <Button
                    disabled={busy}
                    onClick={async () => {
                      setTest(null);
                      try {
                        const r = await call('sync.test');
                        setTest(r);
                        if (r.ok) toast.success('Point joint');
                      } catch (e) {
                        setError(toApiError(e));
                      }
                    }}
                  >
                    Essayer la connexion
                  </Button>
                  {test && (
                    <p className={`banner ${test.ok ? 'banner-info' : 'banner-warning'}`} role="status">
                      {test.message}
                    </p>
                  )}
                </section>
              )}
              {s.point && (
                <section className="card" aria-label="Inscription et synchronisation">
                  <h2>Inscription et synchronisation</h2>
                  <p data-testid="sync-node-state">
                    {NODE_LABELS[s.node.state]}
                    {s.node.since ? ` depuis le ${formatDateTime(s.node.since)}` : ''}
                  </p>
                  {s.node.state !== 'registered' ? (
                    <Button disabled={busy || s.token !== 'ok' || s.node.state === 'unavailable'} onClick={() => run(() => call('sync.register'))}>
                      Inscrire ce poste
                    </Button>
                  ) : (
                    <>
                      <Button
                        variant="primary"
                        disabled={busy}
                        onClick={() =>
                          run(async () => {
                            const r = await call('sync.syncNow');
                            setLast(r);
                          })
                        }
                      >
                        Synchroniser maintenant
                      </Button>{' '}
                      <Button
                        disabled={busy || s.token !== 'ok'}
                        onClick={async () => {
                          // Réinscription (revue LK3-9) : nouveau nœud, jamais sans confirmation explicite.
                          if (!(await askConfirm({ title: 'Réinscrire ce poste ?', message: 'Réinscrire ce poste ? Le point lui attribuera un nouveau nœud ; les opérations en attente passeront « ancien nœud » et ne seront renvoyées que sur demande. Seul le titulaire du jeton de ce poste peut le réinscrire.', confirmLabel: 'Réinscrire ce poste', cancelLabel: 'Ne pas réinscrire' }))) return;
                          run(() => call('sync.register', { confirm: true }));
                        }}
                      >
                        Réinscrire ce poste…
                      </Button>
                    </>
                  )}
                  {s.clockOffsetMs !== null && Math.abs(s.clockOffsetMs) >= 60_000 && (
                    <p className={`banner ${s.clockOffsetMs > 5 * 60_000 ? 'banner-warning' : 'banner-info'}`} role="status" data-testid="sync-clock">
                      Horloge de ce poste {s.clockOffsetMs > 0 ? 'en avance' : 'en retard'} de {Math.round(Math.abs(s.clockOffsetMs) / 60_000)} min sur le point
                      {s.clockOffsetMs > 5 * 60_000 ? ' : les opérations saisies sont gardées « à envoyer » tant que l’horloge n’est pas corrigée.' : '.'}
                    </p>
                  )}
                  {last && (
                    <p className={`banner ${last.ok ? 'banner-info' : 'banner-warning'}`} role="status">
                      {last.message}
                    </p>
                  )}
                </section>
              )}
              {s.point && s.node.state === 'registered' && (
                <section className="card" aria-label="Fichiers" data-testid="sync-files">
                  <h2>Fichiers</h2>
                  {s.files && <NotPlacedNotice lines={describeNotPlaced(s.files)} />}
                  {s.files ? (
                    <>
                      <p className="small muted">Fichiers joints du dernier cycle, le {formatDateTime(s.files.at)}.</p>
                      <ul>
                        {describeFiles(s.files).map((line) => (
                          <li key={line}>{line}</li>
                        ))}
                      </ul>
                    </>
                  ) : (
                    <p className="small muted">Aucun cycle de synchronisation encore enregistré pour cet espace : les fichiers joints sont échangés à la prochaine synchronisation.</p>
                  )}
                </section>
              )}
              {s.available && <ConflictsSection run={run} busy={busy} version={version} />}
              {s.available && <RecoveryFolder version={version} />}
              <PointMoveLeave
                status={s}
                nodeLabel={(state) => NODE_LABELS[state]}
                onChanged={() => {
                  setUrl(null);
                  setProfile(null);
                  setLast(null);
                  status.reload();
                  journal.reload();
                  setVersion((v) => v + 1);
                }}
              />
              <section className="card" aria-label="Journal de ce poste">
                <h2>Journal de ce poste</h2>
                {journal.data && (
                  <>
                    <ReceivedDivergence failed={journal.data.received.failed} />
                    <ContentProblems contents={journal.data.contents} />
                    <p className="small muted">
                      {plural(journal.data.counts.applied, 'synchronisée', 'synchronisées')}, {journal.data.counts.pending} à envoyer, {plural(journal.data.counts.refused, 'refusée', 'refusées')},{' '}
                      {plural(journal.data.counts.local, 'écrite localement', 'écrites localement')}, {plural(journal.data.counts.interrupted, 'interrompue', 'interrompues')} ; {plural(journal.data.received.applied, 'reçue et appliquée', 'reçues et appliquées')}.
                    </p>
                    {journal.data.realigned && (
                      <p className="small muted">
                        Copie réalignée le {formatDateTime(journal.data.realigned.at)} sur la portée du compte : {plural(journal.data.realigned.removed, 'projet retiré', 'projets retirés')},{' '}
                        {plural(journal.data.realigned.added, 'ajouté', 'ajoutés')}
                        {journal.data.realigned.outOfScope ? ` ; ${plural(journal.data.realigned.outOfScope, 'écriture hors de votre portée gardée', 'écritures hors de votre portée gardées')} ici` : ''}.
                      </p>
                    )}
                    {journal.data.entries.length === 0 && journal.data.received.failed.length === 0 ? (
                      <p className="muted">Aucune opération à présenter.</p>
                    ) : (
                      <div className="table-wrap">
                        <table className="table" aria-label="Opérations de ce poste">
                          <thead>
                            <tr>
                              <th>Opération</th>
                              <th>Compte</th>
                              <th>État</th>
                              <th>Motif</th>
                              <th>Action</th>
                            </tr>
                          </thead>
                          <tbody>
                            {journal.data.entries.map((e) => (
                              <tr key={e.id}>
                                <td>
                                  {e.method}
                                  <div className="small muted">{formatDateTime(e.at)}</div>
                                </td>
                                <td>{e.accountName}</td>
                                <td>{e.stateLabel}</td>
                                <td className="small">{[e.reasonLabel, e.error?.message, e.originAt ? `heure d’origine : ${formatDateTime(e.originAt)}` : null].filter(Boolean).join(' — ')}</td>
                                <td>
                                  {e.resendable && s.node.state === 'registered' && (
                                    <Button
                                      size="sm"
                                      disabled={busy}
                                      onClick={() =>
                                        run(async () => {
                                          setLast(await call('sync.syncNow', { resend: [e.id] }));
                                        })
                                      }
                                    >
                                      Renvoyer
                                    </Button>
                                  )}
                                </td>
                              </tr>
                            ))}
                            {journal.data.received.failed.map((f) => (
                              <tr key={f.id}>
                                <td>{f.method}</td>
                                <td>{f.accountName}</td>
                                <td>reçue du point, non appliquée ici</td>
                                <td className="small">{f.error.message}</td>
                                <td />
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                    {journal.data.divergences.length > 0 && (
                      <div className="banner banner-warning" role="note" aria-label="Références différentes du point">
                        <strong>Références différentes du point</strong> (objets créés en parallèle hors ligne ; présentées, non corrigées : la
                        numérotation définitive par le point viendra avec la gestion des conflits) :
                        <ul className="small">
                          {journal.data.divergences.map((d) => (
                            <li key={`${d.opId}-${d.entityId}`}>
                              ici « {d.localRef ?? '—'} », au point « {d.pointRef} »
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </>
                )}
              </section>
              <p className="small muted" role="note" aria-label="Limites de la synchronisation">
                Limites : chaque poste reçoit le contenu synchronisé que son compte peut lire : tous les projets pour un compte sans limite, seulement
                ceux qui lui sont ouverts pour un compte limité à certains projets (projets, réunions, documents et pièces jointes) ; en équipe, l’audio,
                les transcriptions et leur conservation restent sur le poste qui a enregistré tant qu’ils ne sont pas partagés ; pour rejoindre une équipe,
                utilisez l’assistant « Rejoindre une équipe » de « Mise en place de l’équipe » ; les écrans du déménagement du point et de la sortie d’un
                poste n’ont été vérifiés que sous Linux.
              </p>
            </>
          )}
        </>
      )}
    </div>
  );
}

/**
 * Versions reçues non posées ou non vérifiées à leur place (D233-RECEPTION-SIGNAL) : un signal, jamais un refus. La première
 * ligne est en gras, les suivantes en liste ; rien quand rien n'est compté.
 */
function NotPlacedNotice({ lines }: { lines: string[] }) {
  if (lines.length === 0) return null;
  const [first, ...rest] = lines;
  return (
    <div className="banner banner-warning" role="note" aria-label="Versions reçues non posées ou non vérifiées">
      <strong>{first}</strong>
      {rest.length > 0 && (
        <ul className="small">
          {rest.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
