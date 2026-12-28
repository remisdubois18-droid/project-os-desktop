/**
 * Réseau des tâches d'un Planning (D-744, UC-16) : mêmes éléments, même filtre, même chemin critique et mêmes écritures que le Gantt, qui l'héberge
 * (`GanttView`, `drawing="network"`). Enchaîner deux cases passe par `onLink`, donc repousse les suivantes et s'annule d'un seul geste (D-745).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFocusBack } from '../../../components/focus-back';
import type { NetworkCanvasBox } from '../../../components/diagram/NetworkCanvas';
import NetworkCanvas from '../../../components/diagram/NetworkCanvas';
import { EmptyState, Spinner } from '../../../components/ui';
import { useLook } from '../../../shell/looks';
import { BOX_SIZE, NetworkBoxView } from './NetworkBoxView';
import { labelWidth, placeNetwork } from './network-drawing';
import * as N from './network-messages';
import { buildNetwork, chainOf, type NetworkInput, type NetworkLink } from './network-model';
import './plan-network.css';

export interface PlanNetworkProps {
  input: NetworkInput;
  describedBy: string;
  /** Un filtre est posé : un réseau vide le dit au lieu d'inviter à créer une tâche. */
  isFiltered: boolean;
  canAdd: boolean;
  onOpen: (id: string) => void;
  /** Absents : lecture seule. */
  onLink?: ((from: string, to: string) => void) | undefined;
  onUnlink?: ((link: NetworkLink) => void) | undefined;
}

export default function PlanNetwork({ input, describedBy, isFiltered, canAdd, onOpen, onLink, onUnlink }: PlanNetworkProps) {
  const { def, kept, items, links, parentIds, cancelled, spans, scheduled, progress, blocked, late, criticalOnly } = input;
  // `kept` et `refOf` changent d'identité à chaque rendu du Gantt : la signature des éléments suffit.
  const keptKey = kept.map((i) => `${i.id}:${i.rev}`).join(',');
  const network = useMemo(
    () => buildNetwork(input),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [def, keptKey, items, links, parentIds, cancelled, spans, scheduled, progress, blocked, late, criticalOnly],
  );
  const look = useLook('network');
  // Un titre ou un avancement changé ne redessine que les cases ; la place ne dépend que des cases et des flèches.
  const placeKey = JSON.stringify([network.boxes.map((b) => b.id), network.links.map((l) => [l.id, l.from, l.to, l.label])]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const layout = useMemo(() => placeNetwork(network, BOX_SIZE[look]), [placeKey, look]);
  const boxes = useMemo(
    () => network.boxes.map((b): NetworkCanvasBox => ({ id: b.id, ...BOX_SIZE[look], content: <NetworkBoxView box={b} look={look} plan={scheduled.get(b.id)} /> })),
    [network, look, scheduled],
  );
  const arrows = useMemo(() => network.links.map((l) => ({ id: l.id, from: l.from, to: l.to, label: l.label, labelWidth: labelWidth(l.label), strong: l.critical })), [network]);
  const chain = useCallback((id: string) => chainOf(network.links, id), [network]);

  const [arrowId, setArrowId] = useState<string | null>(null);
  const arrow = network.links.find((l) => l.id === arrowId);
  useEffect(() => {
    if (arrowId === null) return undefined;
    const close = (e: KeyboardEvent) => e.key === 'Escape' && setArrowId(null);
    globalThis.addEventListener('keydown', close);
    return () => globalThis.removeEventListener('keydown', close);
  }, [arrowId]);

  if (links === null) return <Spinner />;
  if (network.boxes.length === 0) {
    if (criticalOnly || isFiltered)
      return (
        <p className="muted small" role="note" data-testid="network-empty">
          {criticalOnly ? N.CRITICAL_LEAVES_NOTHING : N.FILTER_LEAVES_NOTHING}
        </p>
      );
    return <EmptyState title={N.EMPTY_TITLE}>{canAdd ? N.EMPTY_TEXT : N.EMPTY_READ_ONLY}</EmptyState>;
  }
  return (
    <div className="network-area" tabIndex={-1}>
      {network.links.length === 0 && !criticalOnly && (
        <p className="muted small network-none" role="note" data-testid="network-no-link">
          {N.NO_LINK_YET} {onLink && N.NO_LINK_HOW}
        </p>
      )}
      <NetworkCanvas
        boxes={boxes}
        arrows={arrows}
        layout={layout}
        looseTitle={N.looseTitle(network.boxes.length - new Set(network.links.flatMap((l) => [l.from, l.to])).size)}
        label={N.NETWORK_REGION}
        describedBy={describedBy}
        selectedArrow={arrow?.id ?? null}
        chainOf={chain}
        onOpen={onOpen}
        onSelectArrow={setArrowId}
        onLink={onLink}
      />
      {arrow && (
        <ArrowPanel
          text={N.arrowText(input.refOf(arrow.to), input.refOf(arrow.from), arrow.label)}
          onClose={() => setArrowId(null)}
          onRemove={
            onUnlink &&
            (() => {
              setArrowId(null);
              onUnlink(arrow);
            })
          }
        />
      )}
    </div>
  );
}

/** Flèche choisie ; en se fermant, l'encart rend le focus au dessin. */
function ArrowPanel({ text, onClose, onRemove }: { text: string; onClose: () => void; onRemove: (() => void) | undefined }) {
  const box = useRef<HTMLDivElement>(null);
  useFocusBack(box);
  return (
    <div className="network-arrow-panel small" ref={box} role="group" aria-label={text} data-testid="network-arrow">
      <span>{text}</span>
      {onRemove && (
        <button type="button" className="btn btn-secondary btn-sm" onClick={onRemove}>
          {N.removeArrow}
        </button>
      )}
      <button type="button" className="btn btn-link btn-sm" onClick={onClose}>
        {N.CLOSE_ARROW}
      </button>
    </div>
  );
}
