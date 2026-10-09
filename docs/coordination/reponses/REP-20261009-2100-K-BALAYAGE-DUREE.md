# REP-20261009-2100-K-BALAYAGE-DUREE — Délai de grâce du balayage du point : une durée réelle

## Constat (code de `5aac9c15`)

`PointAuthority.sweepContents()` (`src/backend/sync-server/authority.ts`) n'est appelé qu'**au démarrage du
point** (constructeur). Un couple (empreinte, projet) du magasin que plus aucune déclaration ne désigne est
**marqué** à un passage (`sync_state.sweep_orphans`, tableau JSON de clés) et retiré au passage suivant. Le
« délai de grâce » vaut donc deux démarrages : quelques secondes si le point redémarre deux fois, jamais si le
point tourne des mois sans redémarrer. Aucune durée n'est documentée nulle part (code, essais, fiches, ADR,
`STATUS.md`, journaux) : seule l'intention l'est — « le dépôt d'un contenu précède l'opération qui le déclare,
un balayage trop tôt le retirerait sous la ligne » (MC116, M114-1).

Ce que protège le délai : un contenu déposé (`PUT`) dont l'opération déclarante n'est pas encore arrivée
(envoi interrompu, poste reparti hors ligne). Depuis MC117 (L4.7b), un retrait trop tôt n'est plus
destructeur : le poste d'origine redépose au cycle suivant (`HEAD` `404` + contenu local), et un lecteur qui
ne trouve pas le contenu applique l'écriture sans le fichier puis le reçoit au cycle où il revient. Le délai
est donc une **économie** (éviter des renvois et des pièces jointes temporairement sans fichier), pas une
condition de sûreté — ce qui borne la gravité d'une horloge fausse.

## Décision (coordination)

1. **Marque horodatée** : `sync_state.sweep_orphans` devient `{"v":2,"orphans":{"<sha256>\u0000<projet>":"<ISO 8601 UTC>"}}`
   — date de **première observation** comme orphelin, en UTC (`toISOString()`), jamais en heure locale : le
   changement d'heure et le fuseau sont sans effet.
2. **Règle** : un orphelin est retiré quand `maintenant − première observation ≥ délai` (à l'expiration exacte :
   retiré). Un couple redevenu désigné perd sa marque. Les retraits d'après une ligne de partage non active
   restent immédiats (règle existante, R-42) — seul le cas « orphelin de toute déclaration » a un délai.
3. **Horloge** : une première observation **dans le futur** de plus de 5 minutes (horloge reculée) est ramenée à
   « maintenant » — le délai recommence, jamais de retrait anticipé par un recul. Une avance brutale de
   l'horloge peut, elle, avancer un retrait : risque résiduel consigné, borné par la reprise L4.7b ci-dessus.
4. **Reprise de l'ancien format** (tableau de clés, MC116) : chaque clé reçoit « maintenant » à la première
   lecture — le délai part de la migration, jamais plus court. Valeur illisible : aucune marque (rien retiré).
5. **Durée** : **7 jours** par défaut — valeur technique conservatrice (un poste peut rester hors ligne plusieurs
   jours entre dépôt et envoi), **à confirmer par le propriétaire** (décision ouverte). Réglable par
   l'environnement du processus du point, comme le reste de sa configuration :
   `POS_SYNC_SWEEP_GRACE_HOURS` (entier, 1 à 8760) ; valeur absente → 168 ; valeur invalide → 168 et message
   lisible sur la sortie d'erreur au démarrage (le point démarre).
6. **Passage périodique** : en plus du démarrage, un passage toutes les heures dans le processus du point
   (minuterie `unref()`, arrêtée à `close()`), démarré par `sync-server/main.ts` — un point qui ne redémarre
   jamais balaye quand même. Un passage en erreur est consigné sans arrêter le point (comme au démarrage).
7. **Essais** : horloge injectée (`now`) et délai injecté dans `PointAuthority` (paramètre facultatif) — aucune
   attente réelle dans les essais.

## Fichiers attribués

`src/backend/sync-server/authority.ts`, `src/backend/sync-server/main.ts`,
`src/backend/sync-server/shared-contents.ts` (commentaire seulement si nécessaire), `tests/**`,
`docs/chantiers/K-collaboration.md` (entrée datée). Rien d'autre.

## Essais attendus

Avant expiration (gardé) ; à l'expiration exacte (retiré) ; après (retiré) ; plusieurs redémarrages avant
expiration (nouvelles instances de `PointAuthority` sur le même dossier : gardé) ; aucun redémarrage pendant
longtemps (passage périodique : retiré) ; horloge reculée (gardé, délai relancé) ; reprise de l'ancien format
(gardé au premier passage, retiré une fois le délai écoulé depuis la reprise) ; couple redevenu désigné
(démarqué, jamais retiré) ; contenu référencé jamais retiré ; réglage `POS_SYNC_SWEEP_GRACE_HOURS` valide,
absent, invalide. Régressions : `point-balayage`, `sync-fichiers-introuvables`, `sync-contenus-point`.
