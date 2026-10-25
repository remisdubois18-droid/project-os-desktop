# Cadrage P2-COMM — Espace « Communications » (prêt à copier-coller)

- **Session** : cadrage en lecture seule, branche `claude/cad-p2-comm` (base `52d7312`, qui contient `claude/scr-integration`).
- **Repères** : **[D]** décision du propriétaire ; **[V]** vérifié par lecture du code (fichier:ligne) ; **[H]** hypothèse ; **[P]** proposition ; **[O]** point ouvert.
- Rien n'a été exécuté (lecture seule) : aucun résultat de test ici.

## 1. Décisions du propriétaire citées

| Id | Citation |
|---|---|
| RC-6 [D] | « projetOS doit réaliser la mise en forme et le fond de la communication pour que le chef de projet n'est plus qu'a faire un copier coller » |
| RC-9 [D] | « c'est au chef de projet de le définir il faut donc avoir un espace dédié ou l'utilisateur défini ceux qu'il veut, et on peut avoir des communication standard que tous les projets peuvent utiliser en exemple […] mais il faut avoir le maximum » |
| RC-10 [D] | « laisser le choix a l'utilisateur » (format de collage) |
| RC-15 [D] | « oui je pense qu'il faut le rajouter » (relances et alertes dans « Communications ») |
| RC-12 [D] | pas d'intégration messagerie/Teams : « les entreprises on déja tout d'installer de leur côté » |
| RC-19/20 [D] | le compte rendu est généré par bouton à partir des saisies, sans IA (déjà livré) |

## 2. Existe déjà [V]

- **Modèles documentaires génériques** : catalogue de 3 modèles neutres (`generique.note`, `.compte_rendu`, `.suivi`), `src/core/documents/library.ts:30,32,49,64`. Ce sont des **fichiers Word à emplacements** (`{{titre}}`), pas du texte copiable.
- **Résolution de valeurs depuis les données du projet** : `resolveScalar`, `buildRenderModel`, `sampleRenderModel` dans `src/core/documents/sources.ts:290,373,416` (valeur absente signalée, jamais inventée, UC-25).
- **Compte rendu** : sections générées (`buildMinutes`, `minutes.ts:162`), texte intégral `minutesText` (`minutes.ts:170`), versions publiées figées, export HTML et DOCX (`meetings.exportMinutes`, `contracts/api/meetings.ts:423` ; `minutes-print.ts:22`, `minutes-docx.ts:42,56`).
- **Retards** : `computeCockpit(...).overdue` (`src/core/domain/cockpit.ts:101,128`), règle unique réutilisée par l'interface (`renderer/components/overdue.tsx:13`). Aussi décisions attendues, prochaine action, prochaine réunion (`cockpit.ts:36-45`).
- **HTML imprimable** sans script : `printHtml` (`print-html.ts:60`).
- **Mécanique de module** : un module backend = une ligne dans `src/backend/modules/registry.ts` + migrations propres (ex. `meetings/migrations.ts:1-5`) ; un module d'interface = une ligne dans `src/renderer/features/registry.ts`.

## 3. Manque [V]

Recherches : `git grep -n -i "communication" -- src` (une seule occurrence, un libellé de méthode `cinq-temps-1.0.0.ts:95`) ; `git grep -n "writeText\|ClipboardItem" -- src` (seul presse-papiers : `src/main/secret-clipboard.ts`, réservé aux secrets) ; `git for-each-ref refs/remotes/origin | grep -i -E "comm|rappel|relance|alert|notif"` (seulement cette branche) ; `git log --all --grep=communication` (uniquement le commit de recadrage `836ccab`). Aucune branche non intégrée ne contient de travail sur cette fonction.

- Aucun espace « Communications », aucun type « communication » défini par l'utilisateur, aucun stockage.
- Aucun texte de communication (mail, Teams, texte brut) : tout l'existant produit des fichiers (Word/HTML), pas du texte à coller.
- Aucune bibliothèque de communications standard.
- Aucun mécanisme de copie vers le presse-papiers pour du contenu non secret, ni choix de format à la copie.
- Aucune rédaction de relance ou d'alerte à partir des retards (les retards ne sont qu'affichés).

## 4. Branches non intégrées pertinentes

| Branche | Apport | Verdict |
|---|---|---|
| `claude/chantier-pil-pilotage-cr` (PIL-CR-0/1/2, fiche §4.5-4.6 `docs/chantiers/PIL-pilotage-comptes-rendus.md:474,537`) | Contrat d'un compte rendu Word/PDF par modèle Word | **Remplacé** par cet espace [D, RC-6 ; lecture C du recadrage] ; aucun code livré (« PIL-CR en attente du contrat », fiche l. 119). Ne pas relancer. |
| `claude/chantier-sd-documents` | Documents en équipe | Hors périmètre (arrêté, RC-3). |

Commits précis non relevés : pas d'apport de code à reprendre, donc pas nécessaire.

## 5. Mission proposée (≈1 400 caractères)

**Nom : COM-1.** Session neuve, Sonnet, une relecture, pas de suite complète. Créer l'espace « Communications » d'un projet.
1) Noyau pur `src/core/communications/` : modèle = titre + objet + blocs de texte avec variables `{{…}}` (projet, date, avancement, retards, décisions attendues, prochaine réunion, prochaine action, auteur) résolues depuis `computeCockpit` et les champs du projet ; variable absente signalée « à compléter », jamais inventée ; 4 rendus : texte brut, mail (objet + corps), Teams (Markdown simple), riche (HTML collable dans Word). Bibliothèque standard en code (≥ 12 communications génériques, proposées en D1, sans règle Exempleville), listes de retards en puces.
2) Module backend `communications` : table des communications définies par le chef de projet (créer, copier un standard, modifier, archiver), portée projet, migration propre, droits : lecture/modification du projet.
3) Interface : onglet « Communications » : choisir/créer, aperçu avec valeurs réelles, choix du format, bouton « Copier » (texte + HTML dans le presse-papiers). Le compte rendu entre comme communication standard « Compte rendu » qui **reprend** la version publiée (`minutesText`), sans second générateur.
Preuve exigée : test unitaire des 4 rendus et des variables absentes ; test d'intégration (créer/copier/modifier/archiver, droits) ; parcours e2e sur l'application assemblée avec un projet en retard : le texte copié (lu dans le presse-papiers) contient les retards réels. Pas de notification, d'envoi ni de planification.

## 6. Fichiers

**À attribuer à COM-1 (nouveaux, [H] estimation)** : `src/core/communications/**`, `src/core/contracts/api/communications.ts`, `src/backend/modules/communications/**` (dont `migrations.ts`), `src/renderer/features/communications/**`, essais `tests/**/communications*`, fiche `docs/chantiers/COM-communications.md`, `docs/guide/` (une page).

**Fichiers partagés à risque** :
| Fichier | Responsable au registre | État |
|---|---|---|
| `src/core/contracts/api/index.ts` (une ligne) | coordination (journal des contrats) | disponible |
| `src/core/access/catalog.ts` (droits des méthodes `communications.*`) | file UC08/SD/AP (ordre de passage) | sessions en PAUSE : passage à demander à la coordination |
| `src/backend/modules/registry.ts`, `src/renderer/features/registry.ts` (une ligne chacun) | coordination | disponible |
| `tests/unit/migrations-frozen.test.ts` | coordination (partagé CF/AP) | à mettre à jour avec la migration |
| `src/core/meetings/minutes.ts` (lecture seule de `minutesText`) | SCR/C | pas de modification prévue |
| `docs/chantiers/controle/REGISTRE_RESPONSABILITES.md` | coordination | nouvelles lignes `COM.*` ; ligne `UC32.compte-rendu-fichier` (PIL) à requalifier (D4) |

## 7. Décisions requises

| # | Question | Recommandation | Bloquant |
|---|---|---|---|
| D1 | Liste des communications standard (brouillon à valider, jamais une règle) : point d'avancement, compte rendu de réunion, convocation de réunion, ordre du jour, demande de décision, relance d'action en retard, alerte de retard (jalon/projet), alerte de risque, demande d'information, lancement de projet, clôture de phase, clôture de projet, bilan/point mensuel, changement de planning, escalade, remerciements/fin de mission | Valider ou barrer des lignes ; la session part de ces 16 | Non (la session livre la liste telle quelle ; modifiable) |
| D2 | Qui peut les définir : par projet seulement, ou aussi « mes communications » réutilisables dans tous mes projets (RC-9 : « tous les projets peuvent utiliser en exemple ») | Standards fournis en code (tous projets) + communications définies **par projet** ; réutilisation = « copier dans un autre projet » | Non |
| D3 | « Word » à la copie : collage riche (HTML) dans Word, ou génération d'un fichier `.docx` | Collage riche pour la v1 (le fichier Word du compte rendu existe déjà) ; fichier `.docx` générique reporté | Non |
| D4 | Statut de PIL-CR : confirmer l'abandon et requalifier la ligne `UC32.compte-rendu-fichier` | Oui, abandon (RC-6) ; ligne rendue à COM | Non |
| D5 | Variables disponibles : seulement les données du projet (pas d'adresses de messagerie ni de noms issus d'un annuaire) | Oui : la session ne crée aucune liste de destinataires | Non |

`peut_demarrer_sans_decision` : **oui** (aucun bloquant ; D1 à D5 se tranchent pendant ou après la tranche).

## 8. Dépendances, estimation, risques

- **Dépendances** : aucune intégration préalable obligatoire (le lot séance + compte rendu est déjà dans la base). Souhaitable : passage de la coordination sur `catalog.ts` avant la livraison.
- **Estimation [H, non mesurée]** : 700 à 1 100 lignes (dont bibliothèque ≈ 250, tests ≈ 300), 6 à 10 h d'agent ; cohérent avec 8 à 12 % de quota du plan.
- **Risques** :
  1. Le presse-papiers riche (`navigator.clipboard.write` avec HTML) n'a **jamais été essayé** dans l'application Electron assemblée (seul précédent : secrets) ; à prouver par l'e2e, sinon ajouter une méthode `shell` (fichier partagé `shell-handlers.ts`) [O].
  2. Rendu collé dans Outlook/Teams/Word réels non vérifiable en environnement ; l'essai réel revient au propriétaire (limite à écrire).
  3. Dérive vers un second générateur de compte rendu : bornée par la règle « reprend `minutesText` ».
  4. Tentation de planifier/envoyer (RC-15 dit : notification de bureau est **un autre élément**, hors COM-1).
  5. Libellés des standards = contenu rédactionnel que le propriétaire peut contester (D1).

## 9. Auto-critique

- **Fidélité aux RC** : RC-9 (espace dédié, définies par l'utilisateur, standards en exemples, maximum) → points 2 et bibliothèque ; RC-10 (choix) → 4 rendus ; RC-15 (relance/alerte) → variables retards + 2 standards ; RC-6 (copier-coller, pas de diffusion) → aucune fonction d'envoi. « Teams » et « Word » viennent du brief, pas des citations RC : signalé en D3.
- **« Manque » réellement absent** : recherche du terme et du presse-papiers dans `src` et les 127 branches distantes (aucun travail hors PIL-CR conçu). Possible faux négatif si une fonction porte un autre nom (« note de diffusion », « gabarit mail ») : `git grep -n -i "mailto\|gabarit" -- src` n'a pas été exécuté sur toutes les branches [O, faible risque].
- **Correction apportée à la première rédaction** : COM-1 initial incluait l'envoi par mailto et les rappels programmés ; retirés car contraires à RC-6/RC-12 et distincts de la notification de bureau (RC-15, autre élément).
- **Points non vérifiés** : granularité des droits (une méthode `communications.*` par action est une hypothèse alignée sur `catalog.ts`) ; le nombre de 16 standards est une proposition, pas une exigence.
- **Fichiers** : la liste ci-dessus inclut registre, catalogue des droits, test des migrations figées ; pas d'autre fichier partagé identifié.
