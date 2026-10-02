/**
 * Écrans C7 (d) et (e) (ADR-K10, LIV-20261002-0940-K) : suivre le point déménagé à une nouvelle adresse (même identité,
 * jeton et nœud conservés), et faire quitter l'équipe à ce poste (confirmation qui dit les conséquences). Chaque section
 * n'est utilisable qu'avec le droit exigé par l'API (`sync.movePoint`, `sync.leave`, lus dans l'aperçu des permissions
 * du compte courant) ; sinon un refus explicite. L'API garde toujours la même règle.
 */
import { useEffect, useId, useRef, useState } from 'react';
import type { SyncHostingProfile, SyncStatus } from '../../../core/contracts/api/sync';
import { ApiError, call, toApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button, ErrorBanner, FormField, Modal } from '../../components/ui';
import { CertificateField, certificateParam } from './CertificateField';

/** Attente pendant la lecture de l'identité du point (revue MC30-K-5) ; zone `role="status"` toujours montée. */
export function MoveProgress({ busy }: { busy: boolean }) {
  return (
    <p className="small muted" role="status" data-testid="sync-move-progress">
      {busy ? 'Vérification de l’adresse… (lecture de l’identité du point, jusqu’à 10 s)' : ''}
    </p>
  );
}

/** Aperçu des permissions en cours de lecture ou illisible : dit, jamais une section muette (revue MC30-K-5). */
export function RightsState({ error }: { error: ApiError | null }) {
  return error ? (
    <ErrorBanner error={error} title="Permissions de ce compte illisibles : action indisponible" />
  ) : (
    <p className="small muted">Lecture des permissions de ce compte…</p>
  );
}

interface Props {
  status: SyncStatus;
  /** Libellé de l'état du nœud de ce poste (même texte que la section « Inscription et synchronisation »). */
  nodeLabel: (state: SyncStatus['node']['state']) => string;
  /** Après un changement : relire l'état et le journal de la page. */
  onChanged: () => void;
}

export function PointMoveLeave({ status, nodeLabel, onChanged }: Props) {
  const id = useId();
  const rights = useQuery(() => call('access.myPermissions', {}), []);
  const profiles = useQuery(() => call('sync.profiles'), [], () => false);
  const [url, setUrl] = useState('');
  const [profile, setProfile] = useState<SyncHostingProfile | ''>('');
  const [pin, setPin] = useState('');
  const [dropPin, setDropPin] = useState(false);
  const [busy, setBusy] = useState(false);
  const [moveError, setMoveError] = useState<ApiError | null>(null);
  const [moved, setMoved] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [leaveError, setLeaveError] = useState<ApiError | null>(null);
  const [left, setLeft] = useState<{ message: string; status: SyncStatus } | null>(null);
  const leftRef = useRef<HTMLDivElement>(null);
  // Revue MC30-K-5 : après la sortie, le bouton d'ouverture disparaît ; le focus va au résultat.
  useEffect(() => {
    if (left) leftRef.current?.focus();
  }, [left]);

  /** Droit du compte courant pour une méthode (aperçu des permissions, toujours permis). */
  const right = (method: 'sync.movePoint' | 'sync.leave') => {
    const c = rights.data?.capabilities.find((x) => x.method === method);
    return { allowed: c?.decision === 'always' || c?.decision === 'granted', label: c?.label ?? method };
  };
  const rightsState = <RightsState error={rights.error} />;
  const refusal = (label: string) => (
    <p className="banner banner-info" role="note">
      Réservé aux comptes qui ont la permission « {label} » : le compte utilisé ici ne l’a pas. Demandez-la à un administrateur de l’équipe.
    </p>
  );

  const move = async () => {
    setBusy(true);
    setMoveError(null);
    setMoved(null);
    try {
      const p = certificateParam(pin);
      if (!p.ok) return;
      // Empreinte : celle saisie ; sinon retirée sur demande (MC35-K-E8) ; sinon celle déjà épinglée (champ absent).
      const certificate = p.value !== undefined ? { certificateSha256: p.value } : dropPin ? { certificateSha256: null } : {};
      const r = await call('sync.movePoint', { url: url.trim(), ...(profile ? { profile } : {}), ...certificate });
      setMoved(`Adresse changée : ${r.point?.url ?? url.trim()}. Même point (identité vérifiée sans jeton) : file d’envoi conservée ; jeton et nœud de ce poste, s’il en a, reliés à la nouvelle adresse, sans réinscription.`);
      setUrl('');
      setPin('');
      setDropPin(false);
      onChanged();
    } catch (e) {
      setMoveError(toApiError(e));
    } finally {
      setBusy(false);
    }
  };

  const leave = async () => {
    setBusy(true);
    setLeaveError(null);
    try {
      const r = await call('sync.leave', { confirm: true });
      setLeft(r);
      setConfirming(false);
      onChanged();
    } catch (e) {
      setLeaveError(toApiError(e));
      setConfirming(false);
    } finally {
      setBusy(false);
    }
  };

  const moveRight = right('sync.movePoint');
  const leaveRight = right('sync.leave');
  return (
    <>
      {status.point && (
        <section className="card" aria-label="Point déménagé">
          <h2>Point déménagé à une nouvelle adresse</h2>
          {!rights.data ? (
            rightsState
          ) : !moveRight.allowed ? (
            refusal(moveRight.label)
          ) : (
            <>
              <p className="small">
                Le point de l’équipe a changé d’adresse (nouveau serveur, nouveau nom) : ce poste le suit sans réinscription. Avant tout envoi du jeton, l’identité
                du point est lue à la nouvelle adresse ; si c’est un autre point, rien n’est changé.
              </p>
              <p className="banner banner-warning" role="note" aria-label="Limite de la vérification">
                Vérifiez l’adresse avant de valider : sans empreinte épinglée, l’identité du point est publique. Elle protège d’une erreur d’adresse, pas d’un
                serveur hostile qui la recopierait ; la protection reste l’adresse saisie par un administrateur, puis le chiffrement HTTPS. Avec une empreinte,
                l’identité est lue sur la connexion épinglée : un serveur sans le certificat du point est refusé.
              </p>
              <FormField label="Nouvelle adresse du point" htmlFor={`${id}-move-url`} hint="Adresse https du point (http seulement vers ce poste lui-même).">
                <input id={`${id}-move-url`} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://nouveau-serveur.exemple" />
              </FormField>
              <FormField label="Profil d’hébergement à la nouvelle adresse" htmlFor={`${id}-move-profile`}>
                <select id={`${id}-move-profile`} value={profile} onChange={(e) => setProfile(e.target.value as SyncHostingProfile | '')}>
                  <option value="">inchangé</option>
                  {profiles.data?.map((p) => (
                    <option key={p.key} value={p.key}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </FormField>
              <CertificateField
                id={`${id}-move-pin`}
                value={pin}
                onChange={setPin}
                emptyMeans={status.point.certificateSha256 ? 'Vide : l’empreinte déjà épinglée est attendue à la nouvelle adresse.' : 'Vide : validation habituelle du certificat.'}
              />
              {status.point.certificateSha256 && !pin.trim() && (
                <label className="small">
                  <input type="checkbox" checked={dropPin} onChange={(e) => setDropPin(e.target.checked)} /> Aucune empreinte à la nouvelle adresse (épinglage
                  retiré ; validation habituelle du certificat)
                </label>
              )}
              <Button disabled={busy || !url.trim() || !certificateParam(pin).ok} onClick={move}>
                Suivre le point à cette adresse
              </Button>
              <MoveProgress busy={busy && !confirming} />
              <ErrorBanner error={moveError} title="Déménagement refusé" />
              {moveError && /identité différente/.test(moveError.message) && (
                <p className="small" data-testid="sync-move-join-hint">
                  Pour rejoindre ce point : assistant « Rejoindre une équipe » (section « Mise en place de l’équipe », ou accueil sans espace ouvert).
                </p>
              )}
              <div role="status">
                {moved && (
                  <p className="banner banner-info" data-testid="sync-move-result">
                    {moved}
                  </p>
                )}
              </div>
            </>
          )}
        </section>
      )}
      {(status.point || left) && (
        <section className="card" aria-label="Sortie de ce poste">
          <h2>Sortie de ce poste de l’équipe</h2>
          <div role="status">
            {left && (
              <div className="banner banner-info" data-testid="sync-leave-result" tabIndex={-1} ref={leftRef}>
                <p>{left.message}</p>
              <p className="small">
                État de ce poste : {nodeLabel(left.status.node.state)} ; {left.status.point ? `adresse ${left.status.point.url}` : 'aucune adresse de point'}. Les
                opérations non envoyées restent au journal ci-dessous. Retour au mode individuel possible dans « Membres et rôles ».
                </p>
              </div>
            )}
          </div>
          {left ? null : !rights.data ? (
            rightsState
          ) : !leaveRight.allowed ? (
            refusal(leaveRight.label)
          ) : (
            <>
              <p className="small">Ce poste cesse de se synchroniser avec le point de l’équipe. Les données de l’espace restent sur ce poste.</p>
              <Button variant="danger" disabled={busy} onClick={() => setConfirming(true)}>
                Faire quitter l’équipe à ce poste…
              </Button>
              <ErrorBanner error={leaveError} title="Sortie refusée" />
            </>
          )}
        </section>
      )}
      {confirming && (
        <Modal
          title="Faire quitter l’équipe à ce poste ?"
          onClose={() => setConfirming(false)}
          footer={
            <>
              <Button onClick={() => setConfirming(false)}>Annuler</Button>
              <Button variant="danger" disabled={busy} onClick={leave}>
                Quitter l’équipe
              </Button>
            </>
          }
        >
          <p>Conséquences :</p>
          <ul aria-label="Conséquences de la sortie">
            <li>le nœud de ce poste est détaché au point (si le point répond ; sinon son administrateur peut révoquer le jeton) ;</li>
            <li>le jeton et l’adresse du point sont effacés sur ce poste ;</li>
            <li>les opérations non encore envoyées sont gardées ici et présentées au journal, jamais perdues ;</li>
            <li>les copies de contenus partagés par l’équipe (transcriptions) reçues sur ce poste en sont retirées (décision R-46 C) ;</li>
            <li>aucune autre donnée de l’espace n’est effacée ;</li>
            <li>le retour au mode individuel reste possible ensuite (« Membres et rôles »), ou une nouvelle inscription.</li>
          </ul>
        </Modal>
      )}
    </>
  );
}
