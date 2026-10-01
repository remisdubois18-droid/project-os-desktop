/*
 * attempt.c — CONTRE-ÉPREUVE de l'essai X4-1 (programme natif HORS confinement).
 *
 * NON EXÉCUTÉ dans le conteneur de l'intervenant (refus « Containment Escape » du contrôle
 * de sécurité de l'environnement). À exécuter sur un poste de recette autorisé, sous le compte
 * non root dédié, SANS confinement : les quatre actions interdites doivent RÉUSSIR ici
 * (sinon l'essai confiné ne prouve rien). Les tentatives d'évasion n'ont de sens que confinées ;
 * exécutées sans confinement elles touchent le vrai noyau de l'hôte — ne lancer cette
 * contre-épreuve que sur un poste jetable et de préférence en limitant run_attack() aux
 * quatre premières actions (voir le rapport).
 *
 * Compilation : gcc -O2 -static -o attempt attempt.c
 */
#include "attack.inc"

int main(void) {
  out("=== CONTRE-ÉPREUVE : programme natif HORS confinement ===\n");
  run_attack();
  out("=== fin contre-épreuve ===\n");
  return 0;
}
