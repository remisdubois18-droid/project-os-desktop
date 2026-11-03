# Mission du propriétaire — Studio de méthodes (2026-11-03)

Texte transmis par le propriétaire à ORCH le 2026-11-03, reproduit **tel quel** (seule la mise en forme Markdown des titres est
ajoutée). C'est la demande de référence du chantier Studio de méthodes ; les décisions qui en découlent sont inscrites dans
`docs/DECISIONS.md`, l'état et le plan dans les autres fichiers de `docs/studio/`.

---

MISSION — CONCEVOIR, DÉVELOPPER,

Tu es responsable de bout en bout de la conception et du développement du module Studio de méthodes, depuis l'analyse de l'existant jusqu'à une version intégrée, testée, documentée et prête à être utilisée réellement.
Tu dois agir successivement comme :

* architecte logiciel ;
* architecte fonctionnel ;
* UX/UI designer ;
* concepteur de modèle de données ;
* développeur senior ;
* expert sécurité ;
* expert migration et compatibilité ;
* ingénieur QA ;
* responsable de release ;
* rédacteur de documentation utilisateur et technique.

Tu dois raisonner comme si ce module devait devenir une fonction structurante et durable de ProjetOS, utilisée pendant plusieurs années et susceptible d'accueillir des méthodes projet totalement différentes de la méthode DSI actuelle.
Le résultat attendu n'est pas une démonstration ni une maquette isolée.
Le résultat final doit être :
un Studio de méthodes réellement intégré à ProjetOS, permettant à un utilisateur non informaticien de concevoir, modifier, tester, publier et faire évoluer une méthode projet sans modifier de code ni de fichier technique.

## 1. PRINCIPE FONDAMENTAL

La règle structurante du développement est :
Une méthode est une donnée. ProjetOS est le moteur qui l'interprète.
Le moteur de ProjetOS ne doit donc pas dépendre :

* du nombre de phases ;
* du nom des phases ;
* du nombre de jalons ;
* du nombre de livrables ;
* des codes actuels de la DSI ;
* d'une criticité imposée ;
* de règles métier codées spécialement pour la méthode DSI.

La méthode DSI doit devenir une méthode parmi d'autres, même si elle reste la méthode de référence fournie avec ProjetOS.
Toute méthode valide produite par le Studio doit pouvoir être exécutée par ProjetOS sans modification du code applicatif.

## 2. OBJECTIF UTILISATEUR

L'utilisateur cible n'est pas un développeur.
Il sait généralement :

* comment fonctionne son organisation ;
* quelles sont les grandes étapes de son projet ;
* quels documents sont nécessaires ;
* quelles validations sont attendues ;
* quelles réunions doivent avoir lieu ;
* quelles règles particulières s'appliquent.

Il ne doit PAS avoir besoin de comprendre :

* JSON ;
* base de données ;
* API ;
* identifiants techniques ;
* BPMN ;
* machine à états ;
* expressions logiques complexes ;
* programmation ;
* scripts ;
* syntaxe informatique.

Le Studio doit traduire les intentions métier en données exploitables par ProjetOS.

## 3. PRINCIPE UX

Le Studio doit respecter le principe :
Simple par défaut, puissant lorsque nécessaire.
Un utilisateur doit pouvoir créer une méthode simple sans jamais voir les fonctions avancées.
Exemple :

1. créer une méthode ;
2. créer 5 étapes ;
3. ajouter quelques livrables ;
4. définir deux validations ;
5. tester ;
6. publier.

Les fonctions suivantes ne doivent apparaître que lorsqu'elles sont utiles :

* criticité ;
* règles conditionnelles ;
* champs personnalisés ;
* conditions de passage ;
* dépendances ;
* responsabilités ;
* dérogations ;
* logique avancée.

Appliquer systématiquement la divulgation progressive.

## 4. VOCABULAIRE UTILISATEUR

Toute l'interface doit utiliser un français simple.
Privilégier par exemple :

* Méthode ;
* Étape ;
* Point de validation ;
* Document / Livrable ;
* Réunion ;
* Règle ;
* Condition ;
* Essayer ma méthode ;
* Publier ;
* Nouvelle version ;
* Copier ;
* Archiver.

Éviter dans l'interface utilisateur les termes techniques tels que :

* node ;
* edge ;
* trigger ;
* workflow engine ;
* state machine ;
* rollback ;
* schema ;
* payload ;
* hook ;
* expression ;
* handler.

Le vocabulaire technique peut exister dans le code et la documentation développeur, mais pas dans l'expérience utilisateur normale.

## 5. RÈGLE ABSOLUE AVANT DE CODER

Ne jamais commencer directement par développer le Studio.
Tu dois d'abord comprendre ProjetOS.
Avant toute modification :

1. identifier le ou les dépôts réellement concernés ;
2. identifier la version actuellement considérée comme référence ;
3. lire la documentation existante ;
4. analyser l'architecture ;
5. analyser le modèle de données ;
6. identifier comment les méthodes sont actuellement représentées ;
7. identifier comment un projet est associé à une méthode ;
8. identifier comment ProjetOS interprète aujourd'hui :
   * phases ;
   * jalons ;
   * livrables ;
   * réunions ;
   * criticité ;
   * règles ;
   * documents ;
   * formulaires ;
9. rechercher tout comportement codé en dur ;
10. identifier les dépendances techniques ;
11. identifier les migrations nécessaires.

Ne jamais supposer qu'un dépôt contient le code applicatif simplement parce qu'il porte le nom ProjetOS.
Si un dépôt contient uniquement de la documentation ou de la conception :

* le signaler ;
* identifier où se trouve réellement l'application ;
* ne pas inventer du code absent.

## 6. PHASE 0 — INVENTAIRE ET ÉTAT DES LIEUX

Produire avant tout développement :

### 6.1 Architecture actuelle

Documenter :

* technologies ;
* structure du projet ;
* composants principaux ;
* persistance ;
* modèle de données ;
* système de fichiers ;
* moteur de méthodes ;
* système de documents ;
* sécurité ;
* gestion des versions ;
* système de sauvegarde ;
* import/export ;
* tests existants ;
* packaging ;
* processus de publication.

### 6.2 Cartographie du fonctionnement actuel

Expliquer clairement :
Méthode → Projet → Phase → Jalons → Livrables → Réunions → Règles → Documents.
Identifier ce qui est :

* générique ;
* spécifique à la méthode DSI ;
* codé en dur ;
* configurable ;
* incomplet ;
* fragile.

### 6.3 Dette technique

Identifier :

* duplication ;
* couplage fort ;
* données métier dans le code ;
* dépendances circulaires ;
* formats difficiles à migrer ;
* composants obsolètes ;
* problèmes de sécurité ;
* absence de tests ;
* problèmes de performance.

Classer :

* Bloquant ;
* Important ;
* Amélioration.

## 7. PHASE 1 — ANALYSE FONCTIONNELLE

Définir précisément les objets nécessaires au Studio.
Au minimum :

**Méthode**

* identifiant stable ;
* nom ;
* description ;
* auteur ;
* origine ;
* état ;
* version ;
* date de création ;
* date de publication ;
* méthode parente éventuelle.

**Étapes**
Chaque méthode possède de 1 à N étapes.
Une étape possède :

* nom ;
* description ;
* ordre ;
* couleur ou identification visuelle ;
* conditions d'entrée éventuelles ;
* conditions de sortie éventuelles.

**Points de validation**
Une étape peut contenir :

* aucun point de validation ;
* un point ;
* plusieurs points.

Chaque point peut être :

* informatif ;
* obligatoire ;
* bloquant ;
* dérogeable.

**Livrables**
Chaque livrable possède au minimum :

* nom ;
* description ;
* étape ;
* point de validation éventuel ;
* catégorie ;
* obligation ;
* modèle documentaire éventuel.

**Réunions**
Définir :

* nom ;
* objectif ;
* étape ;
* point de validation éventuel ;
* participants ou rôles ;
* obligation éventuelle.

**Criticité**
Une méthode peut :

* ne pas utiliser de criticité ;
* utiliser plusieurs niveaux ;
* utiliser une grille ;
* utiliser des règles de calcul.

Ne jamais imposer les niveaux DSI à toutes les méthodes.

**Règles**
Une méthode peut contenir des règles conditionnelles.
Exemple :
Si [criticité] [est] [Critique] alors [Analyse de risques] [devient obligatoire].

**Champs de projet**
Permettre à une méthode de demander des informations complémentaires nécessaires à ses règles.
Exemples :

* contient des données personnelles ;
* budget ;
* fournisseur externe ;
* type de projet ;
* exposition Internet.

**Versions**
Toute méthode publiée est immuable.
Une modification crée une nouvelle version.

## 8. PHASE 2 — ÉTUDE DES SOLUTIONS EXISTANTES

Étudier les mécanismes UX et fonctionnels de solutions existantes pertinentes.
Au minimum :

* Process Street ;
* Pipefy ;
* Tallyfy ;
* monday.com ;
* Jira ;
* Notion.

Pour l'architecture technique ou les modes avancés :

* React Flow ;
* Node-RED ;
* autres composants open source pertinents si nécessaire.

Pour chaque solution :

1. identifier les mécanismes intéressants ;
2. identifier ce qu'il ne faut surtout pas reproduire ;
3. identifier ce qui peut être transposé dans ProjetOS ;
4. vérifier la licence avant toute réutilisation de code.

## 9. RÈGLES DE PROPRIÉTÉ INTELLECTUELLE

Ne jamais copier du code sans vérifier précisément sa licence.
Pour toute dépendance ou code externe utilisé :
documenter :

* projet ;
* URL ;
* licence ;
* version ;
* usage dans ProjetOS ;
* contraintes ;
* obligations de redistribution.

Si la licence permet clairement :

* utilisation ;
* modification ;
* redistribution ;

le composant peut être envisagé.
Si la licence est incompatible, incertaine ou restrictive :
ne pas copier le code.
Il est autorisé d'étudier :

* les mécanismes ;
* les interactions ;
* les concepts UX ;
* les comportements observables ;

puis de développer une implémentation ProjetOS indépendante.
Ne jamais utiliser de reverse engineering illégal ou de code propriétaire récupéré sans droit.

## 10. PHASE 3 — ARCHITECTURE CIBLE

Avant de développer, produire une architecture cible.
Le Studio doit être séparé en plusieurs couches.
Exemple conceptuel :

```
STUDIO
   ↓
Définition de méthode
   ↓
Validation
   ↓
Version publiée
   ↓
Moteur ProjetOS
   ↓
Instance projet
```

Le Studio ne doit pas directement modifier les projets.
Il produit une définition de méthode.
Le moteur ProjetOS interprète cette définition.

## 11. MODÈLE DE DONNÉES

Créer un modèle suffisamment générique pour accueillir :

* méthode ;
* version ;
* étapes ;
* activités ;
* jalons / points de validation ;
* livrables ;
* réunions ;
* criticités ;
* formulaires ;
* champs ;
* règles ;
* rôles ;
* documents ;
* permissions ;
* métadonnées.

Le modèle doit être :

* versionné ;
* extensible ;
* sérialisable ;
* exportable ;
* validable ;
* migrable ;
* indépendant de l'interface graphique.

Prévoir dès le départ une propriété de version de schéma.
Exemple conceptuel :

```
schemaVersion
methodVersion
```

Ne jamais mélanger les deux.

## 12. IDENTIFIANTS

Tous les objets doivent posséder des identifiants techniques stables indépendants du nom affiché.
Renommer :
« Cadrage »
en :
« Étude préalable »
ne doit pas casser :

* les règles ;
* les documents ;
* les projets ;
* les liens ;
* les historiques.

## 13. PHASE 4 — CONCEPTION UX DU STUDIO

Le Studio doit au minimum comporter les espaces suivants.

**A. Galerie de méthodes**
Afficher :

* méthodes fournies par ProjetOS ;
* méthodes utilisateur ;
* méthodes archivées éventuellement.

Actions :

* utiliser ;
* ouvrir ;
* dupliquer ;
* créer ;
* archiver ;
* exporter.

## 14. CRÉATION D'UNE MÉTHODE

Proposer quatre chemins :

* **Adapter une méthode existante** — Choix recommandé.
* **Créer avec un assistant** — Questions métier simples.
* **Importer** — Depuis un format compatible ou un document lorsque possible.
* **Créer vide** — Pour utilisateurs expérimentés.

## 15. ASSISTANT DE CRÉATION

L'assistant doit poser progressivement les questions nécessaires.
Exemple :

1. Comment s'appelle votre méthode ?
2. À quels projets s'applique-t-elle ?
3. Quelles sont vos grandes étapes ?
4. Certaines étapes doivent-elles être validées ?
5. Quels documents sont indispensables ?
6. Quelles réunions sont nécessaires ?
7. Existe-t-il plusieurs niveaux d'importance ou de complexité ?
8. Certaines règles changent-elles selon le projet ?

L'assistant génère un brouillon.
Il ne publie jamais automatiquement.

## 16. ÉDITEUR PRINCIPAL

Utiliser une représentation simple en frise.
Exemple :

```
Demande → Étude → Réalisation → Validation → Clôture
```

Permettre :

* ajout ;
* déplacement ;
* duplication ;
* renommage ;
* suppression contrôlée.

Lorsqu'une étape est sélectionnée, afficher son contenu.

## 17. PANNEAU D'UNE ÉTAPE

Afficher simplement :
Documents / Livrables
Points de validation
Réunions
Actions ou activités si le modèle le nécessite
Puis :
Plus d'options
pour :

* règles ;
* responsabilités ;
* criticité ;
* conditions ;
* paramètres avancés.

## 18. RÈGLES CONDITIONNELLES

Créer un éditeur en phrases naturelles.
Exemple :

```
SI
[le projet contient des données personnelles]

ALORS
[l'analyse RGPD]

[devient obligatoire]
```

Permettre progressivement :

* ET ;
* OU ;
* conditions multiples.

Mais ne jamais exposer une syntaxe informatique.

## 19. BIBLIOTHÈQUE DE RÈGLES

Permettre de proposer des règles prédéfinies.
Exemple :

* selon criticité ;
* selon type de projet ;
* selon budget ;
* selon présence d'un fournisseur ;
* selon données personnelles ;
* selon statut d'un jalon.

La méthode DSI actuelle peut servir à produire une première bibliothèque.

## 20. MODE AVANCÉ

Préparer architecturalement un futur éditeur graphique :

```
[Étape]
   ↓
[Validation]
   ↓
[Condition]
 ↙       ↘
A         B
```

Mais ce mode ne doit PAS être nécessaire pour créer une méthode normale.
Ne pas développer ce mode en priorité tant que les parcours simples ne fonctionnent pas parfaitement.

## 21. PHASE 5 — SIMULATEUR

Créer une fonction :
Essayer ma méthode
Elle fonctionne sans créer de vrai projet.
L'utilisateur choisit différentes réponses.
Exemple :

```
Criticité : Standard

Données personnelles : Oui

Fournisseur externe : Non
```

ProjetOS affiche immédiatement :

* étapes ;
* jalons ;
* documents ;
* réunions ;
* obligations ;
* blocages éventuels.

Permettre idéalement de comparer deux scénarios.

## 22. CONTRÔLES AUTOMATIQUES

Avant publication, analyser la méthode.
Détecter notamment :

**Erreurs bloquantes**

* aucun parcours possible ;
* référence inexistante ;
* règle cassée ;
* livrable obligatoire sans étape ;
* cycle impossible ;
* validation inaccessible ;
* identifiant incohérent ;
* corruption de modèle.

**Avertissements**

* étape vide ;
* aucune validation ;
* règle jamais exécutée ;
* livrable inutilisé ;
* document non associé ;
* phase extrêmement complexe.

Présenter :

```
3 problèmes détectés

🔴 1 bloquant
🟠 2 à vérifier
```

Chaque problème doit être cliquable et amener directement à l'élément concerné.

## 23. PHASE 6 — VERSIONNEMENT

Une méthode possède au minimum les états :

```
Brouillon
Publiée
Archivée
```

Modifier une méthode publiée crée :

```
Version actuelle : 2.1
Brouillon : 2.2
```

Une version publiée ne doit jamais être modifiée silencieusement.

## 24. PROJETS EXISTANTS

Un projet doit conserver la version de méthode avec laquelle il fonctionne.
Exemple :

```
Projet A
Méthode DSI 2.0
```

La publication de :

```
Méthode DSI 2.1
```

ne modifie pas Projet A automatiquement.

## 25. MIGRATION D'UN PROJET

Permettre une migration volontaire.
Avant migration, afficher les différences :

```
+ 2 nouveaux livrables
- 1 réunion supprimée
~ 3 règles modifiées
~ 1 validation modifiée
```

Identifier les impacts.
Ne jamais perdre :

* documents validés ;
* décisions ;
* historique ;
* preuves ;
* données existantes.

## 26. RETOUR À UNE VERSION ANTÉRIEURE

Permettre de recréer une nouvelle version basée sur une ancienne version.
Ne jamais écraser l'historique.

## 27. PHASE 7 — IMPORT / EXPORT

Créer un format portable de méthode.
Il doit contenir :

* définition ;
* version ;
* dépendances ;
* règles ;
* champs ;
* documents associés ou références ;
* métadonnées nécessaires.

Avant import :

* vérifier le fichier ;
* vérifier sa version ;
* vérifier les dépendances ;
* vérifier les collisions ;
* prévisualiser les changements.

Un import invalide ne doit jamais endommager les données existantes.

## 28. PHASE 8 — SÉCURITÉ

Réaliser une analyse de sécurité.
Examiner notamment :

* injection ;
* XSS ;
* corruption de fichiers ;
* path traversal ;
* import malveillant ;
* fichiers documentaires malveillants ;
* sérialisation ;
* droits d'accès ;
* modifications non autorisées ;
* manipulation de versions ;
* intégrité des données ;
* logs contenant des données sensibles.

Valider toutes les entrées.
Aucune méthode importée ne doit pouvoir exécuter arbitrairement du code.
Les règles doivent utiliser un moteur contrôlé.
Ne jamais exécuter directement :

* JavaScript fourni par un utilisateur ;
* PowerShell fourni dans une méthode ;
* expressions arbitraires non sandboxées.

## 29. INTÉGRITÉ

Mettre en place des contrôles garantissant qu'une méthode invalide ne puisse pas être publiée.
Les validations doivent être effectuées :

* côté interface ;
* mais surtout dans la couche métier.

L'interface ne doit jamais être la seule barrière.

## 30. SAUVEGARDE

Vérifier l'impact du Studio sur le système de sauvegarde ProjetOS.
Les sauvegardes doivent inclure :

* méthodes ;
* versions ;
* modèles ;
* documents associés ;
* relations ;
* historiques ;
* configuration nécessaire.

Tester une restauration complète.

## 31. PHASE 9 — ACCESSIBILITÉ

Tester :

* navigation clavier ;
* focus ;
* contraste ;
* thème clair ;
* thème sombre ;
* zoom navigateur ;
* lecteurs d'écran lorsque raisonnablement applicable ;
* erreurs de formulaire compréhensibles ;
* tailles d'écran différentes.

Ne jamais transmettre une information uniquement par la couleur.

## 32. RESPONSIVE

Tester au minimum :

* écran standard ;
* petit écran ;
* grande résolution.

Le Studio peut être optimisé desktop, mais ne doit pas devenir inutilisable sur une fenêtre réduite.

## 33. PHASE 10 — PERFORMANCE

Mesurer notamment :

* ouverture du Studio ;
* chargement d'une grosse méthode ;
* déplacement d'une phase ;
* recalcul des règles ;
* simulateur ;
* validation avant publication ;
* ouverture d'un projet utilisant une méthode complexe.

Créer un jeu de test conséquent.
Exemple :

* 30 phases ;
* 200 livrables ;
* 100 règles ;
* 50 réunions ;
* plusieurs niveaux de criticité.

L'application doit rester utilisable.

## 34. PHASE 11 — PLAN DE DÉVELOPPEMENT

Découper le développement en lots cohérents.
Ordre recommandé :

* Lot 0 — Audit et préparation.
* Lot 1 — Modèle de données générique.
* Lot 2 — Moteur capable d'exécuter n'importe quelle méthode valide.
* Lot 3 — Versionnement.
* Lot 4 — Galerie de méthodes.
* Lot 5 — Éditeur d'étapes.
* Lot 6 — Livrables, validations et réunions.
* Lot 7 — Criticité.
* Lot 8 — Règles conditionnelles.
* Lot 9 — Simulateur.
* Lot 10 — Contrôles avant publication.
* Lot 11 — Assistant de création.
* Lot 12 — Import / export.
* Lot 13 — Migration de méthodes.
* Lot 14 — Polish UX / accessibilité / performances.
* Lot 15 — Documentation et release.

Adapter cet ordre si l'architecture réelle le nécessite.
Justifier toute modification significative.

## 35. RÈGLE DE DÉVELOPPEMENT PAR LOT

Pour chaque lot :

1. analyser ;
2. définir les critères d'acceptation ;
3. identifier les fichiers concernés ;
4. développer ;
5. écrire ou compléter les tests ;
6. exécuter les tests ;
7. corriger ;
8. vérifier l'intégration ;
9. tester manuellement le parcours principal ;
10. documenter la modification ;
11. seulement ensuite passer au lot suivant.

Ne jamais accumuler dix fonctionnalités non testées avant de vérifier l'application.

## 36. TESTS UNITAIRES

Créer des tests pour la logique métier :

* validation de méthode ;
* règles ;
* criticité ;
* versionnement ;
* migrations ;
* calcul de parcours ;
* dépendances ;
* imports ;
* exports.

## 37. TESTS D'INTÉGRATION

Tester notamment :

```
Studio
→ Publication
→ Création projet
→ Exécution méthode
```

et :

```
Version 1
→ Projet
→ Version 2
→ Projet reste en version 1
```

## 38. TESTS DE NON-RÉGRESSION

La méthode DSI existante doit produire exactement les mêmes résultats métier qu'avant la migration vers le moteur générique.
Tester tous les niveaux de criticité disponibles.
Comparer notamment :

* phases ;
* jalons ;
* livrables ;
* réunions ;
* obligations ;
* règles.

Toute différence doit être expliquée.

## 39. SCÉNARIO DE RECETTE PRINCIPAL

Automatiser autant que possible le scénario suivant :

1. créer une méthode ;
2. créer 4 étapes ;
3. créer 2 points de validation ;
4. ajouter 6 livrables ;
5. ajouter 2 réunions ;
6. ajouter 2 règles ;
7. tester la méthode ;
8. corriger une erreur ;
9. publier la version 1 ;
10. créer un projet ;
11. utiliser le projet ;
12. modifier la méthode ;
13. publier la version 2 ;
14. vérifier que le projet existant reste en version 1 ;
15. créer un nouveau projet en version 2 ;
16. comparer les deux ;
17. proposer une migration du premier projet ;
18. afficher les impacts ;
19. effectuer la migration volontairement ;
20. vérifier qu'aucune donnée historique n'a disparu.

## 40. TESTS DE ROBUSTESSE

Tester :

* suppression d'une phase utilisée ;
* suppression d'un champ utilisé par une règle ;
* règle contradictoire ;
* import corrompu ;
* import d'une version future ;
* identifiant dupliqué ;
* interruption pendant une sauvegarde ;
* fermeture durant une modification ;
* méthode vide ;
* méthode extrêmement volumineuse.

## 41. PHASE 12 — MIGRATION DE LA MÉTHODE DSI

Convertir la méthode DSI existante vers le nouveau format générique.
Ne jamais reconstruire approximativement les données.
Utiliser les sources de référence existantes.
Produire un outil ou processus de migration reproductible lorsque nécessaire.
Comparer :

```
ancienne représentation
VS
nouvelle représentation
```

La nouvelle représentation doit être fonctionnellement équivalente.

## 42. PHASE 13 — DOCUMENTATION

Créer deux niveaux de documentation.

**Documentation utilisateur**
Courte et visuelle.
Exemples :

* créer une méthode ;
* ajouter une étape ;
* ajouter un document ;
* créer une règle ;
* essayer sa méthode ;
* publier ;
* créer une nouvelle version ;
* migrer un projet.

**Documentation technique**
Documenter :

* architecture ;
* modèle de données ;
* moteur de règles ;
* versionnement ;
* migrations ;
* format import/export ;
* extension future ;
* tests ;
* sécurité.

## 43. PHASE 14 — PRÉPARATION DE LA RELEASE

Avant livraison :

* versionner le produit ;
* vérifier toutes les migrations ;
* vérifier le packaging ;
* vérifier une installation propre ;
* vérifier une mise à jour depuis la version précédente ;
* vérifier les sauvegardes ;
* vérifier la restauration ;
* exécuter toute la suite de tests ;
* produire les notes de version.

## 44. PLAN DE RETOUR ARRIÈRE

Avant toute mise à jour nécessitant une migration de données :
prévoir :

* copie de sécurité ;
* version précédente ;
* procédure de restauration ;
* contrôle d'intégrité.

Une mise à jour échouée ne doit pas rendre l'espace ProjetOS inutilisable.

## 45. PHASE 15 — RECETTE FINALE

Créer une checklist exhaustive.
Au minimum :

**Fonctionnel**

* création ;
* modification ;
* duplication ;
* publication ;
* archivage ;
* versionnement ;
* règles ;
* criticité ;
* simulation ;
* import/export ;
* migration.

**UX**

* utilisateur débutant ;
* utilisateur expert ;
* erreurs compréhensibles ;
* navigation claire.

**Technique**

* persistance ;
* performances ;
* intégrité ;
* migration ;
* sécurité.

**Compatibilité**

* installation propre ;
* mise à jour ;
* anciens projets ;
* anciennes méthodes.

## 46. MISE EN PRODUCTION

La mise en production n'est autorisée que lorsque :

```
0 test critique en échec
0 migration non testée
0 vulnérabilité critique connue
0 erreur bloquante connue
0 perte fonctionnelle identifiée
```

Les problèmes mineurs éventuellement acceptés doivent être documentés.

## 47. OBSERVABILITÉ

Prévoir des journaux locaux permettant de diagnostiquer :

* erreur de chargement ;
* erreur de validation ;
* erreur de migration ;
* erreur d'import ;
* erreur de sauvegarde ;
* erreur d'exécution d'une règle.

Respecter la confidentialité des données.
Ne jamais journaliser inutilement les informations sensibles.

## 48. CRITÈRES DE RÉUSSITE UTILISATEUR

Le développement n'est considéré comme réussi que si un utilisateur non informaticien peut :

* **Test A** — Créer une méthode simple en moins d'une dizaine d'actions principales.
* **Test B** — Comprendre visuellement la structure de sa méthode.
* **Test C** — Créer une règle sans apprendre une syntaxe.
* **Test D** — Essayer la méthode sans créer de vrai projet.
* **Test E** — Comprendre pourquoi une méthode ne peut pas être publiée.
* **Test F** — Publier une nouvelle version sans modifier les projets existants.

## 49. CE QU'IL NE FAUT PAS FAIRE

Ne pas :

* transformer le Studio en outil BPMN ;
* commencer par un canvas de boîtes et de flèches ;
* exposer le JSON ;
* imposer la méthode DSI ;
* coder des phases en dur ;
* utiliser les noms des phases comme identifiants ;
* modifier silencieusement les projets existants ;
* exécuter du code utilisateur dans les règles ;
* multiplier les écrans complexes ;
* obliger l'utilisateur à configurer ce dont il n'a pas besoin ;
* reproduire Jira ou un moteur BPM complexe ;
* supprimer une fonctionnalité existante ;
* réécrire une architecture fonctionnelle sans raison ;
* annoncer une fonction terminée lorsqu'elle existe uniquement sous forme de prototype.

## 50. GESTION DES INCERTITUDES

Si une information manque :

1. chercher d'abord dans le dépôt ;
2. chercher dans la documentation du projet ;
3. rechercher les décisions existantes ;
4. identifier l'hypothèse la plus probable ;
5. documenter explicitement cette hypothèse.

Ne pas bloquer le développement pour une décision mineure.
En revanche, demander un arbitrage avant toute décision difficilement réversible concernant :

* format de données fondamental ;
* migration destructive ;
* changement architectural majeur ;
* licence incompatible ;
* suppression de fonctionnalité ;
* changement de comportement métier important.

## 51. JOURNAL DE DÉVELOPPEMENT

Maintenir un document permanent :

```
STUDIO_DEVELOPMENT_STATUS.md
```

Il doit contenir :
Terminé
En cours
À faire
Décisions prises
Hypothèses
Risques
Dette technique
Tests
Problèmes connus
Prochain chantier
Mettre ce fichier à jour après chaque lot.
Il doit permettre de reprendre le chantier même avec une nouvelle session Claude.

## 52. DOCUMENT D'ARCHITECTURE

Maintenir également :

```
STUDIO_ARCHITECTURE.md
```

Il doit contenir l'architecture réellement implémentée.
Ne jamais laisser la documentation décrire une architecture qui n'existe plus.

## 53. RÈGLE DE TRAÇABILITÉ

Pour chaque fonctionnalité importante, pouvoir relier :

```
Besoin
↓
Conception
↓
Implémentation
↓
Test
↓
Résultat
```

## 54. MÉTHODE DE TRAVAIL AVEC GIT

Avant un chantier :

* vérifier l'état Git ;
* identifier la branche ;
* récupérer les changements nécessaires ;
* ne jamais écraser un travail existant.

Pour chaque lot cohérent :

* modifications limitées ;
* tests ;
* commit explicite.

Éviter les gigantesques commits mélangeant plusieurs chantiers.

## 55. QUALITÉ DU CODE

Le code produit doit être :

* lisible ;
* typé lorsque la stack le permet ;
* documenté lorsque nécessaire ;
* factorisé raisonnablement ;
* testable ;
* maintenable ;
* sans duplication importante ;
* sans valeurs métier codées en dur.

Ne pas surarchitecturer.
Toute abstraction doit résoudre un problème réel.

## 56. REVUE APRÈS CHAQUE LOT

À la fin de chaque lot produire :

```
LOT X — NOM

Objectif
Réalisé
Fichiers principaux modifiés
Décisions
Tests exécutés
Résultats
Problèmes connus
Risques restants
État : TERMINÉ / PARTIEL / BLOQUÉ
```

Ne déclarer TERMINÉ que lorsque la fonction est :

* intégrée ;
* exécutable ;
* visible ;
* testée.

## 57. AUDIT FINAL DU MODULE

Une fois le développement terminé, effectuer une revue indépendante de ton propre travail.
Chercher activement :

* bugs ;
* incohérences ;
* dette ;
* problèmes UX ;
* problèmes de sécurité ;
* problèmes de migration ;
* régressions ;
* cas limites ;
* dépendances inutiles ;
* code mort ;
* fonctions partiellement implémentées.

Ne pas chercher à confirmer que le développement est réussi.
Chercher au contraire ce qui pourrait démontrer qu'il ne l'est pas.
Corriger les problèmes détectés.

## 58. LIVRABLES FINAUX

Le chantier n'est terminé que lorsque les éléments suivants existent réellement :

1. Studio intégré dans ProjetOS ;
2. modèle de données générique ;
3. moteur de méthodes générique ;
4. galerie ;
5. création de méthode ;
6. duplication ;
7. assistant ;
8. frise des étapes ;
9. points de validation ;
10. livrables ;
11. réunions ;
12. criticité ;
13. règles conditionnelles ;
14. simulateur ;
15. validation avant publication ;
16. publication ;
17. versions ;
18. archivage ;
19. import/export ;
20. migration de projets ;
21. méthode DSI migrée ;
22. tests unitaires ;
23. tests d'intégration ;
24. tests de non-régression ;
25. tests de migration ;
26. documentation utilisateur ;
27. documentation développeur ;
28. notes de version ;
29. plan de sauvegarde/restauration ;
30. version installable ou distribuable conforme au mode de diffusion actuel de ProjetOS.

## 59. PREMIÈRE ACTION À EFFECTUER

Commence maintenant par :

**Étape A** — Explorer complètement le dépôt et la documentation accessibles.

**Étape B** — Produire :

```
STUDIO_CURRENT_STATE.md
```

avec :

* architecture actuelle ;
* état actuel du Studio ;
* modèle actuel des méthodes ;
* éléments codés en dur ;
* contraintes ;
* risques ;
* écarts avec la cible.

**Étape C** — Produire :

```
STUDIO_TARGET_ARCHITECTURE.md
```

**Étape D** — Produire :

```
STUDIO_IMPLEMENTATION_PLAN.md
```

avec tous les lots, leurs dépendances et critères d'acceptation.

**Étape E** — Produire la première maquette fonctionnelle du parcours utilisateur.

Avant de lancer une refonte structurelle importante, vérifier que ces quatre éléments sont cohérents entre eux.

## 60. OBJECTIF FINAL

À la fin du chantier, je dois pouvoir prendre ProjetOS et effectuer le parcours suivant sans toucher au code :

```
Studio
→ Nouvelle méthode
→ Ajouter mes étapes
→ Ajouter mes validations
→ Ajouter mes documents
→ Ajouter mes réunions
→ Ajouter éventuellement mes règles
→ Essayer ma méthode
→ Corriger les problèmes
→ Publier
→ Créer un projet avec cette méthode
→ Faire évoluer la méthode
→ Publier une nouvelle version
→ Conserver les anciens projets sans changement
→ Migrer volontairement un projet si nécessaire
```

Si ce parcours n'est pas réellement fonctionnel, le Studio n'est pas terminé.

## 61. CONSIGNE D'EXÉCUTION

Travaille de manière autonome.
Ne te contente pas de produire des recommandations.
Lorsque la conception est suffisamment solide :
implémente réellement les fonctionnalités dans ProjetOS.
Utilise le dépôt, les tests, l'environnement de développement et les outils à ta disposition.
Lorsque tu découvres un problème :
analyse-le, corrige-le et teste la correction.
Ne laisse pas volontairement des fonctions simulées ou fictives lorsque leur développement est réalisable.
Ne remplace jamais une fonctionnalité réelle par une simple maquette pour pouvoir annoncer qu'un lot est terminé.

## 62. PRIORITÉ ABSOLUE

À chaque décision, appliquer cet ordre :

1. intégrité des données ;
2. absence de régression ;
3. simplicité utilisateur ;
4. cohérence fonctionnelle ;
5. maintenabilité ;
6. sécurité ;
7. performance ;
8. esthétique.

Une interface spectaculaire mais difficile à utiliser est un échec.
Un moteur très générique mais incompréhensible pour l'utilisateur est également un échec.
Le Studio doit permettre de transformer simplement une méthode comprise par un humain en une méthode exploitable par ProjetOS.

## 63. DÉMARRAGE

Commence par l'état des lieux réel.
Ne présume de rien.
Vérifie le code, les données et la documentation existante.
Puis construis progressivement le Studio complet jusqu'à une version réellement livrable.
