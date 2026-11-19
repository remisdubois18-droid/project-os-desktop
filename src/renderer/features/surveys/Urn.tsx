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
 * - aucun événement n'est écrit à l'ouverture ni à la fermeture de l'urne : ce sont des gestes de l'écran seulement.
 */
import { useContext, useEffect, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import type { Survey } from '../../../core/contracts/api/surveys';
import { checkAnswers } from '../../../core/surveys';
import { call, toApiError } from '../../api/client';
import { confirmLeaveGuards, registerClosePresenter } from '../../components/leave-guard';
import { NavigationContext } from '../../shell/navigation';
import { AnswerForm, issuesByPath, type Answers } from './AnswerForm';
import { URN_CODE_WRONG, URN_NOTICE, URN_RECORDED, URN_WINDOW_CLOSE } from './messages';

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Le formulaire d'un passage : monté neuf à chaque réponse (clé React), donc sans rien de la réponse précédente. */
function Ballot({ survey, onRecorded }: { survey: Survey; onRecorded: () => void }) {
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

export function Urn({ survey, code, onClosed }: { survey: Survey; code: string; onClosed: () => void }) {
  const nav = useContext(NavigationContext);
  const layer = useRef<HTMLDivElement>(null);
  const top = useRef<HTMLHeadingElement>(null);
  /** Numéro du passage : change à chaque réponse enregistrée, et démonte le formulaire précédent. */
  const [turn, setTurn] = useState(0);
  const [recorded, setRecorded] = useState(false);
  const [closing, setClosing] = useState(false);
  const [typed, setTyped] = useState('');
  const [wrong, setWrong] = useState(false);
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
      if (e.key === 'Escape' || (e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) || e.key === 'BrowserBack' || /^F\d+$/.test(e.key) || ((e.ctrlKey || e.metaKey) && !['c', 'v', 'x', 'a', 'z', 'y'].includes(e.key.toLowerCase()))) {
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
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('popstate', back, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('popstate', back, true);
    };
  }, []);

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
    if (typed !== code) {
      setWrong(true);
      setTyped('');
      return;
    }
    onClosed();
  };

  return createPortal(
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
        <Ballot
          key={turn}
          survey={survey}
          onRecorded={() => {
            setRecorded(true);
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
              <input id="survey-urn-code" type="password" autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} aria-describedby={wrong ? 'survey-urn-code-error' : undefined} aria-invalid={wrong || undefined} />
              <button type="submit" className="btn btn-secondary btn-sm">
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
                </span>
              )}
            </form>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
