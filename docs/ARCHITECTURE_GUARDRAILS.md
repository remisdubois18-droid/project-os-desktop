# Garde-fous d'architecture — concepts, pas choix de stack

## Frontières recherchées

1. **Noyau technique** : espaces de travail, persistance, identités, permissions, événements, versionnement, migrations, sauvegarde, contrats d'extension.
2. **Définitions configurables** : méthodes, objets, champs, formulaires, états, transitions, règles, vues, types de réunion, modèles.
3. **Exécution projet** : instances de projets et d'objets, jalons, validations, données et historique.
4. **Modules de présentation** : cockpit, listes, Kanban, Gantt, calendrier, matrice des risques, documents et réunions.
5. **Fournisseurs et connecteurs** : édition documentaire, stockage, transcription, IA, import/export et systèmes tiers.

Ces frontières sont une hypothèse d'architecture à vérifier par prototype. Aucun framework, langage ou base précise n'est validé ici.

## Invariants à préserver

- Le démarrage, l'édition et la sauvegarde des fonctions essentielles ne nécessitent ni réseau ni IA.
- Une action, décision ou valeur métier possède une identité stable. Les vues n'en créent pas des copies divergentes.
- Les champs et règles d'une méthode sont versionnés. Une publication ne modifie pas silencieusement les projets existants.
- Une validation ou décision officielle ne provient jamais directement d'une proposition IA.
- Une divergence entre sources est visible et arbitrable. Une synchronisation ne choisit pas automatiquement quelle vérité métier écraser.
- Toute extension demande uniquement les capacités dont elle a besoin et ne peut contourner le contrôle des permissions du noyau.
- Les données, documents et définitions sont sauvegardables, exportables et restaurables avec vérification d'intégrité.
- Un échec de fournisseur externe ou IA ne corrompt pas le projet et ne bloque pas les parcours essentiels.
- Aucun fichier de code de `src/` ne dépasse 1 500 lignes (`npm run lint:taille`, D-343) : un service qui grossit se découpe par sous-domaine, en couches qui s'héritent et n'appellent que les couches au-dessous d'elles.

## Interfaces à spécifier avant développement parallèle

- Définition de méthode et version publiée.
- Schéma des objets et migration de schéma.
- Identité des objets projet et événements d'historique.
- API interne des tâches/actions commune à la liste, Kanban, planning et réunion.
- Contrat de validation humaine et de provenance des propositions IA.
- Contrat de capacité des extensions et fournisseurs.
- Contrat d'import/export et de propriété de donnée par connecteur.

Chaque contrat doit prévoir erreurs, compatibilité, versioning et tests. Un agent ne crée pas seul une variante concurrente d'un contrat partagé.

## Sélection de composants existants

Pour toute bibliothèque ou moteur candidat : fonction réelle, intégrabilité desktop locale, licence du code **et des modèles/données distribués**, activité du projet, sécurité, taille, ressources nécessaires, mode hors ligne, exportabilité et coût total. Consigner la décision et les alternatives ; ne pas télécharger ni intégrer une dépendance opaque sans revue.

