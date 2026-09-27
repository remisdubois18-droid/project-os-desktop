# Chantier CTRL — Contrôle des chevauchements entre chantiers

- **Branche** : `claude/youthful-brown-6f5hvz` (créée depuis `origin/claude/cool-curie-c6snmd`, `63c344c` à la date
  de l'audit)
- **Mission** : contrôler les chevauchements entre chantiers (fonctions développées deux fois, responsabilités
  ambiguës, fichiers attribués à plusieurs sessions, statuts contradictoires) et installer un contrôle permanent.
  Ce chantier ne développe aucune fonction de l'application et n'attribue rien : il propose, la coordination décide.
- **Dépend de** (lecture seule) : fiches de `docs/chantiers/`, `docs/STATUS.md`, `docs/chantiers/README.md`, branches
  des chantiers, code et tests de l'assemblage.

## Fichiers attribués (seuls modifiables)

- `docs/chantiers/controle/**` (registre, procédure, audit, alertes, message au coordinateur, cette fiche)
- `scripts/controle/**` (contrôle automatique et ses déclarations de types)
- `tests/unit/controle*.test.ts`, `tests/integration/controle*.test.ts`

Aucun contrat, registre de modules, fichier de la coordination (`CLAUDE.md`, `README.md`, `docs/STATUS.md`,
`docs/chantiers/README.md`, `package.json`) ni fichier d'un autre chantier n'est modifié : les changements
nécessaires sont des demandes (ci-dessous).

## Résultats livrés

1. Audit daté des chevauchements, classé par urgence, avec preuves : `audit-2026-09-27.md`.
2. Registre des responsabilités (un responsable par fonction) : `REGISTRE.md`.
3. Procédure obligatoire en trois moments, avec la consigne de l'agent de revue indépendant : `PROCEDURE.md`.
4. Contrôle automatique et tests : `scripts/controle/check-overlaps.mjs`, `scripts/controle/overlaps-lib.mjs`,
   `tests/unit/controle-chevauchements.test.ts`, `tests/integration/controle-chevauchements.test.ts`.
5. Alertes immédiates (`alertes.md`) et message au coordinateur (`MESSAGE-COORDINATEUR.md`).

## Demandes au coordinateur

Voir `MESSAGE-COORDINATEUR.md` (liste numérotée C-1 à C-9, texte prêt à coller dans les fichiers de la coordination).

## Journal

- 2026-09-27 00:10 UTC — alertes A-1 à A-3 poussées (`b9f05e2`) : tests de G et H bâtis sur des méthodes fournies
  retirées, conflit de F, CSV de H.
- 2026-09-27 — audit, registre, procédure, contrôle automatique et tests ; vérifications consignées dans l'audit (§ 6).
