# Consigne de chantier — Fiches et vues transverses

Suite de l'audit complet du 21/12/2026. Chantier lancé par la coordination le 22/12/2026 (D-292 : un chantier = une conversation).

- Code du chantier : `fiches-vues` · lots suivants
- Branche : `claude/audit2112-fiches-vues`, partie de `main` à jour
- Modèle et effort : Opus 5.6, effort moyen. Niveau 2 : développement courant sur la fiche d'un élément et les listes, sans changement de structure des données.
- But : Que la fiche d'un élément dise clairement ce qui manque et ce qui est enregistré, et qu'on reconnaisse le projet d'un élément dans les listes qui en mélangent plusieurs.

## Ordre de travail

1) RCD-19 et ERG-15 (vues qui mélangent les projets). 2) NOV-11, ERG-14, ERG-19 (fiche). 3) ERG-12 (Risques). 4) Montants affichés par `formatMoney`. 5) ERG-07 : proposition seulement.

## Fichiers

Attribués à ce chantier :

- src/renderer/features/projects/ItemEditor.tsx et ses feuilles de style
- src/renderer/features/my-work/, reminders/, search/, decisions/, raid/
- src/renderer/features/portfolio/ (affichage des références d'éléments)
- src/core/domain/qualified-ref.ts (déjà écrit par la n° 161 : `qualifiedRef(project, ref)`)
- src/renderer/features/finance/ (affichage des montants seulement)

Partagés avec un autre chantier (zone limitée) :

- src/renderer/features/my-work/MyWorkPage.tsx : Outils RGPD y ajoute une ligne de rappel de conservation ; garde l'endroit des rappels facile à étendre

À ne pas modifier (autre chantier) :

- src/renderer/features/studio/, documents/, shell/Welcome.tsx (Mots et messages)
- src/renderer/features/people/, src/backend/modules/trash/ (Outils RGPD)
- src/renderer/components/leave-guard.ts, src/main/ (Verrouillage)
- src/core/finance/ hors `format.ts` : le calcul et la règle d'arrondi de D-471 ne changent pas

## Règles communes à tous les chantiers de l'audit du 21/12

- Lis `CLAUDE.md` puis les documents qu'il cite avant de toucher au code. Ces consignes ne remplacent pas `CLAUDE.md`.
- Base de travail : `main` à jour au lancement (au moins `6805ee36a`, fusion de la demande 165). Travaille sur ta branche, intègre `main` régulièrement (`git fetch origin main && git merge origin/main`) et au moins une fois juste avant de rendre.
- Avant de corriger un constat, **vérifie qu'il est toujours vrai** dans le code de `main` (les vagues 1 à 5 en ont déjà corrigé une partie, même sans le dire). S'il ne l'est plus, dis-le dans ton compte rendu avec la preuve.
- La « correction proposée » vient de l'expert de l'audit. C'est une piste, pas un ordre : garde-la si elle tient, adapte-la si le code montre mieux, et explique tout écart.
- **Ne tranche aucune décision du propriétaire.** Quand une correction contredit une décision écrite (`docs/decisions/D-*.md`, `docs/DECISIONS.md`) ou en demande une nouvelle, arrête-toi sur ce point : écris une proposition courte (deux options au plus, avec avantages et risques, en français simple) dans la demande de modification et pose la question au propriétaire dans cette conversation. Continue les autres points en attendant.
- Ne touche pas aux réglages de GitHub (protection de branche, alertes, secrets) : ce sont des gestes du propriétaire.
- **Fichiers** : ne modifie que les fichiers attribués à ton chantier (section « Fichiers »). Un fichier « partagé » se modifie seulement dans la zone indiquée, par des changements courts. Si tu dois sortir de ce périmètre, dis-le dans le compte rendu et garde le changement le plus petit possible.
- Données : aucune perte possible des données existantes. Toute évolution de format reste lisible pour les espaces et fichiers déjà créés (essai de compatibilité à l'appui).
- Aucun secret, mot de passe ou clé dans le code ni dans les essais (valeurs d'essai générées).
- Pas de `npm audit fix`.
- Essais : ajoute ou mets à jour les essais de chaque correction, puis lance les contrôles (`npm run typecheck`, `lint`, `lint:boundaries`, `lint:taille`, `lint:docs`) et les essais des modules touchés. La suite Vitest complète tourne sur GitHub à chaque demande : inutile de la refaire en local. Pour un changement visible à l'écran, ajoute ou adapte un parcours `tests/e2e/` et lance-le dans l'application assemblée (`npm run build` puis `node scripts/run-e2e.mjs tests/e2e/<fichier>.spec.ts --trace off`, qui passe par un écran virtuel sous Linux). Une capture ou un essai simulé ne suffit pas.
- Changement visible par la personne qui utilise l'application : une ligne en français simple dans `docs/guide/NOUVEAUTES.md`, à la fin de la section « 0.9.1 — en préparation » (les conflits de cette section seront réglés à l'intégration).
- `docs/STATUS.md` : ne le modifie que si l'état d'un cas d'usage change.
- Relecture : avant de conclure, fais relire ton différentiel complet par un sous-agent Opus 5.6 distinct, qui n'a pas écrit le code (règle de `CLAUDE.md` pour les niveaux 2 et 3 qui touchent aux données, à la sécurité ou à l'architecture). Corrige ce qu'il trouve de fondé.
- Livraison : pousse ta branche et ouvre **une demande de modification en brouillon** vers `main` (titre en français, corps qui suit le modèle du dépôt s'il existe). Ne la fusionne pas : l'intégration est faite par la coordination après relecture.
- Quota : pas d'essai programmé ni récurrent, pas de passage complet répété sans raison, une seule relance d'un contrôle GitHub.
- Numéro de décision : n'en prends pas toi-même ; la coordination les attribue à l'intégration (écris le texte proposé dans la demande).
- Compte rendu final (dans la demande et dans cette conversation), en français simple, sans jargon : constats traités (avec la référence), fichiers modifiés, commandes de vérification lancées et leurs résultats, limites, décisions encore ouvertes, puis les trois lignes de `CLAUDE.md` (niveau, modèle et effort, vérifications).
- Le rapport d'audit complet : https://claude.ai/artifact/2YpPrhq5TbRyQP7FqBY8to (document « Audit complet de Project OS Desktop (version 0.9.1) »). Les textes utiles sont recopiés ci-dessous.

## Montants affichés

`formatMoney` (src/core/finance/format.ts, n° 161) n'est employé par aucun écran. Fais-le employer partout où un montant du budget est affiché, avec les exports de ces écrans, pour que la somme des montants affichés soit le total affiché (D-471). Pas de changement du calcul.

## Constats à traiter

### RCD-19 — Mineure, effort estimé S

- Constat : La référence d’un élément n’est unique que dans son projet : deux tâches portent « A-3 » dans les vues transverses.
- Preuve relevée (21/12) : core/migrations.ts:100 (UNIQUE (project_id, ref)).
- Correction proposée par l'expert : Afficher une référence qualifiée par le code du projet dans Mon travail, Rappels et recherche.
- **Note de la coordination** : choix du propriétaire (D-471) : le code du projet devant la référence (« SIRH · A-3 ») dans toute vue qui mélange plusieurs projets : Mon travail, Rappels, recherche, registre des décisions tous projets, portefeuille, et les exports de ces vues. Emploie `qualifiedRef`. Dans un projet ouvert, la référence reste courte. La référence enregistrée ne change pas.

### ERG-15 — Moyenne, effort estimé S

- Constat : « À faire aujourd’hui » liste des échéances aux 25 et 26/12 ; deux tâches de projets différents portent la même référence A-1.
- Preuve relevée (21/12) : Captures b-ma-journee-mon-travail et g10-rappels.
- Correction proposée par l'expert : Renommer le bloc « Cette semaine » ou le limiter au jour ; préfixer la référence par le code du projet.
- **Note de la coordination** : la référence qualifiée règle la seconde moitié. Pour le titre du bloc, garde le mot « À faire aujourd'hui » (D-454) si le contenu peut être limité au jour ; sinon propose.

### NOV-11 — Mineure, effort estimé S

- Constat : Dates incohérentes : deux cadres d’erreur en haut, champs de date hors de vue, « Créer » actif.
- Preuve relevée (21/12) : Captures 16 et 17 ; ItemEditor.tsx:526 et 541-552.
- Correction proposée par l'expert : Erreur sous le champ Échéance avec focus ; supprimer le cadre générique.
- **Note de la coordination** : Navigation (n° 160) et Fiabilité (n° 156) ont repris la fiche : vérifie d'abord.

### ERG-14 — Mineure, effort estimé S

- Constat : Entrée dans le Titre crée l’action sans responsable ni échéance, et rien ne signale ce manque.
- Preuve relevée (21/12) : Sonde b-gestes (gestes.txt) ; capture g09 (A-8 sans responsable ni date).
- Correction proposée par l'expert : Message « A-8 créée sans responsable ni date » avec un lien « Compléter ».

### ERG-19 — Mineure, effort estimé S

- Constat : Les messages de réussite citent la référence (« A-8 ») sans le titre et se posent sur la fiche ouverte.
- Preuve relevée (21/12) : ItemEditor.tsx:376 et 480 ; captures g07 et g09.
- Correction proposée par l'expert : Citer le titre de l’élément ; placer le message hors des champs.
- **Note de la coordination** : la n° 160 a ajouté une notification « Annuler » à la suppression : garde un seul style de message.

### ERG-12 — Moyenne, effort estimé S

- Constat : Risques : « Créer une action de traitement » et « Le risque s’est réalisé » restent hors cadre, même en 1280 × 720.
- Preuve relevée (21/12) : Sonde c-tailles (tailles.txt, trois formats d’affichage).
- Correction proposée par l'expert : Ces deux gestes dans la fiche du risque et dans un menu en début de ligne ; 5 colonnes visibles au plus.
- **Note de la coordination** : la colonne « Traitement » est déjà passée en tête (n° 160). Reste : choix des colonnes visibles, 5 au plus par défaut, et les deux gestes dans la fiche du risque.

### ERG-07 — Moyenne, effort estimé M

- Constat : Fiche d’une action : le statut s’enregistre aussitôt, les champs au bouton ; « Toutes les modifications sont enregistrées » voisine un « Enregistrer » actif.
- Preuve relevée (21/12) : ItemEditor.tsx:510-513 et 625 ; capture g07-fiche-action ; limite écrite dans D-392.
- Correction proposée par l'expert : Un seul mode : enregistrement automatique avec l’heure, ou statut compris dans « Enregistrer » ; bouton grisé sans changement.
- **Note de la coordination** : « Enregistrer » est déjà grisé sans changement (n° 160). Le reste (un seul mode d'enregistrement) change le modèle réécrit par Fiabilité : **ne code pas**, écris une proposition courte à deux options pour le propriétaire.
