# Comparaison avec la première version (FPD V1.96.0 « Workflow Projets IT ») — 2026-10-25

- **Source** : archive fournie par le propriétaire, `FPD_V19600_Consolidation_Socle_Stable.zip` (98 fichiers, 2,4 Mo, application web locale
  servie par un script PowerShell, données en JSON). **Lue, jamais exécutée.** Elle reste dans les dépôts de la session (`/root/.claude/uploads/`) et
  **n'est pas ajoutée au dépôt** (elle contient un mot de passe d'administrateur par défaut et du code non revu).
- **Parole du propriétaire** [D] : « c'est la toute première vision que j'avais de project os » ; « il faut que sa reprenne ce que cette outil fait
  et le compte rendu automatique fonctionnait déjà dans cette version ».
- **Lu** : `LISEZ_MOI`, `CHANGELOG.md`, `documentation/` (guide de diffusion des présentations, guide d'import Google Slides), README de l'application,
  en-têtes et fonctions de `meeting-report-versioning.js` et de `app.js` (génération et validation du compte rendu), liste des fichiers et
  intitulés de `data/meeting-templates.js`. **Pas lu en entier** : les 745 Ko de JavaScript ; rien n'a été essayé. Tout ce qui suit est donc [V] sur
  les textes, [N] sur le comportement réel.
- **Règle de `CLAUDE.md` respectée** : cette archive est ancienne et liée à la méthodologie de la DSI ; aucune de ses règles métier n'entre dans le noyau.
  Ses contenus propres à la méthode (types de remarques par acteur, questions par jalon, référentiels) ne peuvent devenir qu'un **pack de méthode
  facultatif**, validé par le propriétaire.

## Ce que faisait la première version [V sur les textes]

| Fonction | Comportement décrit |
|---|---|
| Compte rendu automatique | à la clôture de la séance, généré à partir des données structurées de la réunion ; versions brouillon (0.x) puis **validée 1.0** ; refus de valider si les données ont changé depuis la génération (empreinte de la source) ; fichier HTML rangé dans le dossier de la réunion, ajouté aux traces et à l'historique du projet, proposé au téléchargement ; référence le support de présentation utilisé |
| Contrôles à la clôture | décisions non finalisées, actions sans responsable ou échéance, réserves bloquantes ouvertes, présences non qualifiées |
| Saisie pendant la séance | participants, décisions, actions, **réserves**, remarques par diapositive et générales |
| Remarques catégorisées | par acteur : demandeur, sponsor, DSI, RSSI, DPO, exploitation et support, avis divergent, hypothèse, information pour la phase suivante |
| Modèles de réunion | par phase ou jalon, avec ordre du jour, réserves ouvertes, actions en retard, points ouverts précédents, décisions antérieures, questions de qualification |
| Diffusion de présentation | support PowerPoint (`.pptx`, `.ppt`) ou **instantané local d'un Google Slides** (le lien est gardé, rien n'est diffusé depuis Google) ; **console de l'animateur** (diapositive courante et suivante, temps, remarques, onglets Participants, Décisions, Actions, Réserves) et **écran de diffusion** sur un second écran, pause, raccourcis clavier |
| Droits | propriétaire du projet, partage explicite, héritage hiérarchique (N+1), affectation opérationnelle, mode administrateur « Voir comme » en lecture seule ; propriétaire changé côté serveur après un transfert |
| Stockage | JSON derrière un serveur local, avec choix d'un **dossier réseau** ; écritures atomiques avec copie `.bak` |

## Écart avec ProjectOS aujourd'hui [V sur le code et le guide de ProjectOS]

| Fonction | ProjectOS | Écart |
|---|---|---|
| Compte rendu généré depuis des données structurées | oui, bouton « Générer le brouillon », sans IA, version 1 figée puis version 2 avec motif | proche |
| Réserves (statut ouvert, bloquant, levée) | absentes | à créer |
| Remarques catégorisées par acteur | absentes (une section « faits » libre) | à créer, contenu = pack facultatif |
| Contrôles à la clôture | non trouvés | à créer |
| Validation refusée si la source a changé (empreinte) | non trouvée | à créer |
| Export du compte rendu en fichier, rangé dans la réunion, téléchargeable | **aucun** | à créer |
| Console animateur + écran de diffusion | absents | à créer (voir coûts) |
| `.pptx` comme support de séance | seulement comme modèle à remplir | à créer |
| Instantané Google Slides | absent | à créer ou remplacé par « ouvrir le `.pptx` exporté » |
| Propriétaire, partage explicite, relais, lecture pour tous | prévus (RC-16, RC-17) | à construire |
| Héritage hiérarchique (N+1) | absent, non demandé dans RC-4 | **question au propriétaire** |
| « Voir comme » en lecture seule | absent | à décider |
| Dossier réseau | prévu pour les documents (RC-18) | à construire |

## Coûts de la reprise [H, % du quota hebdomadaire]

| Lot | Contenu | Coût |
|---|---|---|
| Séance et compte rendu complets | réserves, remarques catégorisées, contrôles de clôture, génération à la clôture avec empreinte, brouillon puis validé, export du fichier rangé dans la réunion (remplace `PIL-CR` et la piste A) | 8 à 12 % |
| Console de séance sans diapositives | second écran avec notes, participants, décisions, actions, réserves ; le diaporama se projette dans PowerPoint ou Google Slides | 4 à 6 % |
| Diapositives dans ProjectOS | rendu des diapositives, écran public, pause, synchronisation : le moteur actuel ne traite que le texte [N] | 10 à 15 % ou plus, à chiffrer |
| Pack de méthode DSI | modèles de réunion, catégories de remarques, questions par jalon repris de `meeting-templates.js`, **après validation par le propriétaire** | 3 à 5 % |

## Pourquoi le coût est élevé (réponse à RC-22) [H, non mesuré]

1. **Le processus, pas le code.** Chaque fonctionnalité de ProjectOS passe par une fiche, une construction, une relecture indépendante, une intégration
   et la suite complète (plus de 6 000 tests). La première version était un prototype de recette manuelle. Les 8 à 12 % de l'estimation viennent
   de ce coût par tranche mesuré sur les sessions existantes (50 à 85 $ par tranche, contextes de 250 000 à 560 000 jetons, modèle le plus cher).
2. **L'architecture.** La première version stockait du JSON derrière un serveur local ; ProjectOS a une base locale, des droits, une
   synchronisation, des migrations figées. Chaque nouvelle donnée (une « réserve », par exemple) traverse tout cela.
3. **Mon estimation est grossière** : elle n'a pas de marge mesurée et peut être trop haute.

**Comment la baisser (à confirmer par un essai court, ≈ 1 à 2 %)** :
- *Configurer plutôt que coder* : une « réserve » et une « remarque » peuvent être des types d'objets du Studio, avec leurs états (ouverte,
  bloquante, levée) et un champ « acteur » ; les contrôles de clôture peuvent être des règles de transition de la réunion. Il resterait un petit
  ajout générique (une section de compte rendu qui liste les objets d'un type), l'empreinte de la source et l'export en fichier.
- *Processus allégé* pour ces lots : session neuve, modèle économique, une seule relecture.
- *Réutiliser la logique de la première version* (`meeting-report-versioning.js`, 11 Ko ; construction du HTML), propriété du propriétaire, relue avant reprise.
- Avec ces trois leviers, le lot « séance et compte rendu complets » pourrait tomber vers **4 à 7 %** [H, à vérifier].
