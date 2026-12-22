# Consigne de chantier — Fiche d'un élément : tout s'enregistre seul

Suite de l'audit complet du 21/12/2026. Chantier lancé par la coordination le 22/12/2026 (D-292 : un chantier = une conversation).

- Code du chantier : `fiche-enregistrement` · lots suivants
- Branche : `claude/audit2112-fiche-enregistrement`, partie de `main` à jour
- Modèle et effort : Opus 5.6, effort élevé. Niveau 2 : la manière d'enregistrer une fiche change ; le risque est de perdre ou d'écraser une saisie.
- But : Dans la fiche d'un élément, chaque champ est gardé dès qu'on le quitte, avec l'heure affichée ; plus de différence entre le statut et les champs.

## Décision du propriétaire (D-478, 22/12/2026)

Choix « Tout s'enregistre seul », à la question « Comment enregistrer une fiche : garder un seul geste ou deux ? ». Ce que disait l'option : « Chaque champ est gardé dès qu'on le quitte, avec l'heure affichée. Rien ne se perd, mais une faute de frappe est gardée aussitôt et se corrige par l'historique. »

Cette décision remplace, pour la fiche d'un élément existant, la limite écrite dans D-392 (deux modes d'enregistrement). Elle ne vaut ni pour la création d'un élément, ni pour les autres écrans.

## Points à régler

1. **Quand un champ part.** Un texte part quand on quitte le champ ; une liste, une case, une date choisie partent au choix. Un long texte (description) part aussi pendant une pause de frappe, si cela reste simple. Rien ne part si la valeur n'a pas changé.
2. **Ce que l'écran dit.** Une seule phrase, toujours au même endroit : « Enregistré à 14 h 32 », « Enregistrement… », ou ce qui empêche d'enregistrer. Annoncée aux lecteurs d'écran sans répétition à chaque champ. Le bouton « Enregistrer » disparaît de la fiche d'un élément existant ; « Fermer » suffit.
3. **Saisie incohérente ou incomplète** (titre vide, fin avant le début, champ exigé vidé) : elle reste à l'écran, n'est pas enregistrée, et l'erreur est sous son champ (NOV-11, n° 172). Les autres champs valides s'enregistrent quand même si le noyau l'accepte. À la fermeture, une saisie non enregistrée est annoncée par la garde de sortie, comme aujourd'hui. Le curseur ne quitte jamais un champ où la personne a déjà commencé à écrire : aujourd'hui, un refus qui arrive en retard le ramène au champ fautif et la frappe suivante peut tomber dans le mauvais champ (vu dans le parcours `bao26-trois-points`).
4. **Revenir en arrière.** Une faute de frappe est gardée aussitôt : il faut donc pouvoir la défaire. Au moins : Ctrl+Z dans le champ tant qu'il a le curseur, et un geste « Annuler » qui remet la valeur d'avant la dernière modification de la fiche. L'historique de l'élément montre déjà l'ancienne et la nouvelle valeur : vérifie qu'il suffit à retrouver la valeur perdue.
5. **Deux modifications en même temps** (RCI-01, n° 161) : seul le champ touché est envoyé, avec la version lue. Un champ changé ailleurs entre-temps, avec une autre valeur, est nommé et n'est jamais écrasé sans accord. Deux envois de la même fiche ne se croisent pas : ils partent l'un après l'autre.
6. **Historique lisible.** Une série de petites modifications ne doit pas noyer l'historique : mesure ce que donnent dix champs modifiés à la suite, puis regroupe à l'affichage si besoin. Le journal enregistré (D-397, chaîné) ne change pas.
7. **Statut.** Il s'enregistre déjà aussitôt. Un bouton de statut attend l'enregistrement en cours, puis vérifie les conditions. Retire les phrases qui expliquaient les deux modes.
8. **Fermeture de l'application ou de l'espace.** Le champ encore sous le curseur est enregistré avant de fermer : réutilise `src/renderer/components/before-close.ts` (n° 166), sans mécanisme de plus.
9. **Création.** Rien ne change : le bouton « Créer » reste, avec les champs exigés et le message « sans responsable ni date » (ERG-14).
10. **Projet clôturé ou archivé, élément supprimé** : aucune écriture, comme aujourd'hui.

Mesure le temps d'un enregistrement sur un projet de 2 000 éléments : la frappe ne doit pas ralentir et la fiche ne doit pas sauter ni perdre le curseur après un enregistrement.

## Fichiers

Attribués à ce chantier :

- src/renderer/features/projects/ItemEditor.tsx, item-merge.ts, item-issues.ts et leurs feuilles de style
- src/renderer/features/projects/ProjectHistory.tsx et la section « Historique » de la fiche (affichage seulement)
- les pages du guide qui décrivent l'enregistrement d'une fiche

Partagés avec un autre chantier (zone limitée) :

- src/renderer/components/leave-guard.ts et before-close.ts : Verrouillage y ajoute la mise à l'abri des saisies ; emploie ce qui existe, n'en change pas le contrat. Si un ajout est indispensable, dis-le dans la demande.
- src/backend/modules/core/items.ts : seulement si l'enregistrement d'un champ seul le demande vraiment

À ne pas modifier (autre chantier) :

- src/main/, src/preload/ (Verrouillage, Interface servie par l'application)
- src/renderer/features/people/, src/backend/modules/trash/ (Outils RGPD)
- src/renderer/features/studio/, documents/, meetings/

`ItemEditor.tsx` compte plus de 1 000 lignes : range la logique d'enregistrement dans un fichier à part, avec ses essais.

## Règles communes à tous les chantiers de l'audit du 21/12

- Lis `CLAUDE.md` puis les documents qu'il cite avant de toucher au code. Ces consignes ne remplacent pas `CLAUDE.md`.
- Base de travail : `main` à jour au lancement (avec la fusion de la demande 170). Travaille sur ta branche, intègre `main` régulièrement (`git fetch origin main && git merge origin/main`) et au moins une fois juste avant de rendre.
- Avant de corriger un constat, **vérifie qu'il est toujours vrai** dans le code de `main` (les demandes 149 à 172 en ont déjà corrigé une partie, même sans le dire). S'il ne l'est plus, dis-le dans ton compte rendu avec la preuve.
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

## Constat à traiter

### ERG-07 — Moyenne, effort estimé M

- Constat : Fiche d’une action : le statut s’enregistre aussitôt, les champs au bouton ; « Toutes les modifications sont enregistrées » voisine un « Enregistrer » actif.
- Preuve relevée (21/12) : ItemEditor.tsx:510-513 et 625 ; capture g07-fiche-action ; limite écrite dans D-392.
- Correction proposée par l'expert : Un seul mode : enregistrement automatique avec l’heure, ou statut compris dans « Enregistrer » ; bouton grisé sans changement.
- **Note de la coordination** : les parcours d'écran qui cliquent « Enregistrer » dans une fiche sont nombreux. Mets-les en phase par une aide commune de `tests/e2e/helpers/`, sans attente fixe : attends la phrase « Enregistré à … ».
