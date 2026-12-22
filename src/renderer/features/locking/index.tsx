/**
 * Module d'interface « locking » — verrouillage de l'espace (audit du 21/12/2026, FDP-04, D-465). En tête de tout écran : suit les
 * champs de la page tant que l'espace est ouvert (`typing-shelter.ts`), propose les saisies mises à l'abri au dernier verrouillage,
 * et dit quand l'espace n'a pas pu se verrouiller. Le réglage est dans « Chiffrement de l'espace » (module `vault`).
 */
import type { FeatureModule } from '../types';
import { LockingBanner } from './LockingBanner';

export const lockingFeature: FeatureModule = {
  id: 'locking',
  moduleBanners: [{ key: 'locking', order: 1, render: () => <LockingBanner /> }],
};
