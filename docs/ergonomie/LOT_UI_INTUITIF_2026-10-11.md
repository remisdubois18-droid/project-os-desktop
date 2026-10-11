# Lot UI — Project OS, une utilisation intuitive au quotidien

**Cahier de réalisation proposé · 11 octobre 2026 · Version 1.0**

**Objectif :** ouvrir le logiciel, retrouver son projet, comprendre ce qui demande son attention et agir sans perdre sa saisie.

| Repère | Valeur |
|---|---|
| Projet | C:\Users\utilisateur\Documents\devin\project-os-desktop |
| Application | Project OS 0.8.0 — Electron, React, TypeScript, SQLite |
| Assemblage | devin/preparation-locale — edc8d15594f4fca9ae89a63d5e6daa5856acb503 |
| Livrable | Analyse des sources, backlog UI, critères d’acceptation et recette |
| Rattachement | Continuité U4, reste de U5, exposition des aides livrées, lot T |
| État | Proposition préparée ; aucune attribution active nouvelle |

« Lot UI » est interprété comme un cahier prêt à transmettre au développement. Les changements proposés ne sont pas implémentés. L’accès visuel au produit ne démarre pas dans cette session : l’analyse porte sur le code et la documentation. Aucune ancienne capture n’a servi de preuve d’une nouvelle recette.

## 1. Diagnostic

Le produit possède déjà les bonnes fondations. L’amélioration doit porter sur la confiance pendant la saisie, l’organisation des écrans et la continuité des parcours.

### Acquis à conserver

- « Mon travail » est déjà l’écran d’arrivée par défaut.
- Menus « Essentiel » et « Complet », personnalisation et « Toutes les rubriques » existent.
- Charte neutre appliquée : navigation sombre, bleu sobre, police système, jetons et icônes communs.
- Assistant de création en deux étapes avec méthode simple proposée ; tableau de bord vide guidé.
- Les différentes vues utilisent les mêmes objets.
- Permissions, copies partielles, validations humaines et états de vérification sont pris en compte.

### Constats des sources actuelles

Chemins relatifs au projet analysé. Les effets d’usage sont des risques à confirmer dans le produit, pas des résultats de tests utilisateurs.

| ID | Fait vérifié | Effet à traiter | Source |
|---|---|---|---|
| C01 | Liste plate d’onglets sous Pilotage, Vues, Suivi, Projet ; U4 six familles reste à réaliser. | Donner des entrées liées aux tâches quotidiennes. | src/renderer/features/projects/ProjectPage.tsx:138, 157, 165, 168, 222 ; docs/chantiers/U-ergonomie.md:136 |
| C02 | ItemEditor/NewProjectWizard transmettent directement onClose ; Modal ferme aussi sur Échap et clic du fond. | Risque d’abandon sans confirmation ; reproduire avant correction. | ItemEditor.tsx:248, 257 ; NewProjectWizard.tsx:90, 95 ; components/ui.tsx:138, 161 |
| C03 | FieldInput référence « -desc » absent et ignore les associations clonées par FormField ; multisélection référence un label absent. | Relier aides, erreurs et noms aux champs. | components/FieldInput.tsx:26, 70 ; components/ui.tsx:83, 87 |
| C04 | Retards/décisions de Mon travail limités à douze lignes ; surplus annoncé par texte. | Accéder directement à tous les éléments. | features/my-work/MyWorkPage.tsx:113, 123, 171 |
| C05 | Aide = Pour commencer + État de vérification ; ECHELLES.md existe séparément. | Aide disponible pendant la saisie risque/budget. | features/help/HelpPage.tsx:12, 29 ; CH-66 intégré ebb47453 |
| C06 | Rôles d’onglets dans Tabs/TabGroups sans flèches ni relations explicites onglet/panneau. | Compléter le clavier ; les boutons sont déjà atteignables par Tab. | components/ui.tsx:176, 210 |
| C07 | Piège de focus filtrant les désactivés, pas explicitement les cachés. | Vérifier sections repliées et confirmations imbriquées. | components/ui.tsx:141 |
| C08 | Modèle par défaut Complet ; Mon travail agrège les projets actifs lisibles sans filtre d’affectation personnel. | Départ simple et périmètre clairement expliqué. | shell/menu/usePreferences.ts:21, 27 ; features/my-work/data.ts |
| C09 | Portefeuille : douze colonnes, recherche de projet absente du panneau examiné. | Repérer les priorités plus facilement. | features/portfolio/IndicatorsPanel.tsx:164, 177 ; PortfolioPage.tsx:44 |

Socle contrôlé : **sept fichiers de tests, 49 réussites, 0 échec, 0 ignoré**. Ce résultat ne valide pas les tickets à construire.

## 2. Expérience cible

Chaque écran doit répondre : **Où suis-je ? Que dois-je faire ? Mon travail est-il enregistré ?**

| Étape | Parcours | État actuel établi | Résultat visé |
|---|---|---|---|
| 1 | Ouvrir espace / Mon travail | Accueil présent ; surplus incomplet | Périmètre clair, tous les éléments atteignables |
| 2 | Méthode / premier projet | Assistant présent | Choix expliqué, retours sans perte, requis exacts |
| 3 | Consulter le projet | Quatre groupes présents | Six familles reconnaissables |
| 4 | Créer/modifier une action | Fiche commune ; fermeture locale non gardée dans les sources examinées | Saisie protégée, erreur située, succès confirmé |
| 5 | Changer de vue | Objets communs | Même action et repères conservés |
| 6 | Comprendre risque/budget | Exemples livrés, accès incomplet | Aide adaptée à la méthode |
| 7 | Réunion et suites | Fonctions/page transversale présentes | Avant, pendant et après lisibles |
| 8 | Portefeuille/documents | Fonctions présentes | Bonne source ou bonne version trouvée |

### Six familles dans le projet

| Famille | Contenu réutilisé |
|---|---|
| Synthèse | Tableau de bord, alertes, prochaine action, réunion et jalon |
| Travail | Liste, Kanban, Planning, Calendrier, vues personnalisées |
| Pilotage | Phases/jalons, références, risques, budget, charge, dépendances, propositions disponibles |
| Réunions | Module réunions ; registre de la méthode conservé au second niveau |
| Documents | Module documentaire et vues documentaires explicitement identifiables |
| Projet | Fiche, historique, migration et clôture selon les capacités |

Familles vides masquées ; labels/clés/versions des méthodes conservés. Vue mixte/inconnue dans Travail sous son nom actuel. Un nouvel onglet de module a un repli visible selon son groupe déclaré. Liens existants vers vue/onglet préservés. Copie partielle : vues autorisées et lecture seule, aucun module ou tableau de bord fondé sur des données absentes.

Cette organisation prolonge U4 : choix de présentation réversible, aucune règle métier nouvelle.

### Principes d’interface

- Charte/composants existants ; aucune bibliothèque obligatoire nouvelle.
- Une action principale clairement nommée par zone.
- Essentiel en premier, détails et paramètres avancés accessibles dans un repli.
- Vouvoiement, phrases courtes, glossaire ; labels de méthode préservés.
- Distinguer chargement, vide, aucun résultat, partiel, refus et échec.
- Succès après confirmation du noyau ; saisie gardée après échec.
- Texte en plus de la couleur ; accords, conflits et limites visibles.
- Aucun calcul, droit ou arbitrage humain remplacé par l’interface.

## 3. Backlog ordonné

P0 : confiance et accès. P1 : parcours quotidien. P2 : approfondissement. S/M/L = effort relatif, aucun délai ferme. Les responsables indiqués sont les détenteurs existants ou destinataires proposés d’une demande, sans attribution active nouvelle.

| Ticket | Priorité | Taille | Résultat | Dépendances | Responsable / frontière |
|---|---|---|---|---|---|
| UI-01 | P0 | M | Aides/erreurs associées aux champs | Aucune | U |
| UI-02 | P0 | L | Fermeture sans perte silencieuse | UI-03 | U ; native COORD |
| UI-03 | P0 | M | Dialogues/focus fiables | Aucune | U |
| UI-04 | P0 | M | Onglets au clavier | Aucune | U ; panneaux hors U par demande |
| UI-05 | P1 | M | Aide contextuelle | UI-01 | U ; S/COORD contenu, L Documents |
| UI-06 | P1 | L | Projet en six familles | UI-02, UI-04 | U ; contrat COORD |
| UI-07 | P1 | M | Premier projet guidé | UI-02, UI-06 | U ; accueil P si touché |
| UI-08 | P1 | S | Choix Essentiel/Complet | Aucune | U |
| UI-09 | P1 | M | Tout voir dans Mon travail | UI-03 | U |
| UI-10 | P1 | M | Repères entre vues/fiche | UI-02, UI-06 | U |
| UI-11 | P1 | M | Validation/enregistrement clairs | UI-01, UI-02 | U |
| UI-12 | P1 | M | Petite fenêtre/zoom | UI-06 | U ; modules par responsables |
| UI-13 | P2 | L | Réunion avant/pendant/après | UI-02, UI-06 | U ; fonctions K/M |
| UI-14 | P2 | M | Portefeuille priorités | UI-04, UI-12 | U ; calculs F/R/COORD |
| UI-15 | P2 | M | Cahier Documents, relais Studio | UI-05, UI-06 | U cahier, L réalisation ; Studio moment B |
| UI-16 | P1 | M | Recette/guide/preuves | Chaque tranche livrée | U, Q, S, coordination |


### UI-01 — Aides et erreurs associées aux champs

**Besoin :** comprendre quoi saisir, y compris avec un lecteur d’écran.

**Comportement :** FormField compose label, aide et erreur ; FieldInput transmet leurs identifiants sans référence absente. Traiter texte, nombre, date, référence, multisélection et sortie calculée ; annoncer les champs invalides. La description reste disponible si une erreur remplace son affichage immédiat.

**Acceptation :** toutes les références ARIA valides ; label/aide/erreur correctement annoncés ; groupe multisélection nommé ; pas d’identifiants dupliqués. Tester le montage FormField + FieldInput dans action, projet et risque.

**Zone / UC :** components/FieldInput.tsx, components/ui.tsx, appelants U ; UC-05/07/08. Additif ; appelants hors U adaptés par leur responsable.

### UI-02 — Protéger la saisie sur les sorties

**Besoin :** un clic mal placé ne doit pas effacer le travail.

**Comportement :** différence effective avec les valeurs initiales, en création/modification. Une garde pour Annuler, croix, Échap, fond et changement de contexte. « Continuer la saisie » et « Abandonner les modifications » ; « Enregistrer et fermer » uniquement si formulaire et droits le permettent. Fermeture directe sans changement ; aucune sauvegarde automatique du seul fait de quitter.

**Acceptation :** valeurs conservées après annulation de chaque sortie ; abandon sans écriture ; enregistrement unique ; fenêtre maintenue après erreur/refus ; double clic sans doublon. Champ calculé seul sans fausse modification. Changement de méthode averti avant suppression de champs incompatibles.

**Zone / UC :** ItemEditor.tsx, NewProjectWizard.tsx, ProjectSheet.tsx, garde shell ; UC-05/08/16. Tester aussi fermeture native application ; demande à COORD si non couverte. Garde de rubrique ≠ preuve de fermeture native.

### UI-03 — Dialogues et focus fiables

**Besoin :** utiliser une fenêtre au clavier et retrouver son point de départ.

**Comportement :** éléments visibles et disponibles seuls dans la tabulation ; focus dans le dialogue supérieur, retour au déclencheur ou repli logique. Échap annule la confirmation supérieure sans fermer le formulaire dessous.

**Acceptation :** Tab/Maj+Tab bouclent ; champs cachés ignorés ; confirmation nommée ; formulaire long et déclencheur retiré gérés ; Échap revient au formulaire avec saisie.

**Zone / UC :** components/ui.tsx, confirmation commune additive ; transversal. Référence : [dialogues modaux W3C](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/).

### UI-04 — Onglets utilisables au clavier

**Besoin :** choisir famille ou vue sans souris.

**Comportement :** identifiants uniques onglet/panneau ; un onglet dans la séquence Tab ; flèches pour le focus ; Entrée/Espace pour activer si chargement nécessaire ; Début/Fin. Listes distinctes pour les deux niveaux.

**Acceptation :** entrée sur actif, flèches au niveau courant, Tab vers contenu ; associations valides ; disparition d’onglet avec repli. Vérifier projet, portefeuille et aide dans un rendu réel.

**Zone / UC :** Tabs, TabGroups, panneaux ; UC-08/16/21. Adaptations hors U par demande. Référence : [onglets W3C](https://www.w3.org/WAI/ARIA/apg/patterns/tabs/).

### UI-05 — Aide au bon endroit

**Besoin :** comprendre probabilité, impact, prévu, engagé et réalisé pendant la saisie.

**Comportement :** « Comprendre les champs » dans Aide et liens contextuels. ECHELLES.md réutilisé comme exemple générique explicite. La fiche réelle décrit labels/options/champs/calculs de sa méthode ; quatre niveaux et 90 % jamais présentés comme universels. Explications du noyau réutilisées ; aucune formule inventée.

**Acceptation :** aide hors ligne ; focus/saisie conservés ; cinq niveaux personnalisés respectés ; description de type visible si définie ; aucun exemple installé ni méthode modifiée par l’aide.

**Zone / UC :** features/help/**, risques/finance/fiches U ; S/COORD contenu, L Documents ; UC-05/17/18/27. Nouvel import documentaire conforme aux frontières ou exception ciblée COORD.

### UI-06 — Projet en six familles

**Besoin :** trouver l’écran depuis l’action à accomplir.

**Comportement :** adaptateur de présentation central selon section 2. Clés routes/onglets/vues conservées. showTab, showView, initialTab et liens réunions/portefeuille ouvrent le bon niveau. Module inconnu avec repli visible. Action principale contextuelle uniquement si réelle.

**Acceptation :** méthodes simple/vierge/riche/personnalisée ; tous onglets accessibles ; registre conservé ; entrée directe tab:meetings et vue personnalisée ; onglet retiré avec repli ; aucune requête hors périmètre copie.

**Zone / UC :** ProjectPage.tsx, nouvel adaptateur ; UC-08/15/16/36/42. features/types.ts et registry.ts à COORD si nécessaire ; méthodes figées inchangées.

### UI-07 — Premier projet et états vides guidés

**Besoin :** première action réussie sans configurer le Studio.

**Comportement :** assistant existant avec Étape 1 sur 2 / Étape 2 sur 2, choix expliqués, retours sans perte. Ne pas dire « seul le nom est obligatoire » si la méthode impose d’autres champs. Réutiliser GettingStarted ; actions définies et permises seulement.

**Acceptation :** simple sans serveur/IA ; vierge sans faux bouton ; méthode avec champ projet requis ; retour conservé ; premier objet visible ; pas de tutoriel forcé pour espace rempli.

**Zone / UC :** NewProjectWizard.tsx, CockpitView.tsx, ProjectsPage.tsx ; UC-04/05/15. Accueil espace modifié uniquement par demande P/COORD.

### UI-08 — Choix Essentiel ou Complet

**Besoin :** commencer simplement et accéder aux capacités avancées.

**Comportement :** choix initial explicite entre modèles existants, aperçu des rubriques, Essentiel recommandé débutant. Préférences conservées ; modèle équipe proposé. Toutes rubriques, Aide, compte et alertes accessibles.

**Acceptation :** nouveau compte, préférences existantes, changement de compte, individuel/équipe ; refus de sauvegarder expliqué ; stockage ui.*, pas localStorage des préférences produit.

**Zone / UC :** shell/menu/** ; transversal. Modification du défaut global Complet = décision distincte à consigner. Synchronisation des préférences hors mission.


### UI-09 — Tous les éléments de Mon travail

**Besoin :** atteindre le treizième retard comme le premier.

**Comportement :** « Voir les N éléments » ouvre une liste complète : recherche, projet, total, réinitialisation. Données chargées réutilisées, aucune API d’agrégation nouvelle. Périmètre « projets actifs accessibles à votre compte ». Filtre personnel hors lot sans contrat fiable personne/compte.

**Acceptation :** 0/1/12/25 éléments, tous identifiants atteignables ; filtre non destructif ; données ancien compte effacées ; lecture partielle/échouée visible ; bonne fiche ouverte.

**Zone / UC :** features/my-work/** ; UC-15/16/36. Calculs retards/décisions du noyau conservés.

### UI-10 — Repères entre vues et fiche

**Besoin :** consulter une action puis reprendre au même endroit.

**Comportement :** conserver dans la session famille, sous-onglet, filtres compatibles et retour source. Expliquer remise à zéro incompatible. Effacer références hors périmètre au changement de projet/compte/espace.

**Acceptation :** liste filtrée → fiche → modification → fermeture → filtre conservé ; Kanban → planning → même identifiant ; incompatibilité expliquée ; aucun résultat de l’ancien compte ni objet copié pour une vue.

**Zone / UC :** ProjectPage.tsx, views/** ; UC-16. Persistance au redémarrage exclue sauf contrat ui.* adapté ; extension stockage seulement après moment B.

### UI-11 — Validation et enregistrement clairs

**Besoin :** connaître le résultat et corriger la bonne erreur.

**Comportement :** non enregistré/en cours/enregistré distincts ; doubles soumissions empêchées ; saisies conservées. Section en erreur ouverte, focus premier champ concerné après soumission. Enregistrement avant transition et compte valideur sans droit de modifier respectés.

**Acceptation :** requis replié, invalide, erreur d’écriture, conflit, droit retiré, valideur ; pas de perte ni faux succès ; reprise sans doublon. Pas d’annulation annoncée sans opération inverse disponible.

**Zone / UC :** FormSections.tsx, formulaires U, toast.tsx ; UC-05/10/16/20. Conflits et règles au noyau, aucune fusion silencieuse.

### UI-12 — Petite fenêtre et zoom

**Besoin :** lire et agir sur portable ou avec texte agrandi.

**Comportement :** en-têtes/commandes/formulaires adaptés ; menu repliable au clavier si nécessaire. Tableaux en deux dimensions autorisés à défiler avec repères conservés. Ne pas rapetisser le texte pour tout faire tenir.

**Acceptation :** Windows 1366×768 / 1920×1080, échelle 100 % / 150 %, zoom app 100 % / 200 % ; commandes et avertissements atteignables. Reflow séparément à 320 px CSS avec exceptions tableaux ; 200 % seuls ne prouvent pas WCAG 1.4.10. Cibles 24×24 px ou espacement/exception conforme ; confort proposé 36 px de hauteur.

**Zone / UC :** styles.css, shell/écrans U ; transversal. [Reflow W3C](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html), [cibles W3C](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html). Aucune conformité complète revendiquée.

### UI-13 — Réunion avant, pendant et après

**Besoin :** comprendre l’étape et retrouver les suites.

**Comportement :** zones préparation, notes, compte rendu/suites ; état/date/participants/saisie visibles. Réutiliser périodes/recherche/page transversale. Zones sans transition forcée. Audio/IA facultatifs, accords et validations existants conservés.

**Acceptation :** réunion manuelle, validation humaine, même action dans Travail ; annulée, invité, copie lecture seule, droit retiré, conflit de notes géré existant. Aucun accord masqué ou étendu.

**Zone / UC :** features/meetings/** U ; K contrats/partage, M enregistrement/transcription ; UC-29 à UC-35, UC-36/42. Fichiers K/M exclus.

### UI-14 — Portefeuille orienté priorités

**Besoin :** repérer une décision sans lire douze colonnes.

**Comportement :** synthèse projet/avancement/retards/blocages/jalon ; détails risque/budget/capacité/activité. Recherche nom/code disponibles et filtres sur indicateurs retournés. Nombre visible et périmètre totaux explicites ; règles/exclusions/extrémités non ouvrables conservées.

**Acceptation :** 30 projets ; avancement sans objet, devises mixtes, inaccessible, dépendance non ouvrable ; bonne source ouverte ; recherche réinitialisée. Aucun score de santé ni total recalculé dans l’interface.

**Zone / UC :** features/portfolio/** ; UC-21. EC-19 réutilisé ; aucune performance à 30 000 objets déclarée atteinte par l’UI.

### UI-15 — Cahier Documents et relais Méthodes

**Besoin :** retrouver document/version et comprendre quand utiliser le Studio.

**Comportement :** cahier Trouver/Générer/Ouvrir une version ; statut/version/provenance/fidélité/actions réelles. Aperçu, génération et éditeur externe distingués ; avertissements/limites conservés. U rédige, L réalise après attribution. Studio : relais catalogue → copier/adapter → simuler → publier → projet, sans refonte implicite des éditeurs.

**Acceptation :** modèle/valeur/convertisseur absent, version validée, export existant ; explication/action réelle ; matrice respectée. Cahier livré ; réalisation L et modification Studio après critères propres et moment B.

**Zone / UC :** U cahier, features/documents/** L, Studio COORD/R jusqu’au transfert ; UC-07 à UC-14 et UC-23 à UC-28. Aucune méthode fournie publiée.

### UI-16 — Recette, guide et preuves

**Besoin :** évolution réellement utilisable.

**Comportement :** recette section 5 sur assemblage ; captures avant/après mêmes fenêtre/méthode/compte ; guide S ; navigation des tests adaptée en zones autorisées. Réussis/échoués/ignorés/non exécutés séparés.

**Acceptation :** contrôles adaptés et npm.cmd run verify complet après intégration ; aucun test retiré pour cacher régression ; Windows tracé ; guide cohérent ; test utilisateurs avant intuitivité confirmée. Build/capture seul ne valide pas UC.

**Zone / UC :** tests U/Q, guide S, coordination ; transversal. Suite réelle, pas nombre historique d’e2e.

## 4. Réalisation et responsabilités

| Tranche | Tickets | Livraison vérifiable |
|---|---|---|
| A — Saisie fiable | UI-01, UI-03, UI-02, UI-04, base UI-11 | Créer/modifier sans perte, dialogues/clavier |
| B — Projet quotidien | UI-06, UI-07, UI-08, UI-09, UI-10, UI-12 | Premier projet et action retrouvée |
| C — Aide et écrans transversaux | UI-05, UI-13, UI-14, cahier UI-15 | Risque/budget, réunion/priorité compris |
| D — Validation finale | UI-16, preuves et corrections | Guide, recette assemblée, utilisateurs |

UI-16 accompagne chaque tranche dès A ; D assemble les preuves finales.

Avant développement : moment A de docs/chantiers/controle/PROCEDURE.md, fiche U complétée, fichiers/responsabilités explicites, branches actualisées, contrôle ciblé et revue indépendante. Moment B pour extension zone/contrat ; moment C avant intégration vérifiée. Aucun chantier UI concurrent.

| Zone | Détenteur / relais | Condition |
|---|---|---|
| Composants/shell/charte/écrans autorisés | U via CH-48 | Additif ; cassant après moment B |
| Réunions/copies | U écran, K fonctions | Périmètre et lecture seule conservés |
| Contrats interface/registre/fermeture native | COORD | Demande ciblée |
| Calculs/méthodes/phases/références/historique noyau | R/COORD | Réutiliser |
| Documents/formats | L | Cahier U ; réalisation après moment B |
| Audio/transcription/fournisseurs | M | Accords et panneaux conservés |
| Guide et contenus documentaires | S | Mise à jour à chaque livraison visible |
| Aide dans l’application | U, contenu repris avec S/COORD | Réutiliser les textes sans responsabilité concurrente |
| Qualité | Q + tests U | Vérification indépendante |

**Hors périmètre :** recherche globale ou API tous projets nouvelle, score santé, permissions/synchronisation, méthode métier nouvelle, édition Office intégrée, validation IA automatique, installation composants, diffusion/déploiement. Aucune capacité existante retirée pour simplifier.


## 5. Recette prévue

Profil et espaces d’essai isolés ; jamais les espaces personnels du propriétaire.

| Scénario | Manipulation | Résultat attendu |
|---|---|---|
| R01 | Sans serveur/IA : méthode simple, projet, action | Choix clair, un objet, prochaine étape |
| R02 | Personnalisée, requis, cinq niveaux, vue mixte | Requis/labels respectés, aucun seuil imposé |
| R03 | Saisie → fond/Échap/Annuler/rubrique/espace/fermeture application | Protection ; absence = défaut bloquant de tranche |
| R04 | Invalide/refus/conflit | Saisie gardée, erreur/focus utiles, aucun faux succès |
| R05 | Clavier/onglets/replis/confirmation | Focus logique, cachés ignorés |
| R06 | Créer Liste, modifier Kanban, lire Planning/Calendrier | Même identité/valeurs, filtre/source conservés |
| R07 | 25 retards et 25 décisions | Tous atteignables ; total/périmètre clairs |
| R08 | Lecteur/valideur/partiel, compte changé en chargement | Aucune donnée précédente ou refus dû au rendu |
| R09 | Copie/méthode inconnue/invité/point absent | Lecture seule ; périmètre exact |
| R10 | Aide hors ligne pendant saisie | Pertinente ; saisie/focus conservés |
| R11 | Réunion manuelle, notes, valider action | Suites liées, action dans Travail |
| R12 | 30 projets/recherche/totaux mixtes/dépendance limitée | Filtrage/exclusions/source exacts |
| R13 | Document/version/convertisseur absent/export existant | Action réelle, limite, remplacement confirmé |
| R14 | Taille/zoom UI-12, textes/tableaux longs | Commandes/avertissements accessibles |
| R15 | Sauvegarder, fermer, rouvrir profil test | Données persistantes ; filtres session non promis |
| R16 | Types/frontières/chevauchements/tests/e2e après intégration | Résultats exacts sans échec masqué |

### Mesurer l’intuitivité

Cinq personnes extérieures au développement, dont trois chefs de projet occasionnels : créer un projet, retrouver une action, interpréter un risque, corriger une erreur, retrouver une suite de réunion. Observer premier clic, hésitations et demandes d’aide sans guider.

Objectifs proposés après mesure de départ : quatre sur cinq terminent les tâches sans explication de l’animateur ; premier projet/action en moins de cinq minutes ; action existante retrouvée en moins de trente secondes ; aucune perte R03/R04. Objectifs, pas résultats déjà obtenus.

## 6. Vérifications effectuées

| Vérification | Résultat | Limite |
|---|---|---|
| Sources/version | edc8d155 inspecté ; arbre principal propre au départ | Statuts historiques insuffisants |
| Références | git fetch --all --prune réussi | Aucune fusion |
| Statique global | Sortie 0 ; 0 blocage nouveau, 109 signes préexistants | Pas un moment A complet |
| Indépendant ciblé U | Sortie 0 ; 0 blocage, 24 signes COORD→U couverts CH-48 | Revue documentaire bornée |
| Socle UI | 7 fichiers, 49 réussites, 0 échec/ignoré | Tickets non implémentés |
| Captures/parcours | Non exécutés | Accès visuel ne démarre pas ; aucun audit visuel revendiqué |
| verify complet / Windows | Non exécutés pour le cahier | À exécuter après réalisation |
| Utilisateurs/lecteur d’écran | Non exécutés | Aucune certification d’intuitivité/conformité |

Commande : npm.cmd exec -- vitest run tests/unit-web/ux-gains-rapides.test.ts tests/unit-web/ux-garde-sortie.test.ts tests/unit-web/ux-fiche-statut.test.ts tests/unit-web/ux-aide-etats.test.ts tests/unit-web/ux-copie-partielle.test.ts tests/unit-web/ux-changement-compte.test.ts tests/unit/ui-charte-contrastes.test.ts.

### Revue indépendante

**VERDICT formel : vérification incomplète.** Préparation du cahier comme suite U recevable ; aucun second développement UI concurrent trouvé. Pas de moment A complet : aucune attribution/lancement nouveau et aucun audit exhaustif de toutes les fiches/109 signes globaux.

- ERGO.ecran-projet, ecrans-prioritaires, tests-guide sont déjà à U.
- ECHELLES.md/exemples livrés : CH-66 résolu, EC-12 fermé, fusion ebb47453. ERGO.echelles-seuils restée « prévu » est obsolète ; coordination à réaligner.
- Branches de chantiers distantes/locales examinées : zéro commit non intégré.
- enamel-kepler c2a82608 : un commit préparation/test mail, pas d’UI concurrente.
- recette-windows dc276f96 : douze commits rapports/preuves, historique indépendant sans base commune ; aucune source UI nouvelle.
- Campagne Linux 6a2489e8 : un commit outils campagne.
- Worktrees u-l34, s-afef7f9ea98c, enamel-kepler propres.
- Défauts champs/fermetures/listes à douze/quatre groupes confirmés indépendamment.
- Synchronisation des préférences non déclarée dans le module UI actuel : hors lot sans coordination K.
- Documents à L ; Studio/nouveaux contrats après moment B. ProjectHistory : autorisation MC119 limitée à l’extraction réalisée, pas une refonte générale.

Relecture finale du cahier : prêt pour remise documentaire après clarification du partage S (guide/contenu) et U (aide dans l’application).

**Libres maintenant :** cahier, priorités, parcours, recette. **Avant réalisation :** moment A/B et attribution complets. Aucune levée globale d’écarts ou conformité produit déduite.

## 7. Consigne prête à transmettre

> Réaliser la tranche A du lot UI Project OS en continuité U. Lire ce cahier, AGENTS.md, CLAUDE.md, références produit et procédure. Actualiser les branches et chercher les travaux non intégrés. Déclarer les zones au moment A, sans chantier concurrent. Réutiliser charte/calculs/droits/contrats. Priorité : associations champs, dialogues/clavier, protection saisies, onglets. Capturer avant modification, tester comportements utiles et produit assemblé. Livrer par tranches avec captures, commandes, résultats, limites Windows et écrans pour S. Toute extension L/K/M/R/P/S exige demande ciblée et moment B. Ne pas pousser, diffuser ni remplacer une installation sans demande explicite.

## 8. Sources

Référentiel : AGENTS.md, CLAUDE.md, docs/DEVIN_LOCAL.md, PRODUCT_VISION.md, DECISIONS.md, USE_CASES.md, ARCHITECTURE_GUARDRAILS.md, DELIVERY_PLAN.md, fiche U, procédure/registre, coordination, CHARTE.md, ADR-U1.md, TON.md, GLOSSAIRE.md, ECHELLES.md, sources renderer citées.

Sources publiques consultées le 11 octobre 2026 : [onglets W3C](https://www.w3.org/WAI/ARIA/apg/patterns/tabs/), [dialogues W3C](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/), [reflow W3C](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html), [cibles W3C](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html). Points de recette, pas preuves de conformité produit.

