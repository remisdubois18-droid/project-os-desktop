/**
 * Rappels de sauvegarde en tête de tout écran de l'espace (emplacement `moduleBanners`, D-3) :
 * - avec une programmation réglée, le bandeau « Sauvegarde ancienne » de D-251 (inchangé) ;
 * - sans programmation (D-371, constat DATA-N03) : la proposition « Où garder une copie ? » d'un espace tout juste créé
 *   (sauvegarde programmée réglée en deux clics, ou « Plus tard »), puis le bandeau « jamais sauvegardé » (après 7 jours)
 *   ou « dernière sauvegarde il y a N jours » (au-delà de 30 jours), avec « Sauvegarder maintenant », « Programmer » et
 *   « Me le rappeler dans 30 jours ». Le calcul est dans la partie locale (`backup.freshness`).
 */
import { useContext, useEffect, useId, useState } from 'react';
import type { BackupFreshness, UnscheduledReminder } from '../../../core/contracts/api/backup';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button, ErrorBanner } from '../../components/ui';
import { useToast } from '../../components/toast';
import { plural } from '../../components/text';
import { NavigationContext } from '../../shell/navigation';
import { useScheduleAccess } from './common';
import { creationPasswordFor, dropCreationPassword } from './creation-password';
import { COPY_PASSWORD_OPENS_ALL, passwordOk } from './password';
import { PasswordStrength } from '../../components/password-strength';
import { newPasswordProblem } from '../../../core/domain/workspace-password';

/** Rythme de la copie proposée à la création : chaque semaine, le vendredi à midi (même défaut que l'écran de sauvegarde). */
export const OFFER_RHYTHM = { kind: 'weekly', day: 5, time: '12:00' } as const;
/** Repères de l'écran « Sauvegarde et restauration » (`anchor` de la route) : carte à montrer à l'arrivée. */
export const BACKUP_ANCHORS = { save: 'backup-save', schedule: 'backup-schedule' } as const;

/** Relecture périodique : les seuils (7 et 30 jours, fin d'un report) passent aussi quand l'application reste ouverte. */
const REREAD_MS = 60 * 60 * 1000;

export function BackupReminder() {
  const { allowed } = useScheduleAccess('backup.freshness');
  const fresh = useQuery(() => (allowed ? call('backup.freshness') : Promise.resolve(null)), [allowed], (n) => n.some((x) => x.entityKind === 'workspace'));
  const reload = fresh.reload;
  useEffect(() => {
    const t = setInterval(reload, REREAD_MS);
    return () => clearInterval(t);
  }, [reload]);
  const f = fresh.data;
  // S1 (D-431) : un espace tout neuf n'a qu'une chose à faire, créer son premier projet ; la proposition de copie attend qu'il
  // existe, et paraît sur « Mon travail » (jamais sur le projet qui vient d'être créé). Le rappel des 7 jours reste compté
  // depuis la création.
  const projects = useQuery(() => (allowed ? call('projects.list') : Promise.resolve(null)), [allowed], (n) => n.some((x) => x.entityKind === 'project'));
  const hasProject = (projects.data?.length ?? 0) > 0;
  const nav = useContext(NavigationContext);
  const routeKey = nav ? JSON.stringify(nav.route) : '';
  // D-376 (choix de rémis : « proposer puis rappeler ») : la proposition se montre une seule fois. Dès qu'elle paraît, elle
  // compte comme vue (réponse « Plus tard » notée sur le poste, elle ne revient ni sur un autre écran ni au prochain
  // lancement) ; elle reste sur l'écran où elle est apparue, jusqu'à ce que la personne en change ou réponde. Le rappel
  // discret des 7 jours prend ensuite le relais.
  const [shownOn, setShownOn] = useState<string | null>(null);
  const [closed, setClosed] = useState(false);
  const offerNow = !!f && !f.configured && f.offer && hasProject && nav?.route.kind === 'my-work' && shownOn === null && !closed;
  useEffect(() => {
    if (!offerNow) return;
    setShownOn(routeKey);
    void call('backup.reminderAnswer', { answer: 'later' }).catch(() => undefined);
  }, [offerNow, routeKey]);
  const offerVisible = !closed && shownOn !== null && shownOn === routeKey;
  // Proposition retirée (réponse, sauvegarde faite, programmation réglée ailleurs, autre écran, 7 jours passés) : le mot de
  // passe tenu depuis la création ne reste pas en mémoire.
  useEffect(() => {
    if (f && !f.offer && shownOn === null) dropCreationPassword();
    if (shownOn !== null && shownOn !== routeKey) dropCreationPassword();
  }, [f, shownOn, routeKey]);
  if (!allowed || !f) return null;
  if (f.configured) return f.stale ? <StaleBanner f={f} /> : null;
  if (offerNow || offerVisible)
    return (
      <CopyOffer
        onAnswered={() => {
          setClosed(true);
          reload();
        }}
      />
    );
  if (f.unscheduled) return <UnscheduledBanner reminder={f.unscheduled} onAnswered={reload} />;
  return null;
}

/** Bandeau « Sauvegarde ancienne » d'une programmation réglée (D-251) : texte et comportement inchangés. */
function StaleBanner({ f }: { f: BackupFreshness }) {
  return (
    <div className="banner banner-warning backup-fresh-banner" role="status" data-testid="backup-fresh-banner">
      <strong>Sauvegarde ancienne.</strong>{' '}
      {f.lastSuccessAt
        ? `La dernière sauvegarde réussie date de plus de ${f.thresholdDays} jours (${f.daysSince} jours).`
        : `Aucune sauvegarde n’a réussi depuis le réglage de la programmation, il y a ${f.daysSince} jours.`}{' '}
      Ouvrez « Sauvegarde et restauration » pour lancer « Sauvegarder maintenant » (support branché) ou voir la cause d’un échec.
    </div>
  );
}

/** Bandeau discret sans programmation : jamais sauvegardé, ou dernière sauvegarde faite à la main ancienne. */
function UnscheduledBanner({ reminder, onAnswered }: { reminder: UnscheduledReminder; onAnswered: () => void }) {
  const nav = useContext(NavigationContext);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const snooze = async () => {
    setBusy(true);
    setError(null);
    try {
      await call('backup.reminderAnswer', { answer: 'snooze' });
      onAnswered();
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusy(false);
    }
  };
  const open = (anchor: string) => nav?.navigate({ kind: 'section', key: 'backup', anchor });
  return (
    <div className="banner banner-warning backup-unscheduled-banner" role="status" data-testid="backup-unscheduled-banner">
      <p>
        {reminder.kind === 'never' ? (
          <>
            <strong>Cet espace n’a jamais été sauvegardé.</strong> Il existe depuis {plural(reminder.days, 'jour', 'jours')} : une panne, un vol ou un fichier abîmé ferait tout
            perdre.
          </>
        ) : (
          <>
            <strong>Dernière sauvegarde il y a {plural(reminder.days, 'jour', 'jours')}.</strong> Aucune sauvegarde n’est programmée : le travail fait depuis n’a pas de copie.
          </>
        )}
      </p>
      <ErrorBanner error={error} />
      <div className="input-row">
        {nav && (
          <>
            <Button size="sm" variant="primary" onClick={() => open(BACKUP_ANCHORS.save)} disabled={busy}>
              Sauvegarder maintenant
            </Button>
            <Button size="sm" onClick={() => open(BACKUP_ANCHORS.schedule)} disabled={busy}>
              Programmer
            </Button>
          </>
        )}
        <Button size="sm" variant="ghost" onClick={() => void snooze()} disabled={busy}>
          Me le rappeler dans 30 jours
        </Button>
      </div>
    </div>
  );
}

/**
 * Proposition « Où garder une copie ? » d'un espace tout juste créé : un dossier choisi (clé USB, disque externe, lecteur
 * réseau) suffit ; la copie chiffrée y est écrite chaque semaine, protégée par le mot de passe de l'espace quand il vient
 * d'être saisi (sinon un mot de passe est demandé ici). Pas une fenêtre : rien n'est bloqué, « Plus tard » la retire.
 */
function CopyOffer({ onAnswered }: { onAnswered: () => void }) {
  const toast = useToast();
  const info = useQuery(() => call('app.info'), []);
  const ws = useQuery(() => call('workspace.current'), []);
  // D-464 : le mot de passe de l'espace tout juste choisi n'est repris que s'il suit la règle des copies (toujours vrai pour
  // un espace créé depuis D-396) ; sinon un mot de passe de copie est demandé ici.
  const remembered = creationPasswordFor(ws.data?.id);
  const held = remembered !== null && newPasswordProblem(remembered, 'file') === null ? remembered : null;
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [typed, setTyped] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const titleId = useId();
  const desktop = info.data?.desktop ?? false;
  const password = held ?? (passwordOk(pw, pw2) ? pw : null);

  const act = async (fn: () => Promise<void>) => {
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
  const schedule = (destination: string) =>
    act(async () => {
      if (!password) return;
      const view = await call('backup.scheduleSet', { destination, rhythm: OFFER_RHYTHM, keep: null, password });
      dropCreationPassword();
      toast.success(`Copie programmée chaque vendredi à 12 h 00 dans « ${view.settings?.destination ?? destination} » (réglage dans « Sauvegarde et restauration »)`);
      if (view.synced) toast.info(`Ce dossier est synchronisé par ${view.synced.service} : une copie sur un disque externe protège mieux d’une panne du PC.`);
      onAnswered();
    });
  const choose = () =>
    act(async () => {
      const dir = await call('shell.chooseDirectory', { title: 'Dossier de la copie de l’espace (clé USB, disque externe…)' });
      if (dir) await schedule(dir);
    });
  const later = () =>
    act(async () => {
      dropCreationPassword();
      await call('backup.reminderAnswer', { answer: 'later' });
      onAnswered();
    });

  // Espace pas encore lu : on ne sait pas si le mot de passe est tenu (pas de champs montrés puis retirés).
  if (!ws.data || !info.data) return null;
  return (
    <section className="card backup-offer" aria-labelledby={titleId} data-testid="backup-offer">
      <h2 id={titleId}>Où garder une copie de cet espace ?</h2>
      <p>
        L’espace n’existe que sur ce PC. Choisissez un dossier ailleurs (clé USB, disque externe, lecteur réseau) : une copie chiffrée y sera écrite chaque vendredi à
        12 h 00, tant que l’application est ouverte.
      </p>
      {held ? (
        <p className="muted small">
          La copie est protégée par le mot de passe actuel de l’espace, que vous venez de choisir ; il est gardé dans le coffre de ce PC pour les copies. Il suffit à ouvrir
          toute la copie, documents compris, sur n’importe quel PC. Si vous changez plus tard le mot de passe de l’espace, l’écran du changement propose de changer aussi
          celui des copies.
        </p>
      ) : (
        <>
          <div className="form-field">
            <label htmlFor="backup-offer-pw">Mot de passe de la copie</label>
            <input id="backup-offer-pw" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} />
          </div>
          <PasswordStrength value={pw} subject="file" />
          <div className="form-field">
            <label htmlFor="backup-offer-pw2">Confirmer le mot de passe de la copie</label>
            <input id="backup-offer-pw2" type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} />
          </div>
          {pw2.length > 0 && pw !== pw2 && <p className="field-error">Les deux mots de passe ne correspondent pas.</p>}
          <p className="muted small" data-copy-password-scope>
            12 caractères minimum, gardé dans le coffre de ce PC pour les copies. {COPY_PASSWORD_OPENS_ALL} Sans ce mot de passe, la copie est illisible : notez-le en lieu sûr.
          </p>
        </>
      )}
      <ErrorBanner error={error} title={error ? 'La copie n’a pas été programmée' : undefined} />
      {!desktop && (
        <div className="form-field">
          <label htmlFor="backup-offer-dir">Dossier de la copie</label>
          <input id="backup-offer-dir" type="text" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="E:\Sauvegardes Project OS" autoComplete="off" />
        </div>
      )}
      <div className="input-row">
        {/* S2 (audit de simplicité) : ce cadre accompagne la page ; le bouton bleu reste l'action de la page. */}
        {desktop ? (
          <Button onClick={() => void choose()} disabled={busy || !password}>
            Choisir le dossier de la copie…
          </Button>
        ) : (
          <Button onClick={() => void schedule(typed.trim())} disabled={busy || !password || !typed.trim()}>
            Programmer la copie
          </Button>
        )}
        <Button variant="ghost" onClick={() => void later()} disabled={busy}>
          Plus tard
        </Button>
      </div>
    </section>
  );
}
