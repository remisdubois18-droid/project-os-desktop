# Reprise de recette Windows du 2026-10-05 sur `eef4ffcf` et premier essai de nuit : tri et suites de la coordination

- **Source** : rapport de l'agent de recette sur le poste du propriétaire, publié sur `claude/recette-windows` :
  - commit `373872e` : reprise (édition initiale) ;
  - commit `ce2e014` : premier essai de nuit, publié automatiquement par `scripts/windows/nuit.ps1` (« ÉCHEC ») ;
  - commit `16f5f25` : essai de nuit observé et clôture de la reprise.

  Fichiers : `rapports/2026-10-05-eef4ffcf-reprise.md` (164 lignes), `rapports/2026-10-05-eef4ffcf-preuves/`,
  `rapports/2026-10-05-eef4ffcf-captures/`, `rapports/2026-10-05-2127-f8f649db.txt` et `DERNIER.txt`.
- **Copie reçue** : le propriétaire a aussi remis le rapport (2026-10-05 vers 19:35Z). Contenu identique à celui de
  `16f5f25` (comparaison faite, aux fins de ligne près).
- **Versions testées** : reprise sur `eef4ffcf` (0.8.0, `N07` = 18 ; assemblage du moment C MC74, livraison
  LIV-20261005-1740). Essai de nuit sur `f8f649db` (assemblage du moment C MC76, livraison LIV-20261005-1840).
- **Tri** : fait par la coordination le 2026-10-05 entre 19:30Z et 20:00Z. Rien n'a été rejoué sous Windows par la
  coordination. Les constats viennent du rapport ; l'interprétation de la coordination est marquée [H], ce qu'elle a
  vérifié elle-même [V].
- **Confidentialité** : contrôlée par la coordination sur les fichiers publiés depuis `373872e` : le nom du compte n'y
  figure pas (masqué en `<COMPTE_ANONYMISE>`). Aucune adresse électronique. L'installateur n'est pas publié.
- **Aucun verdict global** : l'agent n'en attribue pas, la coordination non plus. Le jugement d'usage revient au
  propriétaire.

## Ce qui passe (rapport, non rejoué)

| Domaine | Constat |
|---|---|
| Corrections du 2026-10-05 | RW2-K-1 à RW2-K-3, MC50-K-3, MC50-K-5, MC48-K-1, QA-04 et M6 (EC-59, journal CSV en français) confirmées OK sous Windows. |
| Vérifications automatiques | Dépendances, types et frontières OK. Unitaires : 2 769 réussis, 1 échec, 69 ignorés (369 s). |
| Parcours Electron | 102 réussis, 1 ignoré, sur les sources, le paquet et l'application installée. |
| Suite qualité | 36 réussis, 1 ignoré, aucun échec (QA-04 réussit normalement). |
| Installateur | Construit en 44 s. Installation silencieuse OK (code 0). Empreinte `A63E0C06…4EA14F1E`. `app.asar` identique entre paquet et installation. Non signé (R-47). |
| W2 (EC-60) | Créations à 238, 250 et 333 caractères refusées avec un message clair, rien dans le dossier visé. Ouvertures à 250 et 333 : VALIDATION. Restauration à 333 : VALIDATION, rien écrit. |
| Parcours B, C, F sur l'application installée | 16 lignes OK : import de méthode, modèles Word, DOTX, XLSX, versions externes (Word fermé et Word ouvert), relecture d'une version en lecture seule, Note générique, agenda ICS écrit, suivi Excel et connexion appliquée, modification XLSX relue. |
| K10 (deux postes) | Document et réunion absents sur le poste B, comme annoncé. Point local sur la boucle locale, arrêté ensuite. |
| Recette de nuit | Copie masquée, clone dédié, publication sans mot de passe, tâche à 02:00 avec réveil et limite de 3 h, publication automatique avec un auteur neutre, confidentialité vérifiée. |
| Clôture | Sauvegarde personnelle d'un espace vérifiée et restaurée comme copie, originaux intacts ; instances fictives et point fermés. |

## Écarts et suites

| N° | Constat (rapport) | Responsable | Suite |
|---|---|---|---|
| W2-ouvrir-238 (EC-60) | Ouvrir un espace déplacé dans un dossier de 238 caractères : « Erreur interne inattendue » (`INTERNAL`). Reproduit sur copie et profil neufs, puis dans l'interface. À 250 et 333 : VALIDATION. | COORD | [H] À 238, `workspace.sqlite` (255 caractères) s'ouvre et se lit, mais le journal `workspace.sqlite-journal` (263) dépasse la borne d'un chemin Windows à la première écriture, hors du bloc expliqué. La création à 238 rend d'ailleurs « La base de données de l'espace n'a pas pu être créée » (même cause, déjà expliquée). [V] Reproduit sous Linux par un lien vers un emplacement absent à la place du journal : lecture possible, `SQLITE_CANTOPEN` à la première écriture, `INTERNAL` avant correction. **Corrigé** (`86a4085`, moment C MC78) : tout échec du système dans l'ouverture est expliqué (VALIDATION, verrou libéré) ; une erreur du logiciel reste `INTERNAL`. À revérifier sous Windows (§0.5 de `docs/RECETTE_WINDOWS_AGENT.md`). |
| 1a-4, 1b | `tests/integration/workspace-chemin-long.test.ts:26` : VALIDATION rendu, mais `details.code` vaut `ENOENT` sous Windows, l'essai attend `ENAMETOOLONG`. | COORD | **Corrigé** (`86a4085`) : un nom de dossier du chemin au-delà de 255 (caractères sous Windows, octets ailleurs) rend `ENAMETOOLONG` et « Chemin trop long pour le système », quel que soit le code du système ; le code d'origine reste dans `details.systemCode`. Même règle que le magasin des contenus (K). À revérifier sous Windows. |
| Nuit-5a | Premier essai de nuit (`f8f649db`) : échec des essais unitaires, arrêt avant les parcours ; le script ne garde pas le détail. | COORD | [H] Au moins l'échec connu de `workspace-chemin-long.test.ts:26`, présent dans `f8f649db` ; d'autres échecs ne sont pas exclus (11 fichiers de code et d'essais changés depuis `eef4ffcf`, verts sous Linux). **Corrigé** (`79853b7`) : le rapport nomme désormais les essais en échec et leur cause (au plus 60 lignes ; sortie complète gardée sur le poste ; publication toujours masquée). Vérifié sous PowerShell 7 (Linux), pas sous Windows PowerShell 5.1 : la prochaine nuit le montrera. |
| RW2-K-4 | Composant de 300 caractères : VALIDATION partout, même motif commun, mais préfixe propre à l'opération (Lecture, Nettoyage, Dépôt, Écriture). | — | Pas un défaut : l'attente « même message » du document de recette était trop stricte. Le préfixe nomme l'opération par choix de K (revue MC66-K) ; le motif commun est la règle et le remède. Attente corrigée dans `docs/RECETTE_WINDOWS_AGENT.md`. |
| W2-restaurer-333 | Refus sans écriture, mais le message évoque un support retiré (`ENOENT`) plutôt que la longueur du chemin. | — | Information. [P] Citer la longueur du chemin dans le refus de la restauration, comme pour l'espace. Non fait ; à attribuer selon le registre (sauvegarde et restauration). |
| C-3 | Un message de Word sur un document mal nommé par un pilote de l'agent (encodage) reste ouvert. | Propriétaire | Pas un défaut du produit (pilote de recette). Cliquer « OK » dans ce message. |

## Ce qui reste au propriétaire (HUMAIN — non fait)

Repris du rapport, sans changement :

- **Word** (B6, B12, F2, F6, F8) : dire si Word demande une réparation ; le marqueur surligné ; Fichier → Informations
  sur la Note générique (auteur et société vides ?) ; regarder les documents issus du DOTX, de l'ODT et du RTF.
- **Excel** (C5, F4, F9, F10, M6-visuel) : réparation, gras, formules du suivi et du classeur généré ; exports XLSX,
  ODS et CSV ; journal en français.
- **PowerPoint** (F7) : texte généré, réparation éventuelle.
- **Calendrier** (C2) : `agenda-essai.ics` place-t-il A-1 le 5 octobre 2026 en journée entière ? Sans créer de compte.
- **Micro** (E5 à E12) : confirmer un vrai micro (pas un périphérique virtuel), puis reprendre la capture avec écoute.
- **Win+V** (J11) : ouvrir soi-même l'historique et dire si la valeur fictive y reste après le délai.
- **Dialogues** (A1, F11, H1) : pages de l'installateur, confirmation de remplacement, progression avant mise à jour.
- **Non fait faute d'accord** (facultatif) : SmartScreen, veille d'une minute (W8), affichage à 150 % (W10), pare-feu (W12).

## Suites de la coordination

- Correctifs `86a4085` et `79853b7` relus par un relecteur indépendant (**levée sous réserves**), puis intégrés
  (fusion `4dd0f6c`) après `npm run verify` vert sur l'assemblage : 2846 tests réussis, 36 ignorés ; 102 e2e réussis,
  1 ignoré (moment C MC78, `docs/chantiers/controle/revues/2026-10-05-moment-C-MC78.md`).
- Réserves de la relecture : base en lecture seule ou disque plein, encore « Erreur interne » (MC78-CO-1) ; refus du
  système pendant la sauvegarde préalable à une mise à jour de l'espace, encore « Erreur interne » ; sous Windows, un
  espace créé entre environ 198 et 234 caractères pourrait échouer ainsi à sa première mise à jour [H] (MC78-CO-2).
  **Corrigées** (`530a949`, `dc2e708`, `87771ec`), relues par deux relecteurs (levées sous réserves mineures), intégrées
  (fusion `5ea7d98`) après `npm run verify` : 2850 tests réussis, 36 ignorés ; 102 e2e réussis, 1 ignoré (moment C MC79,
  `docs/chantiers/controle/revues/2026-10-05-moment-C-MC79.md`). Le rapport de nuit cite aussi les causes (`TypeError`…)
  et masque le nom DNS du poste et les domaines.
- La prochaine nuit (02:00, heure de Paris) prendra l'assemblage le plus récent : son rapport dira si les essais
  unitaires passent sous Windows et, sinon, lesquels échouent.
- EC-60 reste ouvert jusqu'à la revérification W2 sous Windows.

## Recette de nuit du 2026-10-06 sur `cfcafd63` (02:00 heure de Paris, publiée à 02:14, `f5cb7bd`)

- **Ce qui passe** : dépendances, types, frontières. Unitaires : 2 770 réussis, 70 ignorés, 5 échecs. L'essai
  `workspace-chemin-long:26` (ENOENT sous Windows) ne figure plus parmi les échecs. Le rapport nomme désormais les
  essais en échec et leur cause : l'extrait (MC78, MC79) fonctionne sous Windows PowerShell 5.1. Confidentialité
  contrôlée par la coordination : aucun nom de compte dans les fichiers publiés.
- **Deux échecs de la coordination** (essais neufs de MC79, `workspace-chemin-long`, sauvegarde préalable) :
  « instantané refusé… » et « défaut du logiciel… ». [H] Sous Windows, le dossier temporaire de la sauvegarde d'un
  espace de plus de 200 caractères dépasse la borne d'un chemin avant l'instantané : le refus vient plus tôt (VALIDATION
  expliquée), ce que ces essais n'attendaient pas ; cause confirmée par le relecteur (`mkdtempSync` refusé). Essais corrigés (`e957c32`), relus (levée sous réserves mineures), intégrés (fusion `06bd88b`) après `npm run verify` : 2850 réussis, 36 ignorés ; 102 e2e réussis, 1 ignoré (moment C MC80).
- **Trois délais dépassés** : `recordings-shares` MC43-M-3 (135 s pour 60 s permis) et MC44-M-2 (166 s), et
  `extensions-schedule` « épuisement » (46 s pour 20 s). [V] Essais inchangés depuis la première recette ; 1,2 s, 2,8 s
  et 2,9 s sous Linux ; réussis lors de la reprise de jour sur `eef4ffcf` (unitaires en 369 s). Cette nuit, l'étape des
  unitaires a duré environ 14 minutes. [H] Collision avec la maintenance automatique de Windows (02:00 par défaut :
  analyse antivirus, optimisation), juste après `npm ci`. Pas de livraison à M ni à N tant que ce n'est pas vérifié.
  [P] Déplacer la tâche de nuit (`installer-nuit.ps1 -Heure 03:30`, choix du propriétaire sur son poste) et relancer
  ces trois essais de jour.
- **Arrêt avant les parcours** : le script s'arrête au premier échec ; les parcours e2e, l'installateur et
  l'installation de nuit n'ont pas tourné. L'application installée reste celle de la reprise (`eef4ffcf`).
