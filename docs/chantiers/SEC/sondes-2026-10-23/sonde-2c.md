# Sonde SEC-2c — Journal de l'espace (REV-IA-3), 2026-10-23

Branche `claude/chantier-sec-fuites-modules`, tête `72469e9`. Aucun fichier modifié hors l'essai sonde ; rien commité.

## Résultat vérifié

Essai : `/home/user/project-os-desktop/tests/integration/sec2c-sonde-journal.test.ts` (non suivi).
Commande : `TMPDIR=/dev/shm npx vitest run tests/integration/sec2c-sonde-journal.test.ts` → **1 échec (rouge attendu)**, 1,1 s.

Configuration : espace en équipe ; Marc (administrateur) ; **Rémi** = rôle sur l'espace avec
`{group:'history', nature:'read'}` portée espace (« Marc lui ouvre le Journal ») + `{group:'items', nature:'read'}`
portée type `action` du projet Travaux. Travaux (méthode avec budget) : action « Action visible » (lue), ligne
budgétaire « Toiture secrète » 98765 → 43210 (non lue), ligne « Ligne effacée secrète » 55555 supprimée, lien
action → ligne ; « Projet caché » + « Action cachée » (rien lu) ; un événement d'objet absent de `items`
(`itm-disparu`, ajouté en SQL). Préalable vérifié à blanc (`readDecider`) : Rémi lit l'action, pas les lignes ni le
projet caché.

Relevé à la tête (sortie de l'essai) :

| Vérification | Attendu | Obtenu |
|---|---|---|
| `auditQuery({limit:200})` : secrets / ids cachés | aucun | **les 8 secrets et 5 ids** ; 8 événements cachés rendus (n° 13-20), dont `fields.montant_prevu 98765 → 43210` |
| `total` contre rendus | total = visibles (20) | total 28 = tout le Journal |
| `auditQuery({projectId: caché})` | FORBIDDEN, ou total 0 | **total 2**, « Projet caché », « Action cachée » |
| `auditQuery({text:'Toiture'})` | total 0 | **total 2** (oracle de texte) |
| `auditQuery({elementTypes:['item:ligne_budgetaire']})` | total 0 | **total 4** |
| `auditQuery({projectId: Travaux})` | sans fuite | 8 événements, budget avant/après, ligne effacée, objet disparu |
| Page au-delà des visibles (`offset` 20) | 0 rendu, total 20 | **8 rendus, total 28** |
| `auditExportCsv` (déchiffré) | 20 lignes, aucun secret | **28 lignes**, tous les secrets |
| `auditFacets` | pas de projet caché | **« Projet caché » + son id** ; types `item:ligne_budgetaire` ; auteurs |
| Témoin positif (événements de l'action lue) | rendus | rendus (true) |

Observations (non affirmées) : `auditIntegrity` rend `events: 28, lastSeq: 28` (volume global, sans contenu) ;
événements d'espace sans projet rendus à Rémi : comptes, rôles, attributions, sélection de compte, méthodes,
création de l'espace (18 événements). **`history.list` fuit autant pour ce compte** : `history.list({limit:1000})`
→ 28 événements avec tous les secrets ; `history.list({projectId: Travaux})` → budget avant/après compris.

## Qui peut appeler aujourd'hui (`src/core/access/catalog.ts` l. 207-210)

- `backup.auditQuery`, `backup.auditExportCsv` : lecture, groupe `history`, portée `optProject()` (projet si
  `projectId`, sinon l'espace).
- `backup.auditFacets`, `backup.auditIntegrity` : lecture, groupe `history`, portée espace.
- Donc : toute permission « lecture » (nature `read`) ou `group history read` sur l'espace — préréglages
  Administrateur, Responsable (attribué sur l'espace), Contributeur, Valideur, Observateur. Ceux-là lisent déjà tout
  (lecture nature `read` sur l'espace) : pas de fuite pour eux. **La fuite naît dès que le droit Journal est plus large
  que les lectures des domaines** (cas Rémi ; c'est exactement la grille Aucun / Voir / Modifier par domaine à venir).
- Hypothèses non sondées : Responsable attribué sur un seul projet → `auditQuery({projectId:P})` permis (lit P en
  entier), sans `projectId` refusé ; permission dérivée « copie partielle » (`access/reach.ts`) qui accorde la cible
  d'espace à un compte partiel → peut ouvrir `auditQuery` à un compte qui ne lit qu'une partie (à sonder).
- `filterResult` (`access/service.ts` l. 916) n'a aucun cas `backup.audit*` : résultat objet → `default`, hors
  `MODULE_VIEWS` → rendu tel quel. `backup/index.ts` l. 391-415 n'applique aucun filtre.

## Réutiliser `filterHistoryEvents` (`access/service.ts` l. 1996) ?

**Non tel quel.** Sa règle : un événement est gardé si « Lire l'historique » (`history.list`) est accordé sur son
projet (ou, à défaut, sur son objet) ; elle ne regarde **jamais** si le compte lit l'objet (`items.get`). Avec un droit
Journal sur l'espace, tout passe — l'essai le prouve (`history.list` fuit pareil). La prémisse de la revue (« l'onglet
Historique trie déjà ») n'est vraie que si le droit Historique est aussi étroit que les lectures. REV-IA-3 demande
« les changements de ce qu'il voit » : il faut **droit Journal ET lecture de l'élément**. La partie réutilisable est la
réduction (`reduceObjectEvents` : données qui citent un objet illisible) et le traitement des copies.

## Lieu du correctif (proposition)

1. **`src/backend/modules/backup/audit.ts` (C-3 SEC) — recommandé, et nécessaire pour l'export et les compteurs.**
   `filterResult` ne peut pas corriger : (a) l'export écrit le fichier dans le module, le résultat n'est que `{rows}` ;
   (b) `total`, `offset`, filtres texte et type sont calculés en SQL avant tout filtre de sortie (oracles de compte et
   de position, comme la limite de `portfolio.targets`). Le module doit filtrer **avant** de compter et de paginer.
2. Moyen : un décideur de lecture « à blanc » sur le modèle de `portfolio/reads.ts` (`session.checkServiceWrite`
   méthode `items.get` / `projects.get`, mémo par appel, sans trace au Journal). L'import de `portfolio/reads.ts`
   depuis `backup` est interdit (`lint:boundaries`) → **troisième copie** (après extensions, imports) ou, mieux, le
   port de lecture commun d'`access` déjà demandé à la coordination. À décider par la coordination.
3. Algorithme : lire par lots (`ORDER BY seq DESC`), garder les événements lisibles, sauter `offset` **visibles**,
   s'arrêter à `limit` visibles ; `total` = compte des visibles (parcours complet ; raccourci SQL pour les projets lus
   en entier : `allItems(p) && project(p)` → `project_id IN (...)` sans décision par événement). Filtres texte et
   type appliqués à ce qui est rendu (après réduction), jamais aux colonnes retirées. `streamCsv`/`all` passent par
   le même filtre. `auditFacets` : projets lisibles seulement (règle de `projects.list` : lu en entier ou au moins un
   élément lu), auteurs et types tirés des seuls événements visibles.
4. `access/service.ts` (exclu, file UC08) seulement si la coordination préfère un port `auditFilter` d'`access`
   (comme `filterHistoryForAccount`) ; il faudrait alors lui ajouter la condition « lit l'élément ». Et la correction
   de `history.list` (même défaut) revient au responsable d'`access/service.ts` / `core/history.ts`, **hors SEC**.

## Règle proposée (à valider ; mode équipe seulement ; Administrateur inchangé : voit tout)

Un événement est rendu si le compte a le droit Journal sur sa cible **et** lit l'élément :
- `item` : décision `items.get` sur la ligne (supprimée comprise, comme `reads.row`) ; objet **absent** des tables
  (purgé, migré, copie réduite) : rendu seulement si le compte lit **tout le projet** (`project && allItems`), sinon
  retiré (prudent) ;
- `project` : `projects.get` ; lecture partielle → à décider (voir ambiguïtés) ;
- `link` : les deux extrémités lisibles (sinon retiré, ou sujet réduit à l'extrémité lue) ;
- `proposal`, `meeting`, `document`, `finance_capacity`… : décision de lecture du module (`proposals.get`,
  `meetings.get`, `documents.get`, `finance.capacities` du projet) ; genre inconnu d'un projet : lecture de tout le projet ;
- données qui citent un objet illisible : réduites comme `reduceObjectEvents` ;
- événements d'espace (`project_id` NULL) : par domaine de la grille — `access_*` → ligne « Comptes et droits »
  (lecture des comptes) ; `method` → méthodes (lisibles par tous) ; `workspace` → visible ; `provider`, connecteurs,
  extensions → leur ligne ; refus d'accès d'autres comptes → à décider.

## Ambiguïtés visibles pour le propriétaire

1. Événements d'espace sans projet (comptes, rôles, sélection de compte sur un poste, réglages IA) : visibles par qui
   a « Voir » sur le Journal, ou par la ligne du domaine concerné ? (aujourd'hui : tous rendus à Rémi).
2. Projet lu partiellement : Rémi voit-il « projet créé / renommé » de Travaux (il voit son nom dans la liste) ?
3. Objet effacé des tables : retirer (proposé) ou rendre au lecteur du projet entier seulement ?
4. `auditIntegrity` donne le nombre total d'événements et le dernier numéro (volume, sans contenu) : garder pour
   tout lecteur du Journal (contrôle de continuité) ou réserver à l'administrateur ?
5. Facettes : le type `item:ligne_budgetaire` et les noms d'auteurs d'événements cachés — à masquer ?
6. `history.list` a le même défaut (hors zone SEC) : à attribuer, sinon l'onglet Historique contredit REV-IA-3 dès
   que la grille donne « Journal : Voir » plus large que les domaines.
7. Liens entre un objet lu et un objet non lu : retirer l'événement ou le réduire ?

## Limites

- Une seule configuration sondée (droit Journal sur l'espace + lecture d'un type) ; copie partielle, invité de
  réunion, règle « @moi », projet en copie non sondés.
- La grille (contrat de la coordination) n'existe pas encore : la configuration de Rémi l'émule avec les rôles actuels.
