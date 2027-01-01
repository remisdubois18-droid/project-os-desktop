// Versions déjà remises au propriétaire sous forme d'installateur : 0.4.0 à 0.9.1, puis chaque 0.10.N. Un installateur ne doit
// jamais être reconstruit sous l'un de ces numéros : un poste ne distinguerait pas deux paquets différents de même
// version (MC38-K36-6, revue du 2026-10-14 zone 4 M2). En montant la version, ajouter ici celle qui vient d'être remise :
// b8-version-construction.test.ts le demande, d'après les titres de docs/guide/NOUVEAUTES.md (D-1454).
export const DISTRIBUTED_VERSIONS = Object.freeze([
  ...['0.4.0', '0.5.0', '0.6.0', '0.7.0', '0.8.0', '0.9.0', '0.9.1'],
  ...['0.10.0', '0.10.1', '0.10.2', '0.10.3', '0.10.4', '0.10.5', '0.10.6', '0.10.7', '0.10.8', '0.10.9', '0.10.10', '0.10.11', '0.10.12', '0.10.13', '0.10.14'],
]);
