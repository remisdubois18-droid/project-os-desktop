/** Cases et flèches du réseau, prêtes à placer : la même entrée sert à l'écran et au schéma gardé. */
import { layoutNetwork, type NetworkLayout } from '../../../components/diagram/network-layout';
import type { Network } from './network-model';

/** Largeur d'une étiquette de flèche, en points : environ 6,5 par signe, et sa marge. */
export const labelWidth = (label: string): number => (label === '' ? 0 : Math.round(label.length * 6.5) + 12);

export const placeNetwork = (n: Network, size: { w: number; h: number }): NetworkLayout =>
  layoutNetwork(
    n.boxes.map((b) => ({ id: b.id, ...size })),
    n.links.map((l) => ({ id: l.id, from: l.from, to: l.to, labelWidth: labelWidth(l.label) })),
  );
