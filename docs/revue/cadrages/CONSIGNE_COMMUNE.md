# Consigne commune des cadrages (lecture seule)

Contexte : dépôt ProjectOS Desktop, branche de travail courante = assemblage \`claude/scr-integration\` (lot séance + compte rendu déjà intégré, vérifié). Tu travailles en LECTURE SEULE : aucun fichier modifié, aucun commit, aucun push, aucune pull request, aucun npm install, aucun test lancé. Tu peux lire (Read, Grep, Glob) et exécuter des commandes de lecture git (git log, git show, git grep, git diff, git merge-tree, git for-each-ref refs/remotes/origin) : toutes les branches distantes sont déjà en local (127 branches origin/*).

Documents de référence à lire d'abord (courts) : docs/revue/RECADRAGE_2026-10-25.md (décisions du propriétaire RC-1 à RC-24, mot pour mot), docs/revue/PLAN_V1_RECADREE_2026-10-25.md, docs/revue/ETAT_REEL_2026-10-25.md, docs/chantiers/controle/PROCEDURE.md et docs/chantiers/controle/REGISTRE_RESPONSABILITES.md (qui possède quels fichiers/fonctions), docs/chantiers/TABLEAU_DE_BORD.md (ce qui vient d'être fait).

Règles : CLAUDE.md du dépôt (vérité et traçabilité : sépare décision confirmée / hypothèse / proposition / résultat vérifié / point ouvert ; n'invente aucune règle métier ; la méthodologie Exempleville est un pack facultatif ; chaque fonction a un seul responsable ; cherche dans les branches NON INTÉGRÉES avant d'affirmer qu'une fonction manque). Toute affirmation sur le code cite fichier:ligne. Estimations de lignes/heures = hypothèses, dis-le. Le propriétaire veut des sessions économiques (modèle Sonnet, une seule relecture, pas de suite complète) et ne veut pas réveiller les grosses sessions de domaine (CF, SD, UC08, AP, SEC, STU, SAV, PIL) : ne propose pas de les relancer, propose des sessions neuves à périmètre étroit.

## Format du rapport de cadrage

Écris le rapport dans `docs/revue/cadrages/CADRAGE_<ID>.md` (français, sections courtes), seul fichier que tu modifies, et pousse-le sur ta branche. Sections obligatoires :
1. **Décisions du propriétaire citées** (RC-n, citation courte).
2. **Existe déjà** (fonction, preuve fichier:ligne).
3. **Manque** (après recherche dans le code ET les branches non intégrées ; indique la commande de recherche utilisée).
4. **Branches non intégrées pertinentes** (branche, apport, commits).
5. **Mission proposée** (autonome, testable, 1500 caractères max, preuve d'exécution exigée, sans suite complète).
6. **Fichiers à attribuer** + **fichiers partagés à risque** (avec responsable du registre et état du responsable).
7. **Décisions requises** (question, recommandation, bloquant oui/non) ; `peut_demarrer_sans_decision` oui/non.
8. **Dépendances** (autres chantiers à intégrer avant), **estimation** (lignes, heures d'agent ; hypothèses), **risques**.
9. **Auto-critique** : essaie de réfuter ton propre cadrage (fidélité mot pour mot aux décisions RC ; « manque » réellement absent partout ; fichiers complets) et corrige-le avant de pousser.
