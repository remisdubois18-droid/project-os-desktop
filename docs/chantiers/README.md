# Chantiers parallèles

Coordination : session Claude Code de la branche `claude/cool-curie-c6snmd` (responsable des contrats, de
l'intégration et de `docs/STATUS.md`). Chaque chantier travaille dans sa propre session Cloud, sur sa branche,
dans ses fichiers, et consigne son avancement dans sa fiche : **c'est l'état de reprise si une session s'arrête**.

| Chantier | Fiche | Branche | Session Cloud | UC | État |
|---|---|---|---|---|---|
| A — Résilience de l'espace | [A-resilience.md](A-resilience.md) | `claude/chantier-a-resilience` | `session_01TRU6Auo2sqLsqeBwzjPvMs` | UC-03, UC-37 | lancé le 2026-09-26 |
| B — Studio de méthodes | [B-studio.md](B-studio.md) | `claude/chantier-b-studio` | `session_01Vy4z2Z4rU1sTStPciyf4ob` | UC-07, 08 (vues), 09 (déclaratif), 10, 12, 13 | lancé le 2026-09-26 |
| C — Réunions et décisions | [C-reunions.md](C-reunions.md) | `claude/chantier-c-reunions` | `session_01RvMVEwFUVduyiTEzc4UHSM` | UC-29, 30, 32, 33, 34, 35 | lancé le 2026-09-26 |

Session de coordination : `session_01DicSTsgHcvBZyier39WbgU`. Les sessions sont consultables dans claude.ai/code.
Intégration : la coordination fusionne chaque branche dans `claude/cool-curie-c6snmd` après `npm run verify` sur
l'assemblage, puis met à jour `docs/STATUS.md`.

## Règles communes

1. Lire `CLAUDE.md`, `README.md`, tout `docs/` et en particulier `CONTRACTS.md`, `ARCHITECTURE.md`, `DEVELOPMENT.md`.
2. Partir de `origin/claude/cool-curie-c6snmd` ; pousser régulièrement sur la branche du chantier ; ne jamais pousser
   ailleurs ; ne pas ouvrir de pull request.
3. Ne modifier que les fichiers attribués. Les contrats partagés sont en lecture seule : toute demande va dans la
   section « Demandes au coordinateur » de la fiche.
4. Respecter les critères de qualité (`CONTRACTS.md` §6) ; `npm run verify` doit passer avant de déclarer un résultat.
5. Mettre à jour la fiche à chaque étape significative (journal daté : fait, vérifié, reste à faire).
6. En fin de chantier : fusionner la dernière branche de coordination, relancer `npm run verify`, pousser, rédiger le
   compte rendu final dans la fiche (UC, fichiers, commandes et résultats, limites, questions ouvertes).
7. Ne pas inventer de règle métier (en particulier Exempleville), ne pas réintroduire `Expression_Besoin`, aucune IA ni
   réseau dans les parcours essentiels, aucune dépendance distribuée sans revue de licence.
8. Ne pas poser de question bloquante à l'utilisateur (il peut être absent) : consigner la question, avancer sur le reste.
