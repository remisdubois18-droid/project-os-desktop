# AUD-4 — Audit avant diffusion : réunions, imports et connecteurs existants

**Statut** : actif · **Décision** : D-216 (2026-11-13) · **Branche** : `claude/aud-4-reunions-imports` · **Tête auditée** : `1404b236`
**UC** : UC-29 à UC-35 (réunions), UC-06 (imports), UC-39 (connecteurs existants).

## Périmètre (étape 0)

Fichiers que ce lot peut corriger : `src/core/meetings/**`, `src/backend/modules/meetings/**` et `src/renderer/features/meetings/**`
(hors enregistrements et transcription) ; `src/core/imports/**`, `src/backend/modules/imports/**`, `src/renderer/features/imports/**` ;
`src/core/connectors/**`, `src/backend/modules/connectors/**` (hors connecteurs par familles), `src/renderer/features/connectors/**`
(hors `SyncPanel.tsx`) ; essais neufs `tests/**/aud-4-*` et essais existants du domaine (rendus exacts, jamais affaiblis).

**Hors périmètre, jamais corrigé ici** : grille des droits, équipe complète (SD), connecteurs par familles (CF, en pause), méthodes
fournies figées, fichiers d’un autre domaine AUD, de FIN-A (synchronisation, enregistrements) et de FIN-D (documents, formats).
La garde de 3 lignes de `imports/service.ts` (`readSource`, refus du `.mpp` binaire) est intégrée par ORCH : non dupliquée.

## Parcours à éprouver

1. Réunion : préparer (ordre du jour, participants, pièces jointes), tenir (notes, propositions d’actions et de décisions), clore
   (contrôle des présences, dérogation), compte rendu (brouillon, publication, correction versionnée), projet clos ou archivé,
   réunion annulée ou supprimée puis restaurée.
2. Imports : CSV, XLSX, MPX, XML de projet ; refus clairs des formats non pris en charge ; aperçu sans écriture, empreinte, lot annulable.
3. Connecteurs déjà livrés (UC-39) : création, vérification, analyse, application, historique.

## Angles

(1) lecture du code et des cas limites (vide, très long, accents, doublons, suppression puis annulation, projet clos, compte en lecture,
coffre verrouillé, espace rouvert) ; (2) essais existants et mutations ; (3) parcours à l’écran en e2e (Electron réel) ;
(4) mots à l’écran, erreurs muettes, refus faits à l’écran mais pas au serveur, données perdues.

## Journal des défauts

| Réf. | Défaut (preuve) | Essai rouge | Correctif | Mutation |
|---|---|---|---|---|
| AUD-4-1 | Imports : « valeur(s) », « option(s) inconnue(s) », « inconnu(e) », « colonne(s) reconnue(s) » dans les messages et l’écran | `tests/unit/aud-4-mots.test.ts` (imports) rouge sur `d94efee` | `c8bd870` (`plural`, « valeur inconnue ») ; attendus exacts mis à jour (`cell-read`, `imports-formats-extra`, e2e `connectors.spec`) | correctif retiré : 3 essais rouges, constaté |
| AUD-4-2 | Connecteurs : une cinquantaine de « (s) » (raisons de politique, résumés d’historique, avertissements de coupure, badges de la liste, rapport d’application) | idem (connecteurs), 52 occurrences | `fc9244f` ; attendus exacts mis à jour dans 13 fichiers d’essais du domaine | correctif retiré : 17 essais rouges, constaté |
| AUD-4-3 | Imports : apostrophe droite dans les messages de lecture MPX (« s'arrête ici », « n'est pas lu ») et vCard (« hors d'une fiche », « jusqu'à ») | `tests/unit/aud-4-mots.test.ts` (apostrophes), rouge sur `25d8939` | `7bb4020` ; attendu exact de `imports-bornes-totales` mis à jour | correctif retiré : 3 essais rouges, constaté |
| AUD-4-4 | Imports : tout titre écrit en lettres non latines (cyrillique, chinois, grec, arabe) ou en ponctuation seule (« !!! », « ??? ») est ramené à « vide » pour la comparaison : toutes les lignes après la première sont écartées « doublon (même titre) », et à la réimportation chacune est rapprochée du premier objet (risque d’écrasement d’un objet par un autre). Reste volontairement égal : « C++ » et « C# » (comparés « c » : règle d’alerte de doublon, la personne garde la décision « créer ») | `tests/integration/aud-4-imports-ecritures.test.ts` (2 essais), rouge (doublons à tort) | `4516fcc` (même cause que AUD-4-5) | correctif retiré : 3 essais rouges, constaté |
| AUD-4-5 | Connecteurs : deux colonnes non latines dans la configuration d’un tableur d’échange sont refusées « utilisée deux fois » (même cause : noms de colonnes ramenés à « vide ») | `tests/integration/aud-4-connecteurs-colonnes.test.ts`, rouge (« utilisée deux fois ») | `4516fcc` : forme de comparaison propre à l’import (`convert.ts`, lettres et chiffres de toutes les écritures, ponctuation seule comparée telle quelle) | idem : correctif retiré, les 3 essais rouges |
| AUD-4-6 | Imports : l’écran d’import affiche « Le lecteur ODB est qualifié uniquement pour Debian 13 amd64. (PLATFORM_UNSUPPORTED) » (clé technique entre parenthèses ; sur tout poste non Debian 13, donc sous Windows) | `tests/unit/aud-4-odb-message.test.ts` (3 essais) et balayage de `aud-4-mots.test.ts`, rouges sur `c287e01`/le commit suivant | ce commit : `statusError` retire la clé de la phrase d’état (elle reste dans `code`) | correctif retiré : 3 essais rouges, constaté |

Trous d’essais trouvés par mutation (sans défaut de code) : le refus d’un point d’ordre du jour repris d’un élément d’un autre projet, ou supprimé (`addAgendaPoint`), laissait tous les essais du domaine verts ; essai ajouté `tests/integration/aud-4-reunions-points.test.ts`, les deux mutations sont tuées. Mutations jouées sur les réunions : 15 ; 12 tuées d’emblée, 2 équivalentes (le contrôle zod en amont rend inutile le contrôle du motif de rejet ; `derogationReason` est tué avec les essais `scr-` et `sm20`), 1 tuée avec `scr-a4-fingerprint` (brouillon périmé).

## Demandes

- **AUD-4-D1 (formats, FIN-D)** — `src/core/imports/mspdi.ts:211` rend « (n élément(s)) » ; `tests/unit/formats-pieces.test.ts` (FIN-D) l’attend tel quel. Correctif proposé : `plural(n, 'élément', 'éléments')` et mise à jour de cet essai. Non corrigé (essai d’un autre domaine). Tolérance écrite dans `tests/unit/aud-4-mots.test.ts`.
- **AUD-4-D2 (grille des droits / sauvegarde, AUD-5)** — `meetings/service.ts:1106` rend « malgré n alerte(s) à vérifier » ; `access/service.ts:2644` et `backup/audit.ts:846` relisent ce libellé **tel quel** pour réduire les résumés d’historique (essai `acces-fuites-historique.test.ts`). Changer le mot dans un seul des trois fichiers casse la réduction. Correctif proposé, à faire d’un bloc par leurs responsables : accord par `plural` aux trois endroits et aux deux essais (`meetings-edge`, `acces-fuites-historique`). Non corrigé. Tolérance écrite dans l’essai.
- **AUD-4-D3 (noyau, AUD-2)** — `src/core/domain/text.ts` : `normalizeLabel` et `src/core/meetings/similarity.ts` (`tokens`, découpe sur `[^a-z0-9]+`) réduisent à vide tout texte non latin. Pour les réunions : aucune alerte de doublon ni de contradiction pour des propositions écrites en cyrillique, chinois, grec ou arabe (similarité toujours 0). Non corrigé ici : `tests/unit/text-normalisation.test.ts` fige l’ancien comportement sur un corpus grec et japonais (« sens inchangé ») et ne peut pas être modifié par ce lot. Correctif proposé : découpe `/[^\p{L}\p{N}]+/u` après `foldText`, avec mise à jour décidée de l’essai d’équivalence. Les autres appelants de `normalizeLabel` (`access/service.ts`, `values.ts`, `documents/auto-bindings.ts`, `people-context.tsx`) sont à examiner par leurs responsables ; l’import et les connecteurs ont maintenant leur propre forme de comparaison (AUD-4-4 et AUD-4-5).
- **AUD-4-D4 (SyncPanel, FIN-A)** — `SyncPanel.tsx` (lignes 101, 172, 223 à 225, 409) garde « ligne(s) », « décision(s) », « enregistrement(s) », « valeur(s) » ; l’historique du connecteur et le rapport de politique, eux, sont accordés : mots différents d’un écran à l’autre pour la même synchronisation. Correctif proposé : `plural(...)` comme dans `pending-rows.ts`, et mise à jour des attendus e2e `connectors.spec`, `connectors-rapprochement.spec`, `connectors-webdav.spec` qui les citent (lignes « appliquée … ligne(s) reportée(s) »).
- **AUD-4-D5 (lecteurs ODB et Access ; essais FIN-D)** — les messages des erreurs **levées** du lecteur ODB (`odb.ts:32`, tous les refus) et d’Access/ODB (`PROTOCOL_INVALID`) finissent par « (CLÉ_TECHNIQUE) » ; une cinquantaine d’assertions (`imports-odb.test.ts`, `imports-access.test.ts`, `documents-one.test.ts`) attendent la clé dans le message. Correctif proposé : message sans clé et assertions sur `details.reason` (déjà renseigné pour ODB). Non corrigé : trop d’essais à réécrire, dont ceux de FIN-D ; la phrase d’**état** montrée à l’écran est corrigée (AUD-4-6).

## Limites

Rien n’a été vu par une personne ni exécuté sous Windows ; les vérifications sont des essais automatiques (Linux, conteneur).
