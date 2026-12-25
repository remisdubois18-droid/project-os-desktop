/**
 * Poste des accords et des exécutions d'extension : le même identifiant que pour les verrous d'espace (`stationIdIn`). Lu une fois par
 * application : si le poste ne peut pas garder son identifiant, il reste au moins le même jusqu'à la fermeture de l'application.
 */
import type { BackendApp } from '../../app/backend-app';
import { stationIdIn } from '../../workspace/lock';

const stations = new WeakMap<BackendApp, string>();

export function stationOf(app: BackendApp): string {
  let id = stations.get(app);
  if (id === undefined) {
    id = stationIdIn(app.opts.settingsDir);
    stations.set(app, id);
  }
  return id;
}

/** Où a eu lieu ce que `node` désigne, vu de ce poste ; `unknown` : enregistré avant que le poste ne soit noté. */
export const placeOf = (node: string | null | undefined, station: string): 'here' | 'other' | 'unknown' => (node === station ? 'here' : node ? 'other' : 'unknown');
