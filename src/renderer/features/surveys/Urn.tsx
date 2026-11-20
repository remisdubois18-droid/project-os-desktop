/**
 * Urne plein écran d'un sondage anonyme (chantier SONDAGES, D-258 ; façon B de l'étude). L'organisateur l'ouvre, chacun répond
 * tour à tour sur ce poste.
 *
 * Ce que l'urne tient :
 * - elle recouvre toute la fenêtre (couche fixe, montée hors de l'application, qui est rendue inerte derrière elle) ; l'API
 *   plein écran du navigateur est essayée, sans en dépendre ;
 * - **sortie protégée** : seul le code choisi par l'organisateur à l'ouverture la ferme. Ce code n'est gardé que dans la
 *   mémoire de cet écran : ni base, ni `localStorage`, ni journal. Échap, les raccourcis du produit et la navigation ne la
 *   ferment pas (touches arrêtées avant le produit ; garde de navigation qui refuse ; fermeture de la fenêtre refusée) ;
 * - après chaque envoi, l'état du formulaire est **détruit** (nouvelle clé React) : la page ne montre jamais la réponse
 *   précédente ; aucun « Annuler », aucun brouillon gardé ; le message d'accusé ne recopie rien ;
 * - aucun événement n'est écrit à l'ouverture ni à la fermeture de l'urne : ce sont des gestes de l'écran seulement ;
 * - **elle ne dépend d'aucun rechargement** (relance 1) : `openUrn` la monte dans sa propre racine React, hors de l'arbre de
 *   l'application, sur une **copie figée** du sondage. Rien de ce que l'application recharge derrière elle (sondage retiré ou
 *   droit changé depuis un autre poste, liste relue, erreur d'une lecture) ne peut la démonter : sinon le répondant se
 *   retrouverait dans la session de l'organisateur. Le code reste la seule sortie ; un envoi refusé le dit dans l'urne ;
 * - **bulletin refusé parce que le sondage a été retiré ou un droit changé** (relance 2) : le formulaire est vidé comme après
 *   un envoi (nouvelle clé) et l'urne dit une phrase neutre, qui ne donne pas la raison ; la réponse refusée ne reste pas
 *   affichée. Un refus qui tient à la saisie (réponse à corriger) garde la saisie, avec sa phrase ;
 * - **code de l'urne** : après chaque code faux, un délai qui double (1 s, 2 s, 4 s… 30 s au plus) pendant lequel aucun code
 *   n'est accepté. Pendant ce délai le champ est en lecture seule et dit inactif (`aria-disabled`), jamais `disabled` : il
 *   garde le focus et reste lu par un lecteur d'écran ; le délai est annoncé **une seule fois**, avec l'erreur (le décompte
 *   affiché n'est pas annoncé) ; à la fin, le focus est rendu au champ ;
 * - **presse-papiers** : copier, couper, coller, glisser-déposer et menu contextuel sont refusés dans l'urne — un texte copié
 *   par un répondant ne passe pas au suivant, et rien n'y entre d'ailleurs.
 */
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import type { Survey } from '../../../core/contracts/api/surveys';
import { checkAnswers } from '../../../core/surveys';
import { call, toApiError } from '../../api/client';
import { confirmLeaveGuards, registerClosePresenter } from '../../components/leave-guard';
import type { NavigationApi } from '../../shell/navigation';
import { AnswerForm, issuesByPath, type Answers } from './AnswerForm';
import { URN_CODE_WRONG, URN_NOTICE, URN_RECORDED, URN_REFUSED, URN_WINDOW_CLOSE, urnRetryNotice } from './messages';
import { urnLockDelayMs, urnRefusalClearsForm } from './urn-lock';

/** Gestes du presse-papiers et de la souris refusés dans l'urne. */
const BLOCKED_EVENTS = ['copy', 'cut', 'paste', 'drop', 'dragstart', 'contextmenu'] as const;

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Le formulaire d'un passage : monté neuf à chaque réponse (clé React), donc sans rien de la réponse précédente. */
function Ballot({ survey, onRecorded, onRefused }: { survey: Survey; onRecorded: () => void; onRefused: () => void }) {
  const [values, setValues] = useState<Answers>({});
  const [issues, setIssues] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const checked = checkAnswers(survey.questions, values);
    if (checked.issues.length) {
      setIssues(issuesByPath(checked.issues));
      setError('Certaines réponses sont à compléter ou à corriger.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await call('survey.castBallot', { id: survey.id, answers: checked.values });
      onRecorded();
    } catch (err) {
      const api = toApiError(err);
      // Refus qui ne dit aucune réponse à corriger (sondage retiré, droit perdu, sondage clos, panne…) : ce formulaire est
      // démonté, rien de la réponse ne reste affiché.
      if (urnRefusalClearsForm(api.code, api.details)) {
        onRefused();
        return;
      }
      setIssues(issuesByPath(api.details));
      setError(api.message);
      setBusy(false);
    }
  };

  return (
    <form className="survey-urn-form" autoComplete="off" noValidate onSubmit={(e) => void submit(e)} data-survey="bulletin">
      <AnswerForm idPrefix="urne" questions={survey.questions} layout={survey.layout} values={values} onChange={setValues} issues={issues} disabled={busy} />
      {error && (
        <p className="banner banner-error" role="alert" data-survey="urne-erreur">
          {error}
        </p>
      )}
      <button type="submit" className="btn btn-primary survey-urn-send" disabled={busy}>
        Envoyer ma réponse
      </button>
    </form>
  );
}

let urnOpen = false;

/**
 * Ouvre l'urne dans sa propre racine, sur une copie figée du sondage. `nav` : navigation du produit, pour refuser d'en sortir.
 * `onClosed` est appelé après la fermeture par le code — la seule façon de fermer.
 */
export function openUrn(request: { survey: Survey; code: string; nav: NavigationApi | null; onClosed: () => void }): void {
  if (urnOpen) return;
  urnOpen = true;
  const frozen = structuredClone(request.survey);
  const host = document.createElement('div');
  host.setAttribute('data-survey-urn-host', '');
  document.body.appendChild(host);
  const root = createRoot(host);
  const close = () => {
    root.unmount();
    host.remove();
    urnOpen = false;
    request.onClosed();
  };
  root.render(<Urn survey={frozen} code={request.code} nav={request.nav} onClosed={close} />);
}

function Urn({ survey, code, nav, onClosed }: { survey: Survey; code: string; nav: NavigationApi | null; onClosed: () => void }) {
  const layer = useRef<HTMLDivElement>(null);
  const top = useRef<HTMLHeadingElement>(null);
  /** Numéro du passage : change à chaque réponse enregistrée, et démonte le formulaire précédent. */
  const [turn, setTurn] = useState(0);
  const [recorded, setRecorded] = useState(false);
  /** Dernier bulletin refusé sans que la saisie y soit pour rien (sondage retiré, droit perdu) : phrase neutre. */
  const [refused, setRefused] = useState(false);
  const [closing, setClosing] = useState(false);
  const [typed, setTyped] = useState('');
  const [wrong, setWrong] = useState(false);
  /** Codes faux depuis l'ouverture de l'urne (ne retombe jamais) et instant avant lequel aucun code n'est accepté. */
  const [failures, setFailures] = useState(0);
  const [lockedUntil, setLockedUntil] = useState(0);
  /** Durée entière du délai en cours, en secondes : dite une fois avec l'erreur, sans décompte. */
  const [lockSeconds, setLockSeconds] = useState(0);
  const codeInput = useRef<HTMLInputElement>(null);
  const wasLocked = useRef(false);
  const [now, setNow] = useState(() => Date.now());
  const locked = now < lockedUntil;
  const [windowNotice, setWindowNotice] = useState(false);

  // L'application derrière l'urne est inerte (ni clic, ni focus, ni lecteur d'écran) ; plein écran essayé sans en dépendre.
  useEffect(() => {
    const app = document.getElementById('root');
    app?.setAttribute('inert', '');
    // La page derrière ne défile plus : sa barre de défilement ne reste pas à côté de l'urne.
    const scroll = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    void document.documentElement.requestFullscreen?.().catch(() => undefined);
    return () => {
      app?.removeAttribute('inert');
      document.documentElement.style.overflow = scroll;
      if (document.fullscreenElement) void document.exitFullscreen?.().catch(() => undefined);
    };
  }, []);

  // Touches : arrêtées avant le produit (aucun raccourci, aucune recherche, aucun Échap de dialogue) ; la tabulation reste dans l'urne.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = layer.current;
      if (!el) return;
      e.stopPropagation();
      if (e.key === 'Escape' || (e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) || e.key === 'BrowserBack' || /^F\d+$/.test(e.key) || ((e.ctrlKey || e.metaKey) && !['a', 'z', 'y'].includes(e.key.toLowerCase()))) {
        e.preventDefault();
        return;
      }
      if (e.key === 'Tab') {
        const items = [...el.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((x) => x.offsetParent !== null || x === document.activeElement);
        if (items.length === 0) return;
        const first = items[0]!;
        const last = items[items.length - 1]!;
        const active = document.activeElement as HTMLElement | null;
        if (!active || !el.contains(active)) {
          e.preventDefault();
          first.focus();
        } else if (e.shiftKey && active === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && active === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    const back = (e: Event) => e.stopImmediatePropagation();
    // Presse-papiers, glisser-déposer, menu contextuel : refusés, par quelque chemin qu'ils arrivent (touches, menu, souris).
    const refuse = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('popstate', back, true);
    for (const type of BLOCKED_EVENTS) window.addEventListener(type, refuse, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('popstate', back, true);
      for (const type of BLOCKED_EVENTS) window.removeEventListener(type, refuse, true);
    };
  }, []);

  // Pendant le délai qui suit un code faux, l'horloge de l'écran avance pour dire le temps restant, puis rendre le champ.
  useEffect(() => {
    if (!locked) return;
    const timer = window.setInterval(() => setNow(Date.now()), 200);
    return () => window.clearInterval(timer);
  }, [locked]);

  // Fin du délai : le focus revient au champ du code (il a pu rester sur le bouton, inactif pendant le délai).
  useEffect(() => {
    if (wasLocked.current && !locked) codeInput.current?.focus();
    wasLocked.current = locked;
  }, [locked]);

  // Navigation du produit : refusée tant que l'urne est ouverte. Fermeture de la fenêtre : refusée, l'urne le dit.
  useEffect(() => {
    nav?.setLeaveGuard?.(() => false);
    const release = registerClosePresenter({
      dirty: () => true,
      // La fermeture est déjà refusée par la garde commune (`handleCloseRequest`) : l'urne dit seulement pourquoi.
      ask: () => setWindowNotice(true),
    });
    return () => {
      release();
      // Les autres saisies de l'écran retrouvent la garde commune (sans rien à perdre, elle laisse passer).
      nav?.setLeaveGuard?.(() => confirmLeaveGuards());
    };
  }, [nav]);

  useEffect(() => {
    top.current?.focus();
  }, [turn]);

  const tryClose = (e: FormEvent) => {
    e.preventDefault();
    const at = Date.now();
    // Aucun code n'est accepté pendant le délai, même le bon.
    if (at < lockedUntil) return;
    if (typed !== code) {
      setWrong(true);
      setTyped('');
      setFailures(failures + 1);
      setLockedUntil(at + urnLockDelayMs(failures + 1));
      setLockSeconds(Math.ceil(urnLockDelayMs(failures + 1) / 1000));
      setNow(at);
      return;
    }
    onClosed();
  };

  return (
    <div ref={layer} className="survey-urn" role="dialog" aria-modal="true" aria-labelledby="survey-urn-title" data-survey="urne">
      <div className="survey-urn-page">
        <h1 id="survey-urn-title" ref={top} tabIndex={-1}>
          {survey.title}
        </h1>
        <p className="banner banner-info survey-urn-notice" role="note" data-survey="urne-avertissement">
          {URN_NOTICE}
        </p>
        {survey.info && <p className="survey-urn-info">{survey.info}</p>}
        {survey.intro && <p>{survey.intro}</p>}
        {recorded && (
          <p className="banner survey-recorded" role="status" data-survey="urne-accuse">
            {URN_RECORDED}
          </p>
        )}
        {windowNotice && (
          <p className="banner banner-warning" role="alert" data-survey="urne-fenetre">
            {URN_WINDOW_CLOSE}
          </p>
        )}
        {refused && (
          <p key={turn} className="banner banner-error" role="alert" data-survey="urne-refus">
            {URN_REFUSED}
          </p>
        )}
        <Ballot
          key={turn}
          survey={survey}
          onRecorded={() => {
            setRefused(false);
            setRecorded(true);
            setTurn((n) => n + 1);
          }}
          onRefused={() => {
            setRecorded(false);
            setRefused(true);
            setTurn((n) => n + 1);
          }}
        />
        <div className="survey-urn-foot">
          {!closing ? (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                setClosing(true);
                setWrong(false);
              }}
            >
              Fermer l’urne (organisateur)
            </button>
          ) : (
            <form className="survey-urn-close" autoComplete="off" onSubmit={tryClose} data-survey="urne-fermeture">
              <label htmlFor="survey-urn-code">Code de l’urne</label>
              <input id="survey-urn-code" ref={codeInput} type="password" autoComplete="off" value={typed} readOnly={locked} aria-disabled={locked || undefined} onChange={(e) => { setTyped(e.target.value); setWrong(false); }} aria-describedby={wrong ? 'survey-urn-code-error' : undefined} aria-invalid={wrong || undefined} />
              <button type="submit" className="btn btn-secondary btn-sm" aria-disabled={locked || undefined}>
                Fermer l’urne
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  setClosing(false);
                  setTyped('');
                  setWrong(false);
                }}
              >
                Revenir au questionnaire
              </button>
              {wrong && (
                <span className="field-error" role="alert" id="survey-urn-code-error">
                  {URN_CODE_WRONG}
                  {/* Le délai est dit une fois, ici, pour le lecteur d'écran ; à l'écran, c'est le décompte ci-dessous. */}
                  {lockSeconds > 0 && <span className="sr-only"> {urnRetryNotice(lockSeconds)}</span>}
                </span>
              )}
              {locked && (
                <span className="small muted" aria-hidden="true" data-survey="urne-delai">
                  {urnRetryNotice(Math.ceil((lockedUntil - now) / 1000))}
                </span>
              )}
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
