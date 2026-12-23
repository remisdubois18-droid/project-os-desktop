/**
 * Barre de tête d'un passage de la sauvegarde programmée (fiche SAV § 4.A 6, décision du propriétaire du 2026-11-18) :
 * posée en tête de tout écran de l'espace (emplacement `moduleBanners`) pendant le passage, avec « Annuler », sauf sur
 * « Sauvegarde et restauration », qui a sa propre barre. Rien pour une opération lancée à la main, ni quand rien ne tourne.
 * Annonce polie (règle de l'emplacement, `features/types.ts`) : une zone `role="status"` masquée visuellement, toujours
 * montée, dit quand la barre paraît et quand le passage cesse ; ni la barre ni son étape ne sont des régions vivantes.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { BackupProgress } from '../../../core/contracts/api/backup';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { exceptProjectContent } from '../../api/refresh';
import { OperationProgress, useBackupPageShown, useScheduledProgress } from './common';

/** Nom du groupe pour les lecteurs d'écran : hors de l'écran de sauvegarde, « Opération en cours » ne dirait pas laquelle. */
export const SCHEDULED_GROUP_LABEL = 'Sauvegarde programmée en cours';

/** Phrases de la zone d'état. Le début ne promet pas l'annulation : elle peut arriver trop tard ou être refusée. */
export const SCHEDULED_ANNOUNCE = {
  start: 'Sauvegarde programmée en cours : son avancement et le bouton Annuler sont en tête de l’écran.',
  done: 'Sauvegarde programmée terminée.',
  cancelled: 'Sauvegarde programmée annulée : elle sera refaite à l’échéance suivante.',
} as const;

/**
 * Phrase à écrire dans la zone d'état quand la barre change (fonction pure) : `null` = rien à changer, `''` = vider.
 * La barre paraît : début. Elle cesse parce que le passage a cessé : fin, « annulée » si une annulation a été acceptée.
 * Elle se retire parce que l'écran de sauvegarde s'ouvre (le passage continue ; l'écran a sa propre barre) : la zone est
 * vidée sans rien dire, et le début sera redit si la barre reparaît sur un autre écran.
 */
export function headAnnouncement(s: { wasShown: boolean; shown: boolean; pageShown: boolean; cancelled: boolean }): string | null {
  if (!s.wasShown && s.shown) return SCHEDULED_ANNOUNCE.start;
  if (s.wasShown && !s.shown) return s.pageShown ? '' : s.cancelled ? SCHEDULED_ANNOUNCE.cancelled : SCHEDULED_ANNOUNCE.done;
  return null;
}

/**
 * Rend le focus au titre (h1) de l'écran affiché, rendu focalisable sans entrer dans l'ordre de tabulation s'il ne l'est
 * pas. Rien si le focus est déjà sur un autre élément de la page (la personne l'a déplacé).
 */
function focusScreenTitle(from: HTMLElement): void {
  const doc = from.ownerDocument;
  const active = doc.activeElement;
  if (active && active !== doc.body && active.isConnected) return;
  const title = (from.closest('.content') ?? doc).querySelector<HTMLElement>('h1');
  if (!title) return;
  if (!title.hasAttribute('tabindex')) title.tabIndex = -1;
  title.focus();
}

/**
 * Rendu de la barre : l'aide unique `OperationProgress` en variante de tête (étape, mention « Sauvegarde programmée »,
 * « Annuler » et refus du noyau ; ni étape annoncée à chaque changement, ni chemin du fichier en cours). Rien hors
 * programmation, rien sans passage, rien tant que l'écran de sauvegarde est affiché ; un passage d'un autre espace (resté en
 * cours après l'ouverture de celui-ci) n'est pas montré ici (D-253). La zone d'état est toujours rendue. Ne prend pas le
 * focus ; s'il était dans la barre quand elle disparaît (y compris tombé sur le corps du document quand « Annuler » est
 * devenu inactif), il revient au titre de l'écran.
 */
export function ScheduledProgressBar({ progress, workspaceId }: { progress: BackupProgress | null; workspaceId: string | null }) {
  const pageShown = useBackupPageShown();
  const shown = !pageShown && !!progress?.scheduled && workspaceId !== null && progress.workspaceId === workspaceId;
  const [message, setMessage] = useState('');
  const rootRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const wasShown = useRef(false);
  /** Annulation acceptée depuis la barre, ou passage vu « en cours d'annulation », depuis que la barre a paru. */
  const cancelled = useRef(false);
  /** Le dernier élément qui a reçu le focus est dans la barre (il y est encore, ou l'a perdu sans qu'un autre le prenne). */
  const focusInBar = useRef(false);

  useEffect(() => {
    const doc = rootRef.current?.ownerDocument;
    if (!doc) return;
    const onFocusIn = (e: FocusEvent) => {
      const bar = barRef.current;
      focusInBar.current = !!bar && e.target instanceof Node && bar.contains(e.target);
    };
    doc.addEventListener('focusin', onFocusIn);
    return () => doc.removeEventListener('focusin', onFocusIn);
  }, []);

  // Effet de mise en page : l'annonce et le focus suivent la barre dans le même passage de rendu.
  useLayoutEffect(() => {
    if (shown && !wasShown.current) cancelled.current = false;
    if (shown && progress?.cancelling) cancelled.current = true;
    const said = headAnnouncement({ wasShown: wasShown.current, shown, pageShown, cancelled: cancelled.current });
    if (wasShown.current && !shown && focusInBar.current && rootRef.current) {
      focusInBar.current = false;
      focusScreenTitle(rootRef.current);
    }
    wasShown.current = shown;
    if (said !== null) setMessage(said);
  }, [shown, pageShown, progress]);

  return (
    <div className="backup-scheduled-head" ref={rootRef}>
      <p className="sr-only" role="status" data-testid="backup-scheduled-announce">
        {message}
      </p>
      {shown && progress && (
        <div className="backup-scheduled-banner" data-testid="backup-scheduled-banner" ref={barRef}>
          <OperationProgress
            key={progress.startedAt}
            label="Sauvegarde programmée"
            progress={progress}
            groupLabel={SCHEDULED_GROUP_LABEL}
            variant="head"
            onCancelAccepted={() => {
              cancelled.current = true;
            }}
          />
        </div>
      )}
    </div>
  );
}

/**
 * Bandeau inscrit dans `moduleBanners` : détection économe (`watchScheduledProgress`), suspendue tant que l'écran de
 * sauvegarde est affiché (il suit lui-même l'avancement) et reprise dès qu'il est quitté.
 */
export function ScheduledProgressBanner() {
  const pageShown = useBackupPageShown();
  const progress = useScheduledProgress(!pageShown);
  // Espace ouvert : l'emplacement est remonté à chaque ouverture d'espace (`WorkspaceLayout`), une lecture suffit.
  const current = useQuery(() => call('workspace.current'), [], exceptProjectContent);
  return <ScheduledProgressBar progress={progress} workspaceId={current.data?.id ?? null} />;
}
