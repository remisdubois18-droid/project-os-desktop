# Chantier S — Guide utilisateur en français

- **Branche** : `claude/chantier-s-guide` (créée depuis `origin/claude/cool-curie-c6snmd`)
- **UC** : transversal (documentation d'utilisation des UC-01 à UC-42 réellement disponibles) ; décision R-39
- **État** : prévu (moment A de la vague 7 : `docs/chantiers/controle/revue-2026-09-30-moment-A-vague7.md`)
- **Dépend de** (lecture seule) : `docs/STATUS.md`, `docs/USE_CASES.md`, les e2e (`tests/e2e/**`) et leurs captures
  (`shot()`, `tests/e2e/app.ts`).

## Principes (décidés)

- **Aucune fonction présentée sans preuve** : chaque fonction porte son état tel que `STATUS.md` le dit (« vérifié sous
  Linux », « Windows non vérifié », « conçu, non disponible ») avec le commit de référence.
- Aucune règle propre à une organisation (la méthodologie Exempleville est un pack facultatif) ; aucun `Expression_Besoin`.
- Langage simple, pour une personne qui n'a jamais vu l'application ; captures tirées des parcours e2e.

## Mission (vague 7)

1. `docs/guide/README.md` (sommaire) et un chapitre par famille : installer et démarrer, espace et sauvegarde, méthodes
   et Studio, projets et vues, phases et jalons, risques et budget, portefeuille, documents et modèles, réunions et
   enregistrements, import, extensions, connecteurs et assistants, comptes et travail en équipe, historique.
2. Captures (`docs/guide/images/**`) produites en lançant les e2e existants, sans les modifier.
3. Relecture finale sur la dernière intégration avant la remise (l'interface change pendant l'échéance).

**Critères** : chaque affirmation renvoie à un état de `STATUS.md` ou à un parcours e2e ; liens valides.

**Hors mission** : aide dans l'application (fichiers d'interface) ; lien depuis `README.md` (coordination).

## Fichiers attribués (seuls modifiables)

- `docs/guide/**`
- `docs/chantiers/S-guide.md`

## Demandes au coordinateur

(aucune)

## Journal

- 2026-09-30 : fiche créée par la coordination (moment A de la vague 7, décision R-39).
