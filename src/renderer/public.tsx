/**
 * Page de l'écran public (SCR-E4, UC-30) : titre du point en cours, chronomètre, écran noir ; bandeau de l'état de la
 * collecte (D-296 : « Enregistrement en cours », « suspendu » ou « interrompu », rien d'autre). Page d'entrée distincte
 * de l'interface : elle n'importe pas `App`, n'appelle jamais le backend et ne reçoit que des états du processus
 * principal par `window.publicScreen.onState` (préload public). Le chronomètre est calculé ici à partir de
 * l'horodatage reçu : aucune impulsion par seconde n'est envoyée.
 */

interface PublicTimer {
  enMarche: boolean;
  secondesDeBase: number;
  horodatage: number;
}
interface PublicState {
  titre: string;
  minuteur: PublicTimer;
  noir: boolean;
  diapo?: string;
  collecte?: 'active' | 'suspendue' | 'interrompue';
}
declare global {
  interface Window {
    publicScreen?: { onState(cb: (state: unknown) => void): () => void };
  }
}

/** Durée écoulée en « mm:ss » (« h:mm:ss » au-delà d'une heure). */
function clock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const mm = String(Math.floor((s % 3600) / 60)).padStart(h > 0 ? 2 : 1, '0');
  return `${h > 0 ? `${h}:` : ''}${mm}:${String(s % 60).padStart(2, '0')}`;
}

const root = document.getElementById('public')!;
const titre = document.getElementById('titre')!;
const temps = document.getElementById('temps')!;
let state: PublicState | null = null;
// Diapositive courante (SCR-E5c) : image plein écran sur fond noir, créée ici (la page HTML reste celle de SCR-E4).
// Enfant de `#public` : l'écran noir (`data-noir`) la masque comme le reste, donc toujours prioritaire.
const diapo = document.createElement('img');
diapo.alt = '';
diapo.id = 'diapo';
diapo.hidden = true;
Object.assign(diapo.style, { position: 'fixed', inset: '0', width: '100vw', height: '100vh', objectFit: 'contain', background: '#000' });
root.append(diapo);
// État de la collecte (mandat D-288 point 4, D-296) : bandeau fixe en bas, au-dessus de la diapositive, sans animation
// (D-42, D6 (a)). Enfant de `#public` comme l'image : l'écran noir le masque aussi.
const COLLECTE: Record<NonNullable<PublicState['collecte']>, string> = {
  active: 'Enregistrement en cours',
  suspendue: 'Enregistrement suspendu',
  interrompue: 'Enregistrement interrompu',
};
const collecte = document.createElement('div');
collecte.id = 'collecte';
collecte.setAttribute('role', 'status');
collecte.hidden = true;
Object.assign(collecte.style, {
  position: 'fixed', left: '0', right: '0', bottom: '0', zIndex: '1', padding: '0.6rem 1rem', textAlign: 'center',
  font: '600 2.2vw system-ui, sans-serif', color: '#fff', background: 'rgba(0, 0, 0, 0.78)', transition: 'none',
});
root.append(collecte);
let shown = '';

function render(): void {
  root.dataset.noir = String(state === null || state.noir);
  if (!state) return;
  const slide = state.diapo ?? '';
  if (shown !== slide) {
    shown = slide;
    if (slide) diapo.setAttribute('src', slide);
    else diapo.removeAttribute('src');
  }
  diapo.hidden = slide === '';
  titre.hidden = temps.hidden = slide !== '';
  titre.textContent = state.titre;
  const etat = state.collecte && Object.hasOwn(COLLECTE, state.collecte) ? state.collecte : null;
  collecte.hidden = etat === null;
  collecte.textContent = etat ? COLLECTE[etat] : '';
  if (etat) collecte.dataset.etat = etat;
  else delete collecte.dataset.etat;
  const { enMarche, secondesDeBase, horodatage } = state.minuteur;
  temps.textContent = clock(secondesDeBase + (enMarche ? (Date.now() - horodatage) / 1000 : 0));
}

window.publicScreen?.onState((s) => {
  state = s as PublicState;
  render();
});
setInterval(render, 250);
render();

export {};
