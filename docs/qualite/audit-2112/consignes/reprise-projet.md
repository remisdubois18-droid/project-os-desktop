# Consigne de chantier — Un dossier par projet : reprendre un projet depuis son dossier

Tranche 6 de l'étude `docs/conception/ESPACE_DE_TRAVAIL_ET_PROJETS.md` (parties 2.3, 4.2, 4.5 et 6), après les réponses du propriétaire (D-485, questions 1, 3 et 4). Chantier lancé par la coordination (D-292 : un chantier = une conversation).

- Code du chantier : `reprise-projet`
- Branche : `claude/reprise-projet` (ou celle que ta session impose), partie de `main` à jour, avec `etat-depose` (demandes A et B)
- Modèle et effort : Opus 5.6, effort élevé (mot de passe d'un projet, risque de mélanger deux suites d'un même projet)
- But : PC neuf, second poste ou collègue : on montre le dossier du projet, on prouve qu'on a le droit de l'ouvrir, et le projet est là, à jour de la dernière copie déposée.

## Ce qui est décidé, ce qui ne l'est pas

- Décidé (D-485) : un seul mot de passe au quotidien ; un mot de passe propre à un projet seulement quand son dossier est partagé ou remis à quelqu'un ; la clé de secours ouvre un dossier de projet, même seul.
- Décidé (D-61) : une seule personne écrit à la fois ; deux suites différentes ne se fusionnent jamais.
- Ne va pas dans le dossier, donc ne se retrouve pas : son, transcriptions, notes privées, temps passés, affectations, taux. L'écran le dit **avant** la reprise.
- Pas de travail à plusieurs en même temps, pas de compte, pas de serveur.

## Où en est le code au lancement (23/12/2026)

- La clé d'un projet et sa copie sont faites : demandes 197 (D-492) et 204 (D-498). Format : `docs/formats/CLE_ET_COPIE_DU_PROJET.md` ; code : `src/backend/modules/projectcopy/` (`reread.ts` relit et déchiffre, `store.ts` est le seul accès au dossier, `keys.ts` tient les clés, `adopt` reprend une clé plus récente). Ne refais pas ces parties. Le mot de passe d'un projet et le renouvellement de sa clé sont décrits par le format, pas encore construits.
- Une copie n'est relue qu'avec un signataire connu ; ouverte avec la feuille seule, elle demande d'accepter l'empreinte montrée. C'est le cas du PC neuf : le parcours doit le rendre simple sans le cacher.
- Le dossier n'est atteint que par le programme à part (`src/backend/shared`, D-490, D-496). Rien n'y est lu ni écrit directement, et aucune clé ne lui est donnée.
- `partage-coupe` livre bientôt sa deuxième demande (D-499) : carnet des écritures (`pending-writes.ts`), et changements dans `src/backend/modules/projectfile/` (`relay.ts`, `relay-file.ts`, `shared.ts`). Ne modifie pas ces trois fichiers avant qu'elle soit dans `main` ; commence par la lecture du dossier, la preuve et la comparaison.
- Si la demande 205 n'est pas encore dans `main`, pars de la branche `claude/project-thread-tfd6k0`, puis fusionne `main` dès qu'elle y est.

Deux demandes, dans cet ordre.

### Demande A : reprendre un projet

1. **« Ouvrir le projet d'un dossier… »** : l'application lit la fiche, montre le nom du projet et la date de la dernière copie relue, puis demande la preuve : la clé de cet Espace de travail si elle ouvre, sinon le mot de passe du projet, sinon la clé de secours.
2. **Un Espace de travail neuf** (PC perdu) : le parcours part de l'accueil, sans rien d'autre que le dossier et la feuille ou le mot de passe.
3. **Projet inconnu ici** : créé avec son identifiant, sa méthode à sa version, et son dossier rattaché. Aucun fichier n'est copié ni déplacé.
4. **Projet déjà ici** : les règles existantes de `projectfile/update.ts`. Une suite se reprend, une copie plus ancienne est refusée, deux suites différentes sont montrées côte à côte avec leurs dates ; la personne choisit celle qui continue, l'autre est gardée à part et reste lisible.
5. **Qui tient le projet** : la marque nomme le compte et la date. La reprendre demande un motif, écrit au Journal. Le poste d'avant l'apprend à son contrôle suivant : il ne dépose plus, le dit, et ne perd rien de ce qu'il a saisi.
6. **Signature du poste** : tes propres postes sont reconnus ; celui d'un autre demande l'accord déjà prévu pour un fichier reçu.
7. **Mises à niveau différentes** entre les deux postes : message clair, rien n'est commencé.
8. **Ce qui manque ici** : personnes, jours de travail, modèles, connexions, extensions. Reprends les règles du fichier d'échange ; nomme ce qui n'a pas suivi.

### Demande B : le mot de passe d'un projet

1. « Partager ce projet… » dans la carte « Dossier du projet » : poser, changer, retirer le mot de passe. Même règle de force que celui de l'Espace de travail ; jamais gardé, jamais au Journal.
2. L'écran dit la vérité : un mot de passe donné ne se reprend pas. **« Changer la clé du projet »** coupe l'accès aux copies à venir ; ce qui a été lu ou recopié reste lisible. La documentation du dossier, en clair, n'est protégée que par les droits d'accès du dossier.
3. Changer la clé : nouvelle clé, enveloppes refaites, copies suivantes avec elle. Un arrêt au milieu laisse toujours une copie lisible.
4. Accorde l'aide, le guide, la page RGPD et les fiches du service informatique.

## Essais attendus

- PC neuf : du dossier et de la feuille de secours seuls, jusqu'au projet ouvert ; toutes les lignes comparées à l'original, sauf celles qui ne voyagent pas, nommées une à une.
- Deux postes simulés : A dépose, B reprend, A revient ; puis A et B modifient chacun de leur côté. Rien n'est perdu, rien n'est mélangé, l'écran dit lequel continue.
- Mauvais mot de passe, feuille d'un autre Espace de travail, enveloppe venue d'un autre dossier, copie abîmée : refusés, sans trace dans l'Espace de travail.
- Dossier qui disparaît pendant la reprise : rien à moitié.
- Ancien mot de passe après « Changer la clé du projet » : n'ouvre pas les nouvelles copies.
- Un parcours à l'écran dans l'application assemblée, avec deux profils, pour chaque demande.

## Fichiers

Attribués à ce chantier :

- src/backend/modules/projectfile/ (reprise, comparaison), le module de la clé du projet et de la copie déposée pour ce qui ouvre et renouvelle
- src/renderer/features/projectfolder/, l'accueil (src/renderer/shell/) pour « Ouvrir le projet d'un dossier… » seulement
- docs/formats/, docs/exploitation/, docs/guide/, docs/guide/NOUVEAUTES.md

À ne pas modifier (autre chantier ouvert ou à venir) :

- src/backend/modules/documents/, src/backend/content-store/ (`magasin-chiffre`) : signale un croisement au lieu de le régler
- src/backend/modules/backup/ (`sauvegarde-ensemble`), le module des dossiers partagés (`partage-coupe`) : passe par lui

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

