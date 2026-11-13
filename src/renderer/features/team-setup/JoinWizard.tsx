/**
 * Assistant « Rejoindre une équipe » (UC-42, lot C7 ; chantier P) : adresse du point, jeton du compte, dossier nouveau
 * ou vide ; un seul appel public, `sync.join`, qui télécharge l'état du point, le restaure, ouvre l'espace rejoint et
 * inscrit ce poste. Paramètres validés par le schéma du contrat ; le contrôle du dossier reste celui de `sync.join`.
 * Intégration subordonnée à la correction LK6-1 de K (fiche P).
 */
import { useEffect, useId, useRef, useState } from 'react';
import type { SyncHostingProfile } from '../../../core/contracts/api/sync';
import { call, joinPath, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button, ErrorBanner, FormField } from '../../components/ui';
import { useToast } from '../../components/toast';
import { CERTIFICATE_SHA256_INVALID_MESSAGE, normalizeCertificateSha256 } from '../../../core/sync/fingerprint';
import { contractProblems } from './validation';
import { clearJoinPending, markJoinPending, shouldClearJoinPending } from './join-finish';

/** `where` : accueil sans espace ouvert (`welcome`) ou section d'un espace ouvert (`workspace`). */
export function JoinWizard({ where }: { where: 'welcome' | 'workspace' }) {
  const id = useId();
  const toast = useToast();
  const profiles = useQuery(() => call('sync.profiles'), [], () => false);
  /** Mode compact à l'accueil (demande U-5, constat 17 de l'audit d'ergonomie) : un bouton déplie le formulaire. */
  const [open, setOpen] = useState(where !== 'welcome');
  /** Dépliage par la personne : le focus passe au premier champ (MC72-P-1), jamais à l'affichage de la section. */
  const [unfolded, setUnfolded] = useState(false);
  const urlInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (unfolded) urlInput.current?.focus();
  }, [unfolded]);
  const [url, setUrl] = useState('');
  const [profile, setProfile] = useState<SyncHostingProfile>('serveur-local');
  const [token, setToken] = useState('');
  const [directory, setDirectory] = useState('');
  /** Empreinte du certificat du point (épinglage O-3), facultative ; normalisée par la fonction partagée du contrat. */
  const [certificate, setCertificate] = useState('');
  const [problems, setProblems] = useState<string[] | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  /** Poste neuf (P4C, D-33) : l'état reçu range les documents dans un dossier partagé de l'entreprise ; dossier de ce poste demandé. */
  const [needsDocumentsFolder, setNeedsDocumentsFolder] = useState(false);
  const [documentsFolder, setDocumentsFolder] = useState('');

  const chooseDocumentsFolder = async () => {
    const folder = await call('shell.chooseDirectory', { title: 'Dossier des documents partagé de l’entreprise' });
    if (folder) setDocumentsFolder(folder);
  };

  const choose = async () => {
    const parent = await call('shell.chooseDirectory', { title: 'Dossier dans lequel placer l’espace rejoint' });
    if (parent) setDirectory(joinPath(parent, 'Espace d’équipe'));
  };

  const join = async () => {
    // Empreinte : vide → rien d'envoyé ; illisible → message exact de K, aucun appel (règle unique : `normalizeCertificateSha256`).
    const pin = certificate.trim() ? normalizeCertificateSha256(certificate) : undefined;
    if (pin === null) {
      setProblems([CERTIFICATE_SHA256_INVALID_MESSAGE]);
      return;
    }
    const params = { url, profile, token, directory, ...(pin ? { certificateSha256: pin } : {}), ...(needsDocumentsFolder && documentsFolder.trim() ? { documentsFolderPath: documentsFolder.trim() } : {}) };
    const p = contractProblems('sync.join', params);
    setProblems(p);
    if (p) return;
    setBusy(true);
    setError(null);
    // Étape finale « Choisir mon compte et définir mon code » : le cadre de l'espace rejoint l'affiche (marqueur de session).
    markJoinPending();
    const before = await call('workspace.current').catch(() => null);
    try {
      await call('sync.join', params);
      // L'espace rejoint est ouvert par `sync.join` : l'application bascule d'elle-même sur cet espace.
    } catch (e) {
      const err = toApiError(e);
      // Le marqueur ne dépend pas de l'ordre entre cette réponse et `workspace.changed` : il ne tombe que si l'espace rejoint
      // ne s'est pas ouvert (aucun espace, ou l'espace d'avant rouvert).
      const after = await call('workspace.current').catch(() => null);
      if (shouldClearJoinPending(before, after)) clearJoinPending();
      // Les documents sont dans un dossier partagé non réglé sur ce poste : on demande ce dossier plutôt que de rester bloqué.
      if ((err.details as { setting?: unknown } | undefined)?.setting === 'Dossier des documents') {
        setNeedsDocumentsFolder(true);
        setError(null);
        return;
      }
      setError(err);
      // Un échec après l'ouverture de l'espace rejoint (jeton, inscription) remplace cet écran : le message est aussi
      // notifié, pour rester lisible après le changement d'espace.
      toast.error('Rejoindre une équipe', [err.message]);
    } finally {
      setBusy(false);
    }
  };

  if (!open) {
    return (
      <section className="card team-join" aria-label="Rejoindre une équipe">
        <h2>Rejoindre une équipe depuis ce poste</h2>
        <p className="small">Vous avez reçu une adresse et un jeton ? Rejoignez l’espace de votre équipe sur ce poste.</p>
        <div>
          <Button aria-expanded={false} onClick={() => {
              setOpen(true);
              setUnfolded(true);
            }}>
            Rejoindre une équipe…
          </Button>
        </div>
      </section>
    );
  }

  return (
    <section className="card team-join" aria-label="Rejoindre une équipe">
      <h2>Rejoindre une équipe depuis ce poste</h2>
      <p className="small">
        Sur un second poste : l’état de l’espace d’équipe est téléchargé depuis le point, placé dans un dossier <strong>nouveau ou vide</strong>, puis ouvert ; ce
        poste est ensuite inscrit au point.
        {where === 'workspace' &&
          ' L’espace ouvert actuellement est fermé pendant l’opération (il reste intact sur ce poste) ; il est rouvert si le téléchargement, la préparation ou l’ouverture de l’espace rejoint échoue.'}{' '}
        Si l’enregistrement du jeton ou l’inscription de ce poste échoue, l’espace rejoint reste ouvert, non inscrit, et le message le dit.
      </p>
      {/* W3-5 : un vrai formulaire, pour que la touche Entrée valide depuis un champ. */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!busy && !(needsDocumentsFolder && !documentsFolder.trim())) void join();
        }}
      >
      <ErrorBanner error={error} />
      {problems && (
        <ul className="field-error" role="alert" aria-label="Paramètres refusés">
          {problems.map((m) => (
            <li key={m}>{m}</li>
          ))}
        </ul>
      )}
      <FormField label="Adresse du point à rejoindre" htmlFor={`${id}-url`} hint="Communiquée par l’administrateur de l’équipe (https hors de ce poste).">
        <input ref={urlInput} id={`${id}-url`} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://serveur.exemple" />
      </FormField>
      <FormField label="Profil d’hébergement du point à rejoindre" htmlFor={`${id}-profile`}>
        <select id={`${id}-profile`} value={profile} onChange={(e) => setProfile(e.target.value as SyncHostingProfile)}>
          {profiles.data?.map((p) => (
            <option key={p.key} value={p.key}>
              {p.label}
            </option>
          ))}
        </select>
      </FormField>
      <FormField
        label="Empreinte du certificat du point (facultatif)"
        htmlFor={`${id}-cert`}
        hint="Pour un point à certificat autosigné ou d’une autorité interne : empreinte SHA-256 donnée par l’administrateur du point (64 caractères hexadécimaux, deux-points et espaces admis). Le jeton n’est envoyé qu’à un point qui présente ce certificat. Vide : validation habituelle du certificat."
      >
        <input id={`${id}-cert`} value={certificate} onChange={(e) => setCertificate(e.target.value)} placeholder="AB:CD:… ou abcd…" spellCheck={false} autoComplete="off" />
      </FormField>
      <FormField label="Jeton de votre compte" htmlFor={`${id}-token`} hint="Remis une seule fois par l’administrateur ; gardé dans le coffre de ce poste.">
        <input id={`${id}-token`} type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} />
      </FormField>
      <FormField label="Dossier où placer l’espace rejoint" htmlFor={`${id}-dir`} hint="Un dossier nouveau ou vide.">
        <div className="row">
          <input id={`${id}-dir`} value={directory} onChange={(e) => setDirectory(e.target.value)} />
          <Button onClick={() => void choose()}>Choisir…</Button>
        </div>
      </FormField>
      {needsDocumentsFolder && (
        <FormField
          label="Dossier des documents partagé de l’entreprise"
          htmlFor={`${id}-docs`}
          required
          hint="Les documents de cet espace sont rangés dans un dossier partagé de l’entreprise, pas dans l’état reçu. Indiquez où se trouve ce dossier sur ce poste (lecteur réseau ou dossier synchronisé) : il doit être joignable et vous devez pouvoir y écrire. Sans lui, l’espace ne peut pas être rejoint depuis ce poste."
        >
          <div className="row">
            <input id={`${id}-docs`} value={documentsFolder} onChange={(e) => setDocumentsFolder(e.target.value)} placeholder="Z:\Documents ProjectOS" />
            <Button onClick={() => void chooseDocumentsFolder()}>Choisir…</Button>
          </div>
        </FormField>
      )}
      <Button variant="primary" type="submit" disabled={busy || (needsDocumentsFolder && !documentsFolder.trim())}>
        {busy ? 'Téléchargement de l’espace…' : 'Rejoindre l’équipe'}
      </Button>
      </form>
    </section>
  );
}
