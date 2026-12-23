# Consigne de chantier — Un dossier par projet : la sauvegarde de l'ensemble

Tranche 7 de l'étude `docs/conception/ESPACE_DE_TRAVAIL_ET_PROJETS.md` (partie 5), après la réponse du propriétaire (D-485, question 6 A) ; règle aussi le constat FSE-10 de l'audit. Chantier lancé par la coordination (D-292 : un chantier = une conversation).

- Code du chantier : `sauvegarde-ensemble`
- Branche : `claude/sauvegarde-ensemble` (ou celle que ta session impose), partie de `main` à jour, étape C de `dossiers-projet-1` comprise
- Modèle et effort : Opus 5.6, effort élevé (conservation et effacement des copies de sécurité)
- But : une seule sauvegarde à surveiller, qui prend tout, qui nomme ce qu'elle n'a pas pris, et qui n'efface jamais la dernière copie des fichiers d'un projet.

## Ce qui est décidé, ce qui ne l'est pas

- Décidé (D-485) : la sauvegarde programmée prend l'Espace de travail et tous les dossiers de projet joignables, et nomme ceux qu'elle n'a pas pu prendre. Dix dernières proposées (D-468).
- **Déjà construit par `dossiers-projet-1`, à ne pas refaire** : la prise des documents et des pièces jointes (`projectfolder/backup.ts`), le nom des dossiers manqués, la restauration qui range ces fichiers dans l'Espace de travail sans rien écrire dans un dossier de projet. Vérifie ces points sur l'application assemblée, et ne corrige que ce qui manque.
- Question posée au propriétaire le 22/12 : la clé de secours ouvre-t-elle aussi les sauvegardes ? Recommandation : oui. Prépare cette partie dans une demande **séparée**, qui ne se livre qu'après sa réponse. **Réponse du propriétaire le 23/12 : oui, les sauvegardes aussi** (décision D-501 réservée).

Deux demandes, dans cet ordre.

### Demande A : la dernière copie, la taille, ce que l'écran dit

1. **La dernière copie d'un projet n'est jamais retirée.** Quand le dossier d'un projet est resté absent, la dernière sauvegarde qui contient ses fichiers sort de la règle « garder les N dernières », tant qu'une plus récente ne les contient pas. L'écran la nomme et dit pourquoi elle reste. Même règle pour un fichier du projet manquant ce jour-là (`missing`). Le calcul à blanc de l'écran (`previewRotation`) et la rotation réelle restent d'accord.
2. **Un projet effacé pour de bon** ne retient plus aucune copie : l'effacement (D-326, D-379, D-421) et les durées de conservation passent avant cette règle. Un essai le prouve.
3. **Rappel « jamais sauvegardé »** (D-371) : il compte l'ensemble. Un projet dont le dossier n'a pas été pris depuis plusieurs jours est nommé, même si la sauvegarde de l'Espace de travail est récente ; propose le nombre de jours.
4. **Un contenu identique emporté une seule fois** (FSE-10 : un import de 150 Mio donnait une sauvegarde de 317 Mo). Vois d'abord où sont les doubles aujourd'hui (copie de travail et version en cours, pièce jointe et contenu gardé), mesure, puis choisis. Si le format de l'archive change : nouveau numéro de version, anciennes sauvegardes toujours lisibles, application plus ancienne qui refuse la nouvelle sans rien abîmer, et contrôle complet à la relecture comme aujourd'hui.
5. **Restaurer.** À l'identique ou comme copie : les projets sont rangés dans l'Espace de travail, et un dossier encore en place se reprend par « Choisir le dossier… » ou « Retrouver le dossier… ». Une copie restaurée est détachée : elle n'écrit dans aucun dossier de l'Espace de travail d'origine tant que la personne ne l'a pas rattachée, projet par projet. Prouve-le, y compris pour les comptes rendus validés et les retraits en attente.
6. **Compte rendu de la sauvegarde** : ce qui est pris, ce qui ne l'est pas et pourquoi, projet par projet, en une phrase chacun. Rien n'est dit « sauvegardé » qui n'a pas été relu.
7. **Dossier lent ou absent** : la sauvegarde programmée ne fige ni l'application ni sa fermeture ; elle passe au projet suivant. Sers-toi de l'accès borné existant et des mesures de `essai-dossier-partage`.
8. **Sauvegarde coupée au milieu** (demande 194) : le reste `.posbackup-en-cours-…` est retiré à la sauvegarde suivante, sans attendre que l'application soit relancée, et lui seul.
9. **Sauvegarde d'un seul projet** : l'étude la propose, le propriétaire ne l'a pas demandée. Ne la construis pas. Dis en cinq lignes si elle sert encore à quelque chose à côté de l'archive à lire, du fichier d'échange et de la copie déposée dans le dossier.

### Demande B : la clé de secours ouvre les sauvegardes (après la réponse du propriétaire)

1. Une enveloppe de plus dans la sauvegarde, fermée avec la partie publique de la clé de secours (`sealRecoveryEnvelope`, contexte propre à ce format et à ce fichier). Rien ne change pour un Espace de travail sans clé de secours.
2. La référence est celle de la base chiffrée, jamais celle d'un fichier du disque (D-489, point 5 de la consigne `cle-secours`).
3. L'écran de restauration propose « J'ai ma clé de secours ». Il dit que les sauvegardes déjà faites ne s'ouvrent qu'avec leur mot de passe, et qu'une feuille refaite n'ouvre pas les sauvegardes d'avant.
4. Accorde la feuille, l'aide, le guide et la page RGPD.

## Essais attendus

- Dix sauvegardes de suite avec un dossier absent depuis la troisième : la dernière qui contient ses fichiers est toujours là, l'écran la nomme ; dossier revenu, elle repart avec les autres.
- Projet effacé pour de bon : aucune copie n'est retenue pour lui.
- Taille avant et après sur un Espace de travail avec de gros documents et des pièces jointes en double.
- Une sauvegarde de la 0.9.0 et une de la 0.9.1 se restaurent.
- Coupures : disque plein, dossier de sauvegarde retiré, application arrêtée pendant la rotation : aucune copie bonne n'est perdue.
- Restauration comme copie, dossiers d'origine joignables : empreinte de tous leurs fichiers identique avant et après une heure d'usage simulé.
- Un parcours à l'écran dans l'application assemblée : deux projets, un dossier absent, sauvegarde, restauration, reprise du dossier.

## Fichiers

Attribués à ce chantier :

- src/backend/modules/backup/, src/renderer/features/backup/
- src/backend/modules/projectfolder/backup.ts
- src/core/contracts/api/backup.ts, docs/formats/ (sauvegarde), docs/exploitation/, docs/guide/, docs/guide/NOUVEAUTES.md

À ne pas modifier (autre chantier ouvert) :

- le reste de src/backend/modules/projectfolder/, src/backend/modules/projectfile/ et le module neuf de la copie déposée (`etat-depose`)
- src/backend/workspace/keys.ts, recovery-key.ts et key-renewal.ts : signale un besoin au lieu de les changer

## Règles d'écran depuis D-488

Lis `docs/ergonomie/CHARTE.md`. Une feuille de style neuve va dans `@layer ecrans { … }` ; tailles et graisses par les jetons `--size-*` et `--weight-*` ; dates par `src/renderer/components/dates.ts` ; pas de caractère à la place d'une icône (`<Sign kind=…/>`).

## Règles communes à tous les chantiers de l'audit du 21/12

- Lis `CLAUDE.md` puis les documents qu'il cite avant de toucher au code. Ces consignes ne remplacent pas `CLAUDE.md`.
- Base de travail : `main` à jour au lancement. Travaille sur ta branche, intègre `main` régulièrement (`git fetch origin main && git merge origin/main`) et au moins une fois juste avant de rendre.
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
- Le rapport d'audit complet : https://claude.ai/artifact/2YpPrhq5TbRyQP7FqBY8to (document « Audit complet de Project OS Desktop (version 0.9.1) »).

