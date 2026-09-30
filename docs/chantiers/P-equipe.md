# Chantier P — Mise en place de l'équipe (UC-42, lot C7, points (a) à (c))

- **Branche** : `claude/chantier-p-equipe` (créée depuis `origin/claude/cool-curie-c6snmd`)
- **UC** : UC-42 (lot C7 de `docs/conception/COLLABORATION.md` : promotion d'un espace individuel en espace d'équipe,
  rejoindre, jetons des comptes) ; UC-36 (appels aux méthodes publiques des comptes) ; décisions R-03, R-21, R-22, R-39
- **État** : prévu (moment A de la vague 7 : `docs/chantiers/controle/revue-2026-09-30-moment-A-vague7.md`)
- **Dépend de** (lecture seule) : méthodes publiques `access.*` (K), `sync.*` (K), `backup.*` (coordination),
  `hosting.*` (chantier O) ; écran du point de K (`src/renderer/features/sync/**`, K) ; module d'interface
  `team-setup` pré-câblé vide (P7-1, coordination).

## Principes (décidés)

- **Interface seulement** : un assistant guidé qui enchaîne des méthodes publiques existantes ; **aucune logique métier
  ni de protocole**, aucune écriture directe en base, aucun second écran qui double celui de K : l'assistant renvoie à
  l'écran du point de K pour le détail.
- Rien d'irréversible sans le dire : sauvegarde proposée avant la promotion, conséquences affichées (celles que
  `access` calcule déjà), confirmation explicite.
- Aucun hébergement imposé (R-22) ; aucune dépendance obligatoire à un serveur.

## Mission (vague 7)

1. **Assistant « Passer en équipe »** : sauvegarde proposée ; pour la promotion et la création des comptes,
   **renvoi à l'écran « Membres et rôles » de K** (aucun second dialogue de passage en équipe ni de conséquences
   recopiées, NOUVEAU-V7-01) ; puis inscription du poste au point (`sync.*`, paramètres validés par les schémas du
   contrat) et jetons de compte (rendus une seule fois). L'étape qui démarre un point sur ce poste attend le contrat
   `hosting.*` de O et renvoie à son écran (NOUVEAU-V7-03).
2. **Assistant « Rejoindre une équipe »** sur un second poste : adresse du point, jeton, dossier nouveau ou vide.
3. Tests : e2e de l'assistant (limite écrite : coffre indisponible dans l'Electron du conteneur) ; pas de second test
   du parcours d'API déjà couvert par K (NOUVEAU-V7-02). Entrée « Rejoindre » dans la section du module ; une entrée
   sur l'accueil sans espace ouvert attend un emplacement pré-câblé par la coordination (NOUVEAU-V7-04).

**Critères** : `npm run verify` vert ; parcours prouvé de bout en bout sous Linux ; Windows non vérifié.

**Condition d'intégration de l'assistant « Rejoindre une équipe »** : correction par K de LK6-1 (jeton et nœud partagés
entre deux copies d'un même espace sur un poste ; `revues/2026-09-30-levee-relance-LK5-K.md`). Commencer par
« Passer en équipe ».

**Hors mission** : changement de point et sortie d'équipe (C7 (d), (e) : K) ; écran d'arbitrage des conflits (C4 : K,
ou confié plus tard par moment B si le contrat de K est poussé) ; hébergement (O).

## Fichiers attribués (seuls modifiables)

- `src/renderer/features/team-setup/**`
- `tests/e2e/team-setup*.spec.ts`, `tests/integration/team-setup*.test.ts`
- `docs/chantiers/P-equipe.md`

## Demandes au coordinateur

(aucune)

## Journal

- 2026-09-30 : fiche créée par la coordination (moment A de la vague 7, décision R-39).
