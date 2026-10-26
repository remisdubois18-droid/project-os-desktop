# DOC-V7 — Mise à jour de STATUS.md et du guide d'après la vérification V7 finale

- **Branche** : `claude/doc-v7-statut-guide` (depuis `claude/scr-integration`, rapports V7 finals inclus)
- **UC** : UC-02, UC-03, UC-06, UC-25, UC-30, UC-39, UC-42
- **État** : livré le 2026-10-26 (session DOC-V7), poussé sur `claude/doc-v7-statut-guide`, sans pull request ; lancé par ORCH (vague 28)
- **Source** : `docs/revue/VERIFICATION_V7A_FINAL_2026-10-26.md`, `VERIFICATION_V7B1_FINAL_…`, `VERIFICATION_V7B2_FINAL_…` (preuves sur la tête finale) et `VERIFICATION_V7A_2026-10-26.md` à `V7B2` (passe anticipée) ; `docs/chantiers/TABLEAU_DE_BORD.md` (sections « 2026-10-26 ») ; fiches CONN-S1a, S1a2, S1a3, S1b, S2a, S2b, S2c, S2d, S3a, S3b, S3c, SCR-E4, E5a, E5b, E5c, E5d, P4C, P4D, P4E, P4F, P4G, REP-IMP (étape 0), REP-IMP-2 à REP-IMP-5 ; `docs/DECISIONS.md` D-31 à D-45 ; `docs/conception/CONNECTEURS_LEADERS_MARCHE_2026-10-26.md`
- **Estimation** [H] : 1,5 à 3 $.

## Mission

CLAUDE.md : « Mets à jour la documentation si l'architecture ou le statut change. N'annonce jamais “terminé” sans preuve d'intégration sur le produit assemblé. » Depuis DOC-V6 (2026-10-25), l'assemblage `claude/scr-integration` a reçu : l'écran public et les diapositives de la séance (UC-30), le dossier partagé à l'accueil et sur un poste neuf (UC-02, UC-25), l'avertissement de restauration et l'essai de réalignement (UC-03, UC-42), les profils d'import par fichier de neuf outils et la clé de ticket (UC-06), les garde-fous des connecteurs et les descripteurs Redmine, GitLab auto-hébergé et OpenProject (UC-39), la réplication des imports entre postes (UC-06, UC-42).

1. **`docs/STATUS.md`** : pour chaque UC de la liste ci-dessus, mettre à jour la ligne (état, tranche, responsable, preuve, limites) **d'après les preuves, pas d'après les intentions**. « vérifié (Linux) » = parcours e2e réussi dans l'application assemblée ; une fonction seulement prouvée en intégration vitest reste « intégré » ; une fonction sans e2e est écrite comme telle. Cite pour chaque preuve la commande ou le fichier d'essai et le rapport V7 final (SHA vérifié écrit dans le rapport). Garde les limites existantes et **ajoute celles de ce lot**, sans les adoucir :
   - Composants facultatifs absents dans l'environnement de vérification : OneNote (6 essais vitest + `documents-one.spec.ts:18`), Access, ODB (4 essais e2e ignorés : `extensions-host` bac à sable non-root, `imports-access`, `imports-odb` ×2) ; trousseau système / DPAPI et exécutable empaqueté non vérifiés (`vault.spec.ts:89` ignoré) ; Windows et deux vrais PC non qualifiés.
   - **Connecteurs REST (Redmine, GitLab auto-hébergé, OpenProject)** : « testé sur serveur simulé » seulement, jamais essayé sur une instance réelle ; lecture seule ; Azure DevOps Server : connexion directe **non réalisée** (documentation officielle inaccessible depuis l'environnement, WIQL en POST hors moteur), son profil d'import par fichier existe avec colonnes [N].
   - **Profils d'import par fichier** : colonnes lues dans le code pour Redmine, OpenProject et GitLab ; **[N] (non lues à la source, écrites de mémoire de la documentation)** pour Jira, Microsoft Project, Smartsheet, Asana, monday.com et Azure DevOps Server ; fichiers d'essai fabriqués ; recette sur export réel à faire par le propriétaire.
   - **Réplication des imports** (UC-06, UC-42) : les éléments, le lot et la clé de ticket sont partagés avec l'équipe ; le **fichier source ne quitte jamais le poste** ; un lot de plus de 4 Mio de paramètres est **refusé en équipe** (rien n'est importé) ; une ligne dont l'élément a changé ailleurs est **ignorée et comptée** au compte rendu ; un lot importé avant cette version n'existe que sur son poste ; `BackendApp.dispatcher` public (impact limité au processus principal) ; conditions 2 et 3 de la règle 5 non ré-imposées au rejeu (plan cru, droits de l'auteur).
   - **Écran public et diapositives** : limites de la fiche `SCR-E5c` et du tableau de bord (validation légère du champ `diapo`, `pdfBase64` jusqu'à 50 Mio, `publicScreen.*` hors catalogue, jamais vu par un humain).
   - **Dossier partagé** : restauration « comme copie » refusée (avertie avant coup) ; réalignement prouvé à deux postes ; chemins UNC, casse et chemins longs Windows non vérifiés.
   - Aucun écran de ce lot n'a été vu à la main par un humain ; le modèle de communication « grosse passe » des 16 modèles reste à faire avec le propriétaire.
2. **`docs/guide/etats.md`** : aligner chaque état recopié sur la ligne correspondante de `docs/STATUS.md` (c'est STATUS.md qui fait foi).
3. **Chapitres du guide** : corrige uniquement les phrases **devenues fausses** par ce lot et que tu peux établir par le code ou les rapports : par exemple `09-reunions-enregistrements.md` (« il n'y a pas de visionneuse de diapositives intégrée… » alors que les diapositives sont rendues dans la séance et à l'écran public ; le micro réel et Windows), `12-connecteurs-assistants.md` (liste des outils offerts), `10-import.md` (cohérence avec la réplication), `08-documents-modeles.md`. N'invente aucune fonction ; si une phrase ne peut pas être corrigée sans inventer, laisse-la et dis laquelle et pourquoi.
4. **Références** : fais passer `node docs/guide/verifier-guide.mjs` au vert (0 écart). Le commit de référence cité par README.md, etats.md et chaque chapitre doit être un commit **connu de git** dont `docs/STATUS.md` a le même tableau que l'actuel : commite d'abord `STATUS.md`, puis cite ce commit dans le commit suivant.
5. Ne modifie aucune ligne UC que le lot n'a pas touchée, sauf l'alignement de `etats.md` sur `STATUS.md`. Recompte « Lecture du tableau » par programme.

## Fichiers attribués (seuls modifiables)

- `docs/STATUS.md` (uniquement les lignes UC citées, la phrase de mise à jour et le recomptage ; passage accordé le 2026-10-26 par ORCH, P-6)
- `docs/guide/etats.md`, `docs/guide/README.md` (uniquement l'alignement sur `docs/STATUS.md` et la référence de commit ; passage accordé le 2026-10-26 par ORCH, P-6)
- `docs/guide/08-documents-modeles.md`, `docs/guide/09-reunions-enregistrements.md`, `docs/guide/10-import.md`, `docs/guide/12-connecteurs-assistants.md` (uniquement les phrases devenues fausses par ce lot et les citations de STATUS.md ; passage accordé le 2026-10-26 par ORCH, P-6) ; `docs/guide/01-installer-demarrer.md` à `07-portefeuille.md`, `11-extensions.md`, `13-comptes-equipe.md` à `15-communications.md` (uniquement la référence de commit et les citations de STATUS.md)
- `docs/chantiers/DOC-V7-statut-et-guide.md`

## Journal

2026-10-26 — Fiche écrite par ORCH (moment A/B). Preuves : V7a-final (vitest complet), V7b1-final et V7b2-final (e2e complets), sur la tête finale.
2026-10-26 — Contrôle de départ : branche `claude/doc-v7-statut-guide` à `9f1753b` (rapports V7 finals et fiche présents, aucun `git fetch` nécessaire) ; lecture de CLAUDE.md, fiche, rapports V7a/V7b1/V7b2 finals (SHA vérifié `2147f299`), fiche DOC-V6, tableau de bord (sections du 2026-10-26), `DECISIONS.md` D-31 à D-45.
2026-10-26 — Décision des états : e2e réussi (V7b1/V7b2) pour l'écran public, les diapositives, le dossier partagé à l'accueil et à la restauration sur poste neuf, les profils Jira/Asana/Redmine et le numéro de ticket, le parcours Redmine (serveur simulé) ; sans e2e (intégration vitest) : réplication des imports, jonction d'équipe avec dossier réglé, réalignement avec dossier réglé, profils Microsoft Project/Smartsheet/monday.com/OpenProject/GitLab/Azure DevOps Server, descripteurs GitLab et OpenProject. Aucun état de ligne ne change.
2026-10-26 — `docs/STATUS.md` : 7 lignes UC (02, 03, 06, 25, 30, 39, 42) précédées d'un paragraphe daté avec preuves et limites ; phrase « Mis à jour le … » complétée ; « Lecture du tableau » recomptée par programme (36 « vérifié », 5 « intégré », 1 « en développement », soit 42, inchangé) avec limites du lot et décisions D-31 à D-37 reportées. Commit `a3cf35e` (`STATUS.md` seul).
2026-10-26 — Guide : référence `a3cf35e` dans README.md (date 2026-10-26, branche), `etats.md` et les 14 chapitres ; chapitre 09 : phrase « pas de visionneuse de diapositives intégrée » corrigée, note du micro réalignée sur STATUS.md, ligne d'état de l'écran public et des diapositives ajoutée ; chapitre 08 : « Reste à faire : restauration en copie » remplacé par la décision D-44 et les non-vérifiés ; chapitre 10 : lignes d'état des profils d'outil et de l'import en équipe ; chapitre 12 : lignes d'état des connexions directes Redmine, GitLab, OpenProject et des connexions non réalisées. `etats.md` : aucun état à réaligner (aucune ligne n'a changé d'état).
2026-10-26 — `node docs/guide/verifier-guide.mjs` → sortie 0 : « 119 images citées ; 42 états identiques à STATUS.md ; 45 citations retrouvées ; 25 extraits du produit retrouvés ; référence a3cf35e ». `node scripts/controle/check-overlaps.mjs --statique` → « Verdict : aucun chevauchement trouvé ».

## Demandes au coordinateur

(aucune pour l'instant)

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; aucune suite de tests à lancer (documentation) sauf `node docs/guide/verifier-guide.mjs` et `node scripts/controle/check-overlaps.mjs --statique`.
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Ne décide aucune règle métier à la place du propriétaire ; sépare dans ton compte rendu : décision confirmée, hypothèse, proposition, résultat vérifié, point ouvert (CLAUDE.md).
- Pas de pull request. Pousse sur ta branche. Rends : UC mis à jour, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts.
- Le journal de cette fiche reçoit une ligne par étape.
