# Mission : reprise de la recette Windows de « Project OS » (après celle du 2026-10-05)

> Prompt à donner tel quel à l'agent (ChatGPT ou autre) qui travaille sur le PC Windows du propriétaire.
> Rédigé par la coordination le 2026-10-05 vers 08:40Z. Révision minimale : `ec39a26` (branche `claude/cool-curie-c6snmd`).

Tu reprends la recette Windows de **Project OS** sur ce PC. Une recette complète a déjà été faite le 2026-10-05 sur la
révision `755e5bf3` ; son rapport est sur la branche `claude/recette-windows` du dépôt
`https://github.com/remisdubois18-droid/project-os-desktop`. Depuis, des corrections ont été faites sous Linux,
jamais vérifiées sous Windows. Le propriétaire n'est pas développeur. Tu constates, tu prouves, tu signales ; tu ne
valides rien à sa place. Rédige tout en français.

## Avant tout

1. Clone neuf du dépôt dans un dossier de travail à toi (pas dans un dossier du propriétaire), branche
   la branche candidate désignée explicitement pour cette campagne. Note le SHA complet attendu et celui exécuté ; aucune branche historique par défaut.
2. Lis dans ce clone `docs/RECETTE_WINDOWS_AGENT.md` :
   - **§1 (règles impératives) : elles s'appliquent entièrement** ;
   - §0.3 (recette de nuit) et §0.4 (ce qu'il faut revérifier) ;
   - les phases citées plus bas ;
   - §8 (rapport et publication).
3. Rappels de §1 :
   - compte Windows jetable ou VM dédiée pour le binaire installé, dossiers connus et registre compris ; `PROJECT_OS_*` est ignoré en empaqueté et ne prouve pas l’isolation ;
   - n'ouvre, ne copie, ne migre jamais un espace ou une sauvegarde du propriétaire ;
   - ne modifie ni le code du produit ni ses tests ;
   - ne publie jamais l'installateur, un jeton ou un fichier Office brut ;
   - le nom du compte Windows ne doit apparaître dans aucun fichier publié.
4. Avant de remplacer l'installation de Project OS de ce PC, demande au propriétaire s'il a **sauvegardé ses propres
   espaces** (menu « Sauvegarde et restauration » → « Créer une sauvegarde… » dans sa version actuelle). Sans sa
   réponse « oui », n'installe rien ; fais seulement ce qui tourne sur les sources (partie 1, étapes a et b).

## Partie 1 — Revérifications automatiques (§0.4)

a. **Option B complète** (phase 1 de `RECETTE_WINDOWS_AGENT.md`) : `scripts\windows\verifier-windows.ps1`, puis
   les trois parcours e2e (sources, paquet, application installée). Attendu :
   - **aucun test en échec** ; relève les nombres exacts (sous Linux : 2760 réussis, 36 ignorés ; sous Windows,
     davantage d'essais sont ignorés : 69 le 2026-10-05) ;
   - e2e : 97 réussis et 1 ignoré, dans chacune des trois suites.
b. **Lignes du tableau du §0.4**, une par une, avec le détail demandé dans la colonne « Attendu ». En particulier :
   - RW2-K-1 à RW2-K-4 ;
   - essais jamais exécutés sous Windows ;
   - QA-04 : suite qualité, plus aucune marque « échec attendu ».
c. **M6 et W2** (§0.4) sur l'application installée : export CSV du journal, puis espaces aux chemins de 238, 250 et
   333 caractères (création, ouverture, restauration). Relève chaque message exact. « Erreur interne inattendue »
   est un `ÉCART`.
d. **K10, partie document** (phase 3, K), non faite le 2026-10-05.

## Partie 2 — Contrôles avec le propriétaire (verdicts `HUMAIN`)

Tu prépares, tu ouvres, tu montres ; **c'est le propriétaire qui juge**. Écris sa réponse mot pour mot. S'il est
absent ou ne répond pas : `HUMAIN — non fait`. Ne décide jamais à sa place.

1. **Word, Excel, PowerPoint** : refais dans un profil fictif les parcours B1 à B12, C1 à C5 et F1 à F11 (phase 3).
   Puis ouvre chaque fichier généré devant le propriétaire et demande-lui :
   - Word ou Excel affiche-t-il un message de réparation ?
   - La mise en forme est-elle correcte (gras, formules, marqueur surligné « Valeur absente » du rédacteur) ?
   - Dans Fichier → Informations, l'auteur et la société sont-ils vides (B12) ?
   - L'événement de `agenda-essai.ics` est-il en journée entière à la bonne date (C2) ?
2. **Micro réel** (E5 à E12) : seulement si le propriétaire confirme un **vrai** micro (pas le micro virtuel Steam) et
   reste présent. Suis la phase 3, E. C'est lui qui écoute le fichier `.webm` (E9).
3. **Presse-papiers** (J11) : demande au propriétaire d'ouvrir lui-même Win+V et de dire si le jeton fictif y
   figure encore. Toi, ne lis jamais l'historique du presse-papiers.
4. **Dialogues de Windows** : pages de l'installateur, demande de confirmation au remplacement d'un export (F11),
   progression de la mise à jour d'un espace (H1). Le propriétaire regarde et dit ce qu'il voit.
5. **Facultatif, seulement avec son accord explicite** : mise en veille d'une minute (W8), affichage à 150 % (W10).
   Invite du pare-feu (W12) : « Annuler », jamais « Autoriser » sans décision du propriétaire.

## Partie 3 — Rapport, puis recette de nuit

1. **Rapport** selon le §8 :
   - fichier `rapports/<date>-<révision>-reprise.md` ;
   - section « Corrections du 2026-10-05 revérifiées » en tête ;
   - un tableau par partie (N°, action, attendu, observé, verdict `OK`, `ÉCART`, `BLOQUÉ`, `HUMAIN` ou `NON FAIT`,
     preuve) ;
   - journaux en copies masquées (`<COMPTE_ANONYMISE>`) ;
   - `DERNIER.txt` mis à jour.

   Publie sur `claude/recette-windows` seulement, sans demande de fusion. Remets aussi une archive au propriétaire.
2. **Recette de nuit** : applique le §0.3 en entier, après la publication du rapport. Son premier point est le
   contrôle de la **copie masquée** par `scripts\windows\anonymiser.ps1`, plus le fichier brut. Ajoute au rapport la
   section « Recette de nuit » (verdict de chaque point, heure du premier essai, commit publié) et republie.
3. **Fin** : dis au propriétaire en quelques lignes ce qui passe, ce qui échoue, et ce qui reste à faire par lui.


Mise à jour du 2026-10-12 : lancer `verifier-windows.ps1 -CompteJetable -RevisionAttendue <SHA-complet>` dans cet environnement jetable. Les scripts nocturnes exigent aussi `-Branche` explicite. Conserver les SHA-256 de l’installateur et du app.asar construit/installé. Aucune nouvelle recette Windows n’a été exécutée par la correction cloud.
