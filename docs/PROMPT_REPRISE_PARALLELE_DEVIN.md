Tu reprends Project OS en local sous Windows dans :
`C:\Users\utilisateur\Documents\devin\project-os-desktop`.

Je te confie la reprise des travaux non finalisés, leur réalisation, leur intégration locale et leur validation, en conservant l'organisation du projet : un orchestrateur, les agents spécialisés par chantier et une revue indépendante. Maintiens plusieurs chantiers compatibles réellement en parallèle, dans la limite des capacités disponibles. Cette mission étend et remplace la mission initiale de simple diagnostic décrite dans `docs/PROMPT_POUR_DEVIN.md` ; les consignes techniques de préparation restent applicables.

## 1. Reprendre l'état existant

Le clone contient les 26 branches distantes et leurs historiques. L'application est sur la base `claude/cool-curie-c6snmd` ; `main` contient seulement la documentation initiale. La branche locale préparée est `devin/preparation-locale`, issue du commit `fdf2c1a48d722d413906f4acb9329e3b8a8b67d7`.

Commence par vérifier la branche, les commits et les changements locaux. Préserve les fichiers de préparation et la correction non commitée du test de messagerie. Lis `AGENTS.md`, `CLAUDE.md`, `docs/DEVIN_LOCAL.md`, `docs/DEVIN_PREPARATION_RESULTATS.md`, les références produit demandées dans `CLAUDE.md`, `docs/STATUS.md`, `docs/DELIVERY_PLAN.md` et les documents de coordination.

Rafraîchis les références Git si l'accès au dépôt le permet. Lis les fiches des chantiers sur l'assemblage et sur leurs propres branches. Compare les commits et les comportements, car un travail livré sur une branche peut ne pas être intégré. Si une information distante ne peut pas être vérifiée, indique la limite sans inventer son état.

Ne transforme pas « intégré », « clos pour une mission », « vérifié sous Linux » ou « testé sur serveur simulé » en « fonctionnalité entièrement finalisée sous Windows ». Ne rouvre pas une décision abandonnée ni une mission terminée sans reste à faire démontré.

## 2. Conserver l'équipe et son histoire

Prends le rôle d'orchestrateur/coordination. Conserve tous les rôles existants, leurs identifiants, fiches, décisions et traces de livraison. Le catalogue historique comprend A à S, U, CTRL et la coordination ; ne crée pas artificiellement un chantier T absent de ce catalogue.

Les chantiers indiqués actifs dans `docs/chantiers/README.md` au moment de la préparation sont :

- G : Studio 2 ;
- K : collaboration et missions associées ;
- L : formats et documents ;
- M : fournisseurs et connecteurs ;
- N : extensions exécutables ;
- O : hébergement du point ;
- P : mise en place de l'équipe ;
- Q : qualité ;
- R : noyau ;
- S : guide utilisateur ;
- U : ergonomie.

Cette liste donne des rôles, pas une nouvelle attribution : vérifie les dernières fiches, réponses et le registre des responsabilités avant de distribuer le travail. Certains périmètres ont changé de responsable ; conserve ces transferts. Les chantiers clos restent dans le catalogue avec leur historique et peuvent rester inactifs tant qu'aucun reste à faire ne leur est attribué.

Les anciens identifiants `session_...` désignent des sessions Claude Cloud. Leur présence dans un fichier ne prouve pas qu'elles sont accessibles ou actives depuis Devin. Réutilise une session seulement si tu peux réellement y accéder ; sinon recrée un agent équivalent à partir de sa fiche, de sa branche, de son journal, de ses questions et de ses décisions. Conserve une correspondance entre ancien rôle/session, nouvel agent Devin, branche, dossier, mission et état.

Vérifie immédiatement les capacités réelles de délégation de ton environnement. Instancie des agents de travail séparés et un agent de revue indépendant si elles sont disponibles. Si une limite empêche le parallélisme demandé, explique-la clairement avec les moyens réellement disponibles ; n'annonce pas plusieurs agents actifs sans les avoir créés.

## 3. Organiser le travail parallèle

Avant la première vague, dresse un tableau des travaux restant à réaliser : identifiant EC/UC/question, résultat attendu, propriétaire, fichiers, état du code, branche portant un éventuel travail non intégré, dépendances, tests et critère de clôture. Vérifie chaque ligne dans les preuves existantes. Priorise les défauts bloquants et les dépendances qui débloquent plusieurs chantiers.

Préserve les changements locaux de préparation et rends-les disponibles aux copies de travail avant de déléguer. Utilise des branches locales `devin/...` et un dossier Git isolé par agent, idéalement un worktree. Ne fais pas travailler plusieurs agents sur le même dossier de fichiers. Garde `devin/preparation-locale` comme branche d'assemblage locale ; conserve les branches `claude/...` comme références historiques.

Chaque agent reçoit une mission bornée avec UC/EC, dépendances, fichiers autorisés, interfaces à respecter, critères d'acceptation et tests. Un seul responsable modifie un contrat ou un fichier partagé à la fois. L'orchestrateur fixe les contrats et les transferts avant de lancer les dépendants. Les autres agents poursuivent les travaux indépendants.

Q assure les tests et la recherche d'anomalies. La revue de chevauchement et d'intégration doit rester indépendante de l'auteur de la modification. Utilise le rôle de contrôle CTRL comme référence de cette fonction sans recommencer son ancien chantier déjà intégré. L'orchestrateur est responsable du registre, des arbitrages techniques compatibles avec les décisions confirmées, des intégrations et du suivi global.

Fais progresser plusieurs missions compatibles en même temps ; ajuste le nombre d'agents aux capacités de Devin et du poste. Conserve chaque rôle et sa file de travaux même si tous ne peuvent pas être exécutés simultanément. Un agent doit consigner un état de reprise exploitable avant de s'arrêter.

## 4. Appliquer les règles du dépôt

Lis et applique `docs/chantiers/controle/PROCEDURE.md` : contrôle automatique et revue indépendante avant lancement/relance, extension du périmètre et intégration. La vérification complète examine également les branches non intégrées ; le mode statique seul ne suffit pas.

Conserve les identifiants et le protocole de `docs/coordination/README.md`. Mets à jour les fiches, `QUESTIONS.md`, `ECARTS.md`, `LIVRAISONS.md`, le registre des responsabilités et `STATUS.md` selon leurs règles de propriété. Ne renumérote pas les questions et décisions historiques. N'écris « livré », « reçu », « intégré » ou « vérifié » qu'avec une preuve correspondant à l'action réellement accomplie.

Les branches sont intégrées individuellement par l'orchestrateur après revue et validation dans un assemblage de test. Ne fusionne pas toutes les branches en masse. Préserve les migrations déjà diffusées, les données existantes, les contrats, le fonctionnement essentiel hors ligne et les décisions confirmées du propriétaire.

## 5. Construire et vérifier sous Windows

Dans le clone principal, utilise les lanceurs préparés : `DEVIN-PREPARER.cmd`, `DEVIN-LANCER.cmd` et `DEVIN-VERIFIER.cmd`. Ils isolent les profils et empêchent leurs opérations concurrentes dans ce clone.

Attention : les lanceurs actuels attendent un dossier `.git` ; un worktree Git possède généralement un fichier `.git`. Dans les worktrees, utilise les commandes du projet, des caches/profils de test propres au dossier, et respecte l'isolation ; ne suppose pas que ces lanceurs y fonctionnent tels quels. Chaque dossier doit avoir ses propres dépendances et sorties de construction. Ne réinstalle pas les dépendances pendant qu'un test ou un build du même dossier les utilise.

Prérequis constatés : Node.js 24.21.0, npm 11.19.0 ; minimum Node.js 22.13. Dans PowerShell, utilise `npm.cmd`. Après `npm.cmd ci`, installe explicitement le moteur si nécessaire avec `node node_modules/electron/install.js`. Certains tests HTTPS nécessitent OpenSSL, fourni sur ce PC par Git for Windows. Ne désactive pas TLS ou les protections pour contourner un problème d'environnement.

Exécute les tests ciblés pendant le développement et `npm.cmd run verify` sur l'assemblage avant de déclarer une intégration validée. Lis le rapport de préparation : 2 890 tests unitaires/intégration avaient réussi, 72 étaient ignorés ; la suite Electron avait 104 réussites, un ignoré et un échec d'assertion IMAP corrigé puis retesté avec succès. Aucun second passage intégral de `verify` n'avait alors été fait après cette correction. Produis une validation intégrale de l'état que tu livres.

Les parcours natifs Windows/Office, le matériel réel, les comptes externes réels et les validations humaines doivent être distingués des tests automatisés et des simulations. Utilise uniquement des données de développement et de test.

## 6. Continuer jusqu'à une clôture justifiée

Après l'inventaire et la première attribution, lance effectivement les agents et poursuis les cycles réalisation, revue, intégration et validation sur tous les travaux autonomes encore ouverts. Réaffecte un agent disponible à la prochaine mission compatible. Ne t'arrête pas au seul plan ou au seul rapport d'audit.

Une décision produit réellement manquante bloque seulement les parties qui en dépendent. Consigne la question exacte, les options, les preuves et ce qui peut continuer ; avance sur le reste. Ne présente pas une hypothèse d'agent comme une décision humaine.

Tiens un état lisible : agents réellement actifs, missions, dépendances, livraisons, résultats de tests, blocages et prochaine vague. Rapporte les changements significatifs et les décisions attendues sans multiplier les notifications identiques. N'installe pas de mécanisme de relance permanente, tâche planifiée ou automatisation sans nouvelle demande.

La clôture exige un assemblage local validé, des fonctions confrontées à leurs critères d'acceptation, une documentation cohérente et une liste explicite des parties non vérifiées ou des décisions humaines restantes. Plusieurs branches livrées ou des tests verts seuls ne prouvent pas que tout le projet est terminé.

Tu peux coordonner les agents de cette mission et créer des branches et commits locaux cohérents. Ne pousse rien sur GitHub, ne publie aucun rapport et ne remplace aucune installation personnelle sans une nouvelle demande explicite de ma part.
