# Vérification ciblée : travaux de la coordination du moment C MC36 (contrôle d'intégrité, captures)

- Publication : texte du rapport rendu par le relecteur (agent indépendant de la coordination, en lecture seule), reproduit par la coordination sans modification de fond. Suites données par la coordination en fin de document.
- Date : 2026-10-02, de 18:07Z à 18:20Z environ.
- Têtes vérifiées : `69c3959` (= assemblage d'essai `38e4de6` + `19531e0` + `69c3959`), worktree jetable `rv36-coord` (retiré à la fin ; `git -C /home/user/project-os-desktop status --short` vide).
- Périmètre : `19531e0` (contrôle d'intégrité du journal qui lit le relevé de K, champ `retiredStationEvents`, exception de frontière, test `audit-lignes-poste.test.ts`) et `69c3959` (`shot(page, nom, { hideNotifications: true })`, capture `c05-compte-rendu-publie`).
- Références : `docs/CONTRACTS.md` §9.1 point 8 ; `docs/chantiers/S-guide.md` S-3 (MC33-S-5) ; `src/backend/modules/sync/station.ts` (`removedRanges`, `removeStationData`, `retiredStationEventRanges`) ; migration `sync.0008_station_event_ranges`.
- Légende : [V] vérifié (commande et résultat, ou ligne de code) ; [H] hypothèse ; [P] proposition.
- Essais complets (fichiers temporaires non versionnés et sorties) : `$SP/gen/mc36/essais-COORD.txt` ; journaux : `essais-coord-calc.log`, `essais-coord-reel.log`, `essais-coord-reel2.log`, `mut-coord.log`, `coord-rv-build.log`, `coord-rv-e2e-meetings.log` ; images du contre-essai au même instant : `zz-c05-brut.png`, `zz-c05-masque.png`, `zz-c05-manuel.png`, `zz-c05-guide-rejeu.png`.

## Commandes et résultats exacts

Environnement : `HOME`, `XDG_*` sous `$SP/gen/mc36/home-coord/`, `npm_config_cache=$SP/gen/mc36/npm-cache`, `TMPDIR=$SP/gen/mc36/tmp` (sauf le parcours Electron, rejoué avec le dossier temporaire par défaut après « Socket path too long » : échec de lancement, pas un constat).

| Commande | Résultat |
|---|---|
| `node scripts/check-boundaries.mjs` (état `69c3959`) | « Frontières d'architecture : conformes. », code 0 [V] |
| `npx vitest run --no-cache tests/integration/audit-lignes-poste.test.ts tests/integration/audit.test.ts tests/integration/backup.test.ts` | 3 fichiers, **20 tests verts** (9,8 s) [V] |
| `npm run typecheck` (`tsconfig.node.json` couvre `tests/`, donc `tests/e2e/app.ts` et l'option `style`) | code 0 (9,1 s) [V] |
| `npx vitest run --no-cache tests/integration/zz-essai-coord.test.ts` (essais E1 à E14, base synthétique, `AuditService` réel) | 14 essais exécutés ; sorties ci-dessous [V] |
| `npx vitest run --no-cache tests/integration/zz-essai-coord-reel.test.ts` (R1, R2 : origine → point → poste rejoint, déclaration réelle de M) | 2 verts [V] |
| 12 contre-essais de frontière (ligne ajoutée puis `git checkout -- <fichier>`) puis `node scripts/check-boundaries.mjs` | voir « Exception de frontière » [V] |
| `python3 $SP/gen/mc36/mut-coord.py` (8 mutations) | 6 détectées, 2 survivantes (script) + 1 survivante (audit.ts) — voir « Mutations » [V] |
| `node scripts/build.mjs` | « Build terminé : dist/ », code 0 [V] |
| `node scripts/run-e2e.mjs tests/e2e/meetings.spec.ts` (instrumentation temporaire de 18 lignes après la capture `c05`, retirée par `git checkout`) | **2 passed (22,1 s)** ; ligne `ESSAI-SHOT {"nAvant":5,"nApres":5,"visibleApres":true,"styleResiduel":0,"brutEgalMasque":false,"masqueEgalManuel":true,"brutEgalBrut2":true}` [V] |
| `cmp test-results/screens/c05-compte-rendu-publie.png zz-c05-masque.png` | identiques octet pour octet [V] |
| `git status --short` après chaque mutation et contre-essai ; `git -C /home/user/project-os-desktop status --short` à la fin | propre ; vide [V] |

Sorties des essais de calcul (`missing`, `retiredStationEvents`, `ok`) [V] :

| Essai | Situation | Résultat |
|---|---|---|
| E1 | 10 lignes, aucune plage | `ok`, missing 0, retired 0 ; « …sans lacune. » (sans « hors des lignes retirées ») |
| E2 | plages adjacentes 3–4 (2) et 5–6 (2) | `ok`, missing 0, retired 4 |
| E3 | lacune préexistante n° 6, plage honnête 5–7 count 2 (forme produite par `removedRanges`) | `ko`, **missing 1**, retired 2 : la lacune reste signalée |
| E4 | plage fausse 2–2 (ligne présente) + vraie lacune n° 8 | `ko`, missing 1, retired 0 |
| E5 | relevé cumulatif : `initial-state` 3–4 (2), puis `join` 2–5 (2) qui enjambe la précédente | `ok`, missing 0, retired 4 ; avec une vraie lacune en plus : missing 1 |
| E6 | dernières lignes retirées (9–10), `sqlite_sequence` = 10 | `ok`, missing 0, retired 2, `lastSeq` 8 |
| E7 | espace sans la table (non migré) + lacune | `ko`, missing 1, retired 0 (pas d'erreur) |
| E8 | table `events` vide ; puis toutes les lignes retirées (1–3) | `ok` 0/0 ; `ok`, retired 3, `firstSeq`/`lastSeq` `null` |
| E9 | **plage dupliquée** 3–4 (×2) + vraie lacune n° 8 | **`ok`, missing 0, retired 4** : lacune masquée, ligne retirée comptée deux fois |
| E10 | **plage au-delà du plus haut numéro** 11–12 + vraie lacune n° 8 | **`ok`, missing 0** : lacune masquée |
| E11 | **plage sous 1** (−1000 à 0, count 1000) + trois vraies lacunes | **`ok`, missing 0, retired 1000** |
| E12 | plage honnête 9–10, `sqlite_sequence` abaissé à 8 hors application, + vraie lacune | **`ok`, missing 0** |
| E13 | 1 000 000 lignes, 250 000 plages (retrait alterné) | 2 270 ms et 2 311 ms par appel ; **message de 2 722 526 caractères** |
| E14 | 200 000 lignes, 2 000 plages de 5 | 30 ms ; message de 38 073 caractères |
| R1 | parcours réel : lignes de M en dernier avant `backup.create` | copie du point : MAX 18, `sqlite_sequence` 18, plage 15–17 (3) ; `ok`, missing 0, retired 3 : `VACUUM INTO` garde `sqlite_sequence` |
| R2 | parcours réel `sync.join` (nouvel enregistrement sur l'origine après le point) | poste rejoint : relevé `initial-state` 11–13 reproduit, aucune plage `join` ; `ok`, missing 0, retired 3 |

## Points de la relance

| Point | État | Preuve |
|---|---|---|
| Calcul `missing = highest − n − retired`, `retired` limité aux numéros réellement absents | fait | [V] `audit.ts` : par plage, `min(count, (last − first + 1) − présents)` puis `Math.max(0, …)` ; E1 à E8, R1, R2 exacts, dont la plage qui couvre une lacune préexistante (E3) grâce au plafond `count`, et les plages qui s'enjambent (E5). Défauts sur relevé faussé (E9 à E12) : MC36-C-2. Plafond `count` non verrouillé par un test : MC36-C-1. |
| Plages adjacentes, lacune préexistante, plage fausse, cumulatif, dernières lignes, table absente, table vide | fait | [V] E2, E3, E4, E5, E6 et R1, E7, E8 ci-dessus. Dans le parcours réel, le relevé n'a qu'une plage `initial-state` reproduite au poste rejoint (R2) : le cas `join` ne survient pas sans lignes de M dans la copie du point. |
| Une vraie lacune masquée, une ligne retirée comptée deux fois | trouvé, hors application seulement | [V] E9 (doublon : compté deux fois), E10, E11 (numéros jamais attribués), E12 (`sqlite_sequence` abaissé). Aucun cas dans les parcours de l'application : `removeStationData` insère les plages dans la même transaction que le retrait, et une seconde exécution ne trouve plus de lignes à retirer [V] `station.ts` l. 104 à 122. MC36-C-2. |
| Coût par plage | acceptable | [V] une requête `COUNT(*) … BETWEEN` sur la clé primaire par plage : 30 ms pour 2 000 plages, 2,3 s pour 250 000 plages sur 1 000 000 de lignes (cas extrême). Le message, lui, liste toutes les plages : MC36-C-4. |
| Message de l'écran « Journal » | fait, réserve mineure | [V] `JournalPage.tsx` l. 148 à 152 : `messages.join(' ')` dans un `<p role="status">`. Texte exact (R1) : « Lignes propres au poste d'origine retirées de cette copie (R-35, Q3) : 3 numéro(s) (n° 15 à 17), gardés sans contenu ; ce n'est pas une lacune. Numérotation continue : 15 événement(s), sans lacune hors des lignes retirées. » Aucun contenu des lignes (numéros seulement) ; avec une vraie lacune, « Attention : 1 numéro(s) d'événement manquant(s). » s'ajoute (E3, E5b). Liste illimitée, plages fausses ou enjambées affichées telles quelles : MC36-C-4. |
| Limite de sécurité (plage insérée à la main) | même niveau que la levée des déclencheurs : information | [V] E9 à E12 ; la table `sync_station_event_ranges` n'a aucun déclencheur (migration `sync.0008`). Masquer une suppression suppose la suppression elle-même, donc la levée de `events_no_delete` (et sa recréation pour garder « Protections actives ») ; le même accès permet déjà de renuméroter (`events_no_update` levé) et de corriger `sqlite_sequence` sans laisser de trace. La plage forgée reste visible dans le message (n° listés). Un point malveillant contrôle déjà tout l'état initial. MC36-C-3. |
| Exception de frontière limitée au couple de fichiers | fait | [V] contre-essais : `backup/index.ts` → `../sync/station` refusé ; `backup/archive.ts` → `../sync/station` (import de type) refusé ; `audit.ts` → `../sync/index`, `../sync`, `../sync/station.js`, `../sync/service`, `import('../sync/service')`, `../recordings/index` refusés ; `sync/station.ts` → `../backup/audit` refusé ; `audit.ts` → `../sync/station.ts` et `../../modules/sync/../sync/station` acceptés (même fichier, chemin normalisé par `resolve`). Réexportation `export * from '../sync/station'` dans `audit.ts` acceptée ; script sans test : MC36-C-5. |
| Reconstitution du chemin (`index.ts`, extension omise, `.js`) | fait | [V] `../sync` → `backend/modules/sync.ts` ≠ cible : refusé ; extension omise → `.ts` ajouté : accepté ; `.js` → `station.js.ts` : refusé (strict, sans faille) ; segments relatifs à `src` découpés par `sep` puis joints par `/` (Windows compris, [H] non exécuté sous Windows). |
| Rétrocompatibilité du champ ajouté | fait | [V] `audit.test.ts` et `backup.test.ts` verts (20 tests avec le nouveau fichier) ; `tests/qualite/sauvegarde-equipe.spec.ts` emploie `toMatchObject({ ok: true, missing: 0 })` et `.ok` (l. 88, 108) : champ additif sans effet ; la restauration n'appelle pas `removeStationData` (seuls `sync/index.ts` l. 289 et `authority.ts` l. 731), donc `retiredStationEvents` y vaut 0 [V] lecture ; ce parcours Electron n'a pas été relancé (budget e2e). Aucun autre producteur ni consommateur d'`AuditIntegrity` (grep) ; typecheck vert. |
| `shot()` : rien ne change par défaut | fait | [V] `options = {}` par défaut, `style` ajouté seulement si `hideNotifications` ; **143** appels `shot(` dans `tests/` (142 sans option, 1 avec), et non 145 ; typecheck vert. |
| `shot()` avec l'option : seules les `.toasts` masquées, parcours inchangé | fait | [V] parcours `meetings.spec.ts` instrumenté au moment de `c05` : 5 notifications avant **et après** la capture, toujours visibles ; aucune feuille de style résiduelle ; image masquée **identique octet pour octet** à l'image prise après `visibility: hidden` posé à la main sur `.toasts` ; image brute ≠ masquée, deux images brutes successives identiques (écran stable) ; la capture du guide produite est identique à l'image masquée. `.toasts` est `position: fixed` (`styles.css` l. 119) : aucun effet sur la mise en page. Seul conteneur `.toasts` : `toast.tsx` l. 35. |
| Demande S-3 (MC33-S-5) | fait en partie | [V] l'outil existe et sert à `c05` ; les quatre captures nommées par S-3 (`sync-move-01-refus`, `sync-move-02-accepte`, `sync-leave-01-confirmation`, `sync-leave-02-resultat`, `sync-move-leave.spec.ts`, fichier de K) n'emploient pas l'option (grep : seul `meetings.spec.ts`). MC36-C-7. |

## Nouveaux constats

| N° | Gravité | Constat et preuve | Correction proposée |
|---|---|---|---|
| MC36-C-1 | réserve | Le plafond `Math.min(r.count, …)`, qui garde signalée une vraie lacune située dans l'étendue d'une plage relevée (lacune préexistante entre deux lignes de M, forme réelle de `removedRanges`), n'est couvert par aucun test du commit : mutation M3 (retrait du plafond) **survivante, 10/10 verts**. Le code actuel est juste (E3 : missing 1) [V]. | [P] Ajouter à `audit-lignes-poste.test.ts` un cas « lacune dans l'étendue d'une plage » : par exemple, sur la copie du point, insérer à la main la plage `first − 1 … last` de `count` honnête après avoir retiré (déclencheur levé) la ligne `first − 1` gardée ; attendre `missing: 1`. |
| MC36-C-2 | mineur | Relevé faussé hors application : une plage **dupliquée** est comptée deux fois (E9), une plage **hors de [1, plus haut numéro]** compte des numéros jamais attribués (E10, E11 : une seule ligne `(−1000, 0, 1000)` masque jusqu'à 1 000 lacunes sans en connaître l'emplacement), un `sqlite_sequence` abaissé fait passer une plage honnête hors des bornes (E12). Aucun cas par l'application (voir « Points »). | [P] Borner chaque plage à `[1, highest]`, calculer le terme par plage `min(count, absents)`, regrouper les plages qui se chevauchent et plafonner chaque groupe au nombre d'absents du groupe (`retired = Σ groupes min(Σ termes, absents du groupe)`) : exact sur E1 à E8, sans double compte ni numéro inventé ([P] non exécuté). |
| MC36-C-3 | information | Limite de sécurité : une plage insérée à la main ne masque une suppression hors application que si la suppression a eu lieu, donc après levée (et recréation) de `events_no_delete` ; le même accès permet déjà de renuméroter et de corriger `sqlite_sequence` sans trace. Même niveau de menace que la levée des déclencheurs, pas pire ; la table du relevé n'a aucun déclencheur, et la plage forgée reste visible dans le message. | [P] Le dire dans la documentation du contrôle d'intégrité (contrôle de cohérence, pas une preuve contre un administrateur du fichier). |
| MC36-C-4 | mineur | Le message liste **toutes** les plages, dans l'ordre d'insertion, y compris celles qui ne couvrent aucun numéro absent (test 2 du commit, E4 avec d'autres plages) et celles qui s'enjambent (E5 : « n° 3 à 4, n° 2 à 5 ») : 2 000 plages donnent 38 073 caractères, 250 000 plages 2,7 Mo, dans un `<p role="status">` (région annoncée en entier par un lecteur d'écran). Les références « (R-35, Q3) » sont imposées par le contrat (§9.1 point 8). | [P] N'afficher que les plages qui couvrent des numéros absents, fusionnées et triées, au plus trois, puis « et N autres plages » ; garder le nombre total. |
| MC36-C-5 | mineur | L'exception est par fichier : `audit.ts` peut importer toute fonction de `station.ts`, y compris `removeStationData` (écriture), et la réexporter (`export * from '../sync/station'` accepté, contre-essai C7), ce qui ouvrirait `sync` aux autres fichiers de `backup` par `audit.ts`. `check-boundaries.mjs` n'a pas de test : les mutations S1 (exception élargie à tout `backup → sync`) et S2 (toute cible depuis `audit.ts`) passent le script (« conformes »). | [P] Restreindre l'exception aux noms importés (`retiredStationEventRanges`, type `RetiredStationEventRange`) et refuser `export … from` vers un autre module ; ou demander à K un fichier de lecture seule pour la fonction (décision de K) ; ajouter un test du script sur des fichiers témoins. |
| MC36-C-6 | mineur | Documentation non mise à jour : `docs/ARCHITECTURE.md` l. 51 dit toujours « `backend/modules/<a>` n'importe que `modules/core` et `modules/types` », sans l'exception nominative ; la ligne `UC42.citations-anciennes-equipe` du registre reste « prévu » alors que sa partie « message du contrôle d'intégrité » est faite (`19531e0`). | [P] Mentionner l'exception (fichier → fichier, §9.1 point 8) dans `ARCHITECTURE.md` ; noter au registre la partie faite et la partie restante (remplacement des citations). |
| MC36-C-7 | mineur | S-3 en partie seulement : l'outil `shot(…, { hideNotifications: true })` existe et sert à `c05`, mais les quatre captures que S-3 vise (`sync-move-leave.spec.ts`, fichier de K) ne l'emploient pas ; la fiche S attend de la coordination l'instant où refaire les cinq captures. | [P] Relance à K : ajouter l'option aux quatre `shot` ; puis dire à S de refaire les cinq captures. |
| MC36-C-8 | information | Le contre-essai de la coordination (`c05-brut.png` 18:00:04, `c05-masque.png` 17:59:49) vient de deux passages distincts : défilement décalé d'environ 48 px, heure affichée 17:59 contre 18:00 ; ce n'est pas une comparaison au même instant. Le contre-essai instrumenté de cette revue la fournit (masquée = masquage manuel, octet pour octet). | Aucune ; garder les images `zz-c05-*` comme preuve si utile. |

## Mutations

Chaque mutation restaurée par `git checkout -- <fichier>` ; `git status --short` propre après chacune [V] (`mut-coord.log`). Tests lancés : `npx vitest run --no-cache tests/integration/audit-lignes-poste.test.ts tests/integration/audit.test.ts` (audit.ts) ; `node scripts/check-boundaries.mjs` (script).

| N° | Mutation | Résultat |
|---|---|---|
| M1 | `missing = Math.max(0, highest - n)` (relevé ignoré) | détectée : 3 échecs (les trois tests du nouveau fichier) |
| M2 | `retired += r.count` (plage prise au mot) | détectée : 1 échec (« ligne présente dans la plage ») |
| M3 | `retired += Math.max(0, last - first + 1 - présents)` (sans plafond `count`) | **survivante** : 10/10 verts — MC36-C-1 |
| M4 | bornes exclusives `seq > ? AND seq < ?` | détectée : 1 échec |
| M5 | message des lignes retirées supprimé (`retired < 0`) | détectée : 2 échecs |
| S1 | exception élargie au module (`a === 'backup' && b === 'sync'`) | **survivante** : « conformes » (aucun test du script) — MC36-C-5 |
| S2 | exception sur le seul fichier source, toute cible | **survivante** : « conformes » — MC36-C-5 |
| S3 | suffixe `.ts` non ajouté au chemin cible | détectée : « le module backend « backup » ne peut pas importer « sync » » |

Bilan : 5 détectées sur 8 ; M3 est un garde-fou de calcul non testé (réserve) ; S1 et S2 montrent que l'étroitesse de l'exception n'est tenue que par la relecture (les contre-essais de cette revue la vérifient sur l'état actuel).

## Vérité du compte rendu

- Dates [V] (`git log --format='%h %cI'`) : `38e4de6` 17:51:19Z, `19531e0` 17:57:43Z, `69c3959` 18:00:15Z. Journaux de la coordination : `coord-audit.log` (3 tests verts, départ 17:55:51) avant `19531e0` ; `coord-e2e-meetings.log` (2 passed, 17:59:31) et `coord-e2e-contre.log` (18:00:04) avant `69c3959`. Cohérent. `audit.ts.new` (17:56:05) identique au fichier livré.
- Message de `19531e0` : « seuls les numéros réellement absents d'une plage relevée sont expliqués » vrai (E4, test 2) ; « toute autre lacune reste une anomalie » vrai pour un relevé produit par l'application, faux pour un relevé faussé à la main (E9 à E12, MC36-C-2) ; « exception nominative » vrai pour les importations directes (contre-essais), réexportation non couverte (MC36-C-5) ; « test avec la déclaration réelle de M (copie du point, espace rejoint) » vrai.
- Message de `69c3959` : « sur la seule image, sans les fermer ni les attendre » vrai (5 notifications avant et après, visibles) ; « par défaut l'image reste telle quelle » vrai ; « cinq notifications empilées » vrai (`nAvant` 5) ; « les quatre captures de `sync-move-leave.spec.ts` relèvent de K » vrai (4 appels `shot` dans ce fichier), S-3 reste donc ouverte pour elles (MC36-C-7).
- Énoncé de la mission : « 145 appels existants » ; compté : 143 appels `shot(` dans `tests/` (142 + 1 modifié).

## Verdict : levée sous réserves

Aucun bloquant. Le calcul est exact sur tous les relevés que l'application peut produire (E1 à E8, parcours réels R1 et R2), le message ne contient que des numéros, le champ ajouté ne casse rien, l'exception de frontière refuse tous les contre-essais d'importation directe, et `shot()` masque exactement les notifications sur la seule image, sans toucher au parcours (e2e `meetings.spec.ts` vert). Réserve : MC36-C-1, plafond `count` non verrouillé par un test (mutation M3 survivante). Mineurs : MC36-C-2 (relevé faussé : double compte, plages hors bornes), MC36-C-4 (message illimité), MC36-C-5 (exception par fichier et script sans test), MC36-C-6 (documentation), MC36-C-7 (S-3 en partie : quatre captures de K). Information : MC36-C-3 (sécurité : même niveau que la levée des déclencheurs), MC36-C-8.

## Suites données par la coordination (2026-10-02)

- Verdict accepté : **levée sous réserves**, aucun bloquant. Les deux commits relus (`19531e0`, `69c3959`) sont intégrés au moment C MC36 avec leurs suites (commit `41446df`, 2026-10-03), vérifiées par la coordination (tests et mutations ci-dessous) et non relues de nouveau par un relecteur indépendant :
  - **MC36-C-1** (réserve) : test « plage élargie à une vraie lacune » ajouté ; la mutation M3 (sans plafond `count`) est désormais détectée.
  - **MC36-C-2** : plages bornées à [1, plus haut numéro], regroupées quand elles se chevauchent, chaque groupe plafonné à ses numéros absents ; test « plage dupliquée, plages hors des numéros attribués » (une vraie lacune reste signalée). Mutations Q1 à Q5 (sans plafond, sans bornes, sans plafond de groupe, message illimité, sans regroupement) : 5 sur 5 détectées.
  - **MC36-C-4** : trois plages au plus dans le message, puis « et N autre(s) plage(s) » ; seules les plages qui expliquent des numéros absents sont citées.
  - **MC36-C-5** : exception limitée aux noms `retiredStationEventRanges` et `RetiredStationEventRange` par `import { … }` (réexportation, `import *`, autre nom, autre fichier refusés) ; `tests/unit/check-boundaries.test.ts` lance le script sur un arbre témoin (9 cas) ; deux mutations du script détectées.
  - **MC36-C-6** : `docs/ARCHITECTURE.md` mentionne l'exception ; registre : la partie « message du contrôle d'intégrité » de `UC42.citations-anciennes-equipe` est notée faite, le remplacement des citations reste prévu.
  - **MC36-C-7** : relance à K (option `hideNotifications` sur les quatre captures de `sync-move-leave.spec.ts`), puis S refera les cinq captures.
  - MC36-C-3 (sécurité : contrôle de cohérence, pas une preuve contre un administrateur du fichier) et MC36-C-8 : notés ; le §9.1 point 8 de `docs/CONTRACTS.md` reçoit la phrase sur la limite.
