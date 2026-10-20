/**
 * Avertissement au moment des écritures (décision R-36 du propriétaire, EC-53) : compte rendu visible de chaque
 * exécution qui a appliqué des écritures SANS confirmation (politique « Appliquer sans confirmation ») — nombre, objets
 * touchés, lien vers l'historique — avec un rappel quand l'accès au réseau de l'extension était en vigueur pendant une
 * partie de l'exécution. Rien n'est affiché quand rien n'a été appliqué ; tant qu'un accord réseau est en vigueur,
 * rien ne peut être appliqué (SEC-G-1, CH-86 : acceptation humaine consignée exigée). Référence et titre des objets
 * lus par l'interface sous le compte.
 */
import { useContext } from 'react';
import type { ExtensionAppliedWrites } from '../../../core/contracts/api/extensions';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button } from '../../components/ui';
import { NavigationContext } from '../../shell/navigation';

/** Objets listés au plus par compte rendu (LN6-3) ; le nombre d'écritures reste entier. */
export const APPLIED_ITEMS_SHOWN = 20;

const KIND_LABELS: Record<ExtensionAppliedWrites['items'][number]['kind'], string> = { create: 'créé', update: 'modifié', transition: 'état changé' };

export function AppliedWritesNotice({
  applied,
  openItem,
  when,
  live = true,
}: {
  applied: ExtensionAppliedWrites | null;
  openItem?: (projectId: string, itemId: string) => void;
  /** Date de l'exécution, affichée dans l'activité (exécutions passées, planifiées comprises ; LN5-1). */
  when?: string;
  /**
   * Région vivante (`role="status"`) juste après « Exécuter » ou une action de panneau ; dans l'activité, conteneur non
   * vivant (`role="group"`, LN6-4) : aucune annonce à l'ouverture de l'historique.
   */
  live?: boolean;
}) {
  const nav = useContext(NavigationContext);
  if (!applied || applied.count === 0) return null;
  const open = openItem ?? (nav ? (projectId: string, itemId: string) => nav.navigate({ kind: 'project', projectId, itemId }) : null);
  const projects = [...new Set(applied.items.map((i) => i.projectId))];
  return (
    <div className="banner banner-warning" role={live ? 'status' : 'group'} aria-label="Écritures appliquées sans confirmation">
      <p>
        <strong>
          {applied.count} écriture{applied.count > 1 ? 's' : ''} appliquée{applied.count > 1 ? 's' : ''} sans confirmation
        </strong>{' '}
        {when ? `par l’exécution du ${when}` : 'par cette exécution'} (politique « Appliquer sans confirmation ») ; chacune est tracée dans
        l’historique.
      </p>
      {applied.items.length === 0 ? (
        // Exécution masquée pour ce compte (décision SEC-2) : le nombre reste, les objets écrits ne sont pas présentés.
        <p className="small">Objets écrits non présentés : cette exécution a touché un élément ou un projet que ce compte ne lit pas.</p>
      ) : (
        <ul>
          {applied.items.slice(0, APPLIED_ITEMS_SHOWN).map((i) => (
            <AppliedItem key={i.itemId} itemId={i.itemId} projectId={i.projectId} kind={(i.kinds?.length ? i.kinds : [i.kind]).map((k) => KIND_LABELS[k]).join(', ')} open={open} />
          ))}
        </ul>
      )}
      {applied.items.length > APPLIED_ITEMS_SHOWN && (
        <p className="small">
          et {applied.items.length - APPLIED_ITEMS_SHOWN} autre{applied.items.length - APPLIED_ITEMS_SHOWN > 1 ? 's' : ''} objet
          {applied.items.length - APPLIED_ITEMS_SHOWN > 1 ? 's' : ''} (voir l’historique du projet)
        </p>
      )}
      {nav &&
        projects.map((projectId) => (
          <Button key={projectId} size="sm" onClick={() => nav.navigate({ kind: 'project', projectId, tab: 'history' })}>
            Voir l’historique du projet
          </Button>
        ))}
      {applied.networkOrigins.length > 0 && (
        <p className="small" aria-label="Rappel : accès au réseau">
          Rappel : l’accès au réseau de cette extension ({applied.networkOrigins.join(', ')}) était en vigueur pendant une partie de cette
          exécution ; tout contenu qui en vient, y compris la réponse d’un assistant (IA), exige une acceptation humaine consignée. Les
          écritures ci-dessus ont été appliquées sans confirmation en dehors de cette période d’accès.
        </p>
      )}
    </div>
  );
}

function AppliedItem({ itemId, projectId, kind, open }: { itemId: string; projectId: string; kind: string; open: ((projectId: string, itemId: string) => void) | null }) {
  const item = useQuery(() => call('items.get', { id: itemId }), [itemId]);
  const label = item.data ? `${item.data.ref} — ${item.data.title}` : item.error ? 'objet non lisible par ce compte' : '…';
  return (
    <li>
      {open && item.data ? (
        <Button size="sm" variant="ghost" onClick={() => open(projectId, itemId)}>
          {label}
        </Button>
      ) : (
        label
      )}{' '}
      <span className="small muted">({kind})</span>
    </li>
  );
}
