# Stratégie de réalisation — version 0.1

## Définition de « terminé »

Un cas d'usage est terminé seulement si un parcours utilisateur réel fonctionne dans l'application assemblée, persiste ses données, traite les erreurs principales et a été vérifié par un test ou une démonstration reproductible. Un écran, une maquette, une API isolée ou un test simulé ne suffisent pas.

Statuts autorisés dans le suivi : `non commencé`, `en conception`, `en développement`, `intégré`, `vérifié`, `bloqué`. Ne pas confondre `intégré` et `vérifié`.

## Ordre de dépendance proposé

| Vague | Résultat vérifiable | Précondition |
|---|---|---|
| 0 — diagnostic | Stack et architecture justifiées, contrats communs, choix réversibles documentés | Ce référentiel et inventaire du dépôt |
| 1 — socle | Application lançable, espace local, persistance, migrations, historique minimal | Vague 0 |
| 2 — tranche complète | Méthode simple → projet → action → plusieurs vues → réouverture | Vague 1 |
| 3 — Studio et pilotage | Données/configurations, workflow, règles, risques, finances, jalons | Contrats d'objets et de méthodes |
| 4 — documents et réunions | Modèles, versions, réunion manuelle, registres partagés | Identité/provenance des objets |
| 5 — extensions et IA | Contrats stables, fournisseurs, transcription et assistance facultatives | Noyau et consentement/validation |
| 6 — durcissement | Sauvegarde/restauration, packaging, accessibilité, sécurité, tests traversants | Fonctionnalités intégrées |

Ce phasage est une proposition, pas une date ni un engagement de version. Les détails peuvent évoluer après le diagnostic.

## Développement parallèle

- Le coordinateur garde la responsabilité des contrats, de la cohérence produit et de l'intégration finale.
- Commencer avec environ trois chantiers indépendants en parallèle. Un chantier = livrable délimité, pas un agent par UC.
- Chaque chantier reçoit les documents communs, UC concernés, propriétaire de fichiers, contrat d'entrée/sortie et critères de vérification.
- Branches séparées ; pas d'édition simultanée du même fichier ni de fusion automatique sans vérification.
- Faire une revue croisée ciblée des risques : modèle de données, migration, sécurité, accessibilité, licences.
- Intégrer régulièrement les branches et exécuter les tests sur l'ensemble. Une branche verte seule ne prouve pas le fonctionnement du produit.

## Livrables à maintenir

1. Un registre des décisions d'architecture daté.
2. Un tableau UC → tranche → responsable → état → preuve.
3. Une procédure de lancement, test et construction du logiciel.
4. Un inventaire des dépendances, licences et modèles IA éventuels.
5. Un compte rendu de chaque tranche : réalisé, vérifié, incomplet, risques et prochaine tranche.

## Feuille de route révisée (2026-09-27, après les décisions du propriétaire)

Proposition de la coordination, **à valider (R-30)** ; sans date ni engagement de version. Elle distingue le besoin
confirmé (décisions `git show 36ebb85d1:docs/coordination/REGISTRE_DECISIONS.md`) de l'implémentation future. Aucun des lots ci-dessous
n'est commencé au 2026-09-27, sauf mention.

### Jalon de sortie revu (R-01)

- **Version diffusable** (confirmé : application finie avant diffusion, avec droits d'équipe ; le pilote individuel
  n'est pas le périmètre cible) — définition proposée : les cas UC-01 à UC-42 vérifiés dans l'application assemblée
  selon la définition de « terminé » ci-dessus, dont :
  - travail d'équipe sur plusieurs ordinateurs, comptes, rôles, synchronisation, hors ligne, conflits, hébergement au
    choix local ou cloud (R-03) ;
  - formats des suites Microsoft et LibreOffice selon la matrice validée (R-02, R-20) ;
  - audio et transcription (R-04) ; connecteurs vers des outils (R-18) ; assistants facultatifs (R-19) ; extensions
    exécutant du code, isolées (R-17) ;
  - licence propriétaire d'utilisation et son texte juridique validé par un professionnel du droit (R-09, R-25 ; points
    à valider : `juridique/POINTS_A_VALIDER_LICENCE.md`) ; nom définitif et signature de l'installateur choisis par le
    propriétaire avant la diffusion (R-05, R-24 ; aucun achat de certificat engagé) ;
  - recette Windows réussie, y compris l'ouverture réelle dans Word et Excel (R-10) — **non faite à ce jour** (au
    2026-09-30 : option B automatisée exécutée une fois par le propriétaire sur `09cba6d` avec des correctifs locaux,
    intégrés dans `6a5e0db` ; tête courante non relancée sous Windows ; recette humaine non faite ;
    `VERIFICATION_WINDOWS.md`) ;
  - revue de sécurité indépendante (extensions, synchronisation) — extensions : revue indépendante de X4 faite le
    2026-09-30 (`revues/2026-09-30-revue-independante-X4.md` : satisfait sous réserves sous Linux) ; X4 non fait tant que
    l'essai d'évasion par code natif (X4-1) manque.
- **Versions de travail** (0.7.0 aujourd'hui, `package.json`) : versions de recette, non diffusées.

### Lots proposés

| Lot | Besoin confirmé | Implémentation future (conception) | Précondition | Relance |
|---|---|---|---|---|
| Écarts de décisions, indépendants | R-06, R-11, R-12, R-14, R-15 | EC-35 restaurer comme copie ; EC-36 capacité appliquée indiquée ; EC-37 modèles de workflow ; EC-38 date suggérée ; EC-39 packs à grain fin | aucune | coordination |
| Collaboration | R-01, R-03 | `git show 36ebb85d1:docs/conception/COLLABORATION.md`, lots C1 à C5 | C1 sans attendre R-21 | chantier à lancer |
| Hébergements | R-03, R-22 | lots C6, C7 (hébergement local ou cloud et exploitant au choix de l'équipe ; aucun fournisseur imposé) | C3 | chantier à lancer |
| Formats | R-02 | `docs/conception/FORMATS.md`, lots FMT-0 à FMT-6 | FMT-0 ; R-20 pour l'ordre | chantier à lancer |
| Fournisseurs | R-04, R-18, R-19 | `git show 36ebb85d1:docs/conception/FOURNISSEURS.md`, lots P1 à P5 | P1 ; R-23, R-26, R-27 | chantier à lancer |
| Extensions exécutables | R-17 | `git show 36ebb85d1:docs/conception/EXTENSIONS_CODE.md`, lots X1 à X4 | X1 ; R-29 pour X3 | chantier à lancer |
| Droits dans les modules existants | R-03 | contrôle des droits dans chaque module (documents, réunions, risques, budget, portefeuille, connecteurs, extensions) | Collaboration C2 | chantiers par module |
| Diffusion | R-05, R-09, R-24, R-25 | texte juridique validé, nom définitif, signature, recette finale | choix du propriétaire (nom, signature) ; validation juridique | propriétaire, coordination |

### Ordre proposé

1. Écarts de décisions indépendants et contrats C1, FMT-0, P1, X1 (en parallèle, fichiers attribués distincts).
2. Collaboration C2 à C5, Formats FMT-1 à FMT-3, Extensions X2.
3. Hébergements C6, C7 ; Fournisseurs P2 à P5 selon les précisions reçues ; Formats FMT-4 à FMT-6 ; Extensions X3, X4.
4. Droits dans tous les modules, durcissement, revues de sécurité, recette Windows finale, diffusion.

## Feuille de route validée (2026-09-28, R-30) et chantiers autorisés

**Confirmé par le propriétaire (R-30, `coordination/reponses/REP-20260928-0615-R-30.md`)** : la définition de la
version diffusable ci-dessus est validée — **les 42 cas d'usage vérifiés avant diffusion** ; les versions de travail
pour recette sont permises. Pour les connecteurs (R-26) : **plateforme extensible et catalogue initial concret
vérifié** (`conception/FOURNISSEURS.md` §4.1), pas l'ensemble des outils existants. « Vérifié » garde le sens de la
définition de « terminé » en tête de ce document (application assemblée, tests exécutés, recette Windows réussie).
Les réponses du 2026-09-28 autorisent la poursuite du développement correspondant.

### Préconditions levées et restantes

| Lot | Précondition du 2026-09-27 | État au 2026-09-28 |
|---|---|---|
| Formats FMT-0 à FMT-6 | R-20 (ordre) | **levée** : inventaire confirmé, produits hors suites inclus (FMT-6) |
| Collaboration C2 | R-21 | **levée** : rôles et permissions personnalisables, catalogue de capacités, refus par défaut |
| Hébergements C6 (cloud) | R-22 | **levée** (vers 09:34Z) : hébergement local ou cloud et exploitant au choix de l'équipe ; aucun fournisseur, infrastructure payante ni abonnement imposés ; conséquences expliquées ; aucune compatibilité promise sans test |
| Fournisseurs P2 | R-26 | **levée** : plateforme et catalogue initial |
| Fournisseurs P3, P4 | R-23, R-31 | **levée** : moteurs local et externe au choix (R-23) ; accords distincts avant l'enregistrement et avant tout envoi externe ; conservation de l'audio et de la transcription réglée séparément par le responsable de l'espace ; rien par défaut ; aucun minimum légal codé (R-31, vers 09:34Z) |
| Fournisseurs P5 | R-27 | **levée** : liste d'intégration révisable |
| Extensions X3 | R-29 | **levée** : décision déléguée, choix en vigueur |
| Diffusion | R-24, R-25 | **répondues** (vers 09:34Z) : nom définitif et signature choisis par le propriétaire avant la diffusion, aucun achat de certificat (R-24) ; licence propriétaire d'utilisation, texte à faire valider par un professionnel du droit (R-25). Restent des **préalables de la diffusion**, avec les comptes externes, les déploiements payants et les données réelles à traiter avec le propriétaire |

### Organisation des chantiers (moment A de `chantiers/controle/PROCEDURE.md`)

| Chantier | Lots de la première mission | Contrats et fichiers | Dépendances |
|---|---|---|---|
| K — Collaboration | C1 (comptes, catalogue des capacités, rôles, préréglages, contrats ; ADR de synchronisation), puis C2 (contrôle effectif, écrans, audit) | contrat `access.*` et précisions des capacités `src/core/access/**` (responsable : K) ; module `access` | aucune pour C1 ; le catalogue des capacités se déduit des méthodes de tous les modules, sans déclaration par les autres chantiers (RC-03) |
| L — Formats | FMT-0 (corpus, banc de la matrice, adaptateurs déclarant opérations et fidélité), puis FMT-1 | noyau des formats (`src/core/formats/**`), adaptateurs ; module Documents repris (dont `DocumentFormatAdapter`) | aucune |
| M — Fournisseurs | P1 (contrats de capacités, registre, usage du coffre des secrets de la coordination, politique des écritures), puis P2 (serveurs simulés, premiers connecteurs standards) et P5 (assistants) | module `providers` et module Connecteurs (repris du chantier J, clos) ; vue du coffre des secrets reçue par chaque module (`ctx.secrets`, coffre tenu par la coordination) | écritures par permission : contrôle de K quand il est intégré ; application par politique selon la règle 5 alignée (RC-04) |
| N — Extensions exécutables | X1 (ADR du bac à sable et du courtier, permissions, manifeste étendu, signature), puis X2 (interpréteur isolé, courtier en lecture, journal) | module `extensions` (reprise du périmètre de I, clos) | X3 : contrat de K |

Revue indépendante du moment A (2026-09-28) : verdict « chevauchement à résoudre », constats NOUVEAU-KLMN-1 à 14
traités avant le lancement (`chantiers/controle/revue-2026-09-28-moment-A-KLMN.md`, RC-03, RC-04).

Ces lignes sont une **organisation proposée par la coordination** (choix techniques réversibles, sans validation
supplémentaire du propriétaire). Elles deviennent effectives après le contrôle des chevauchements et la revue
indépendante du moment A ; le registre des responsabilités et `git show 36ebb85d1:docs/chantiers/README.md` en font foi. Les lots
Hébergements (C6, C7), audio et transcription (P3, P4) et packs à grain fin (EC-39) suivent.

## État des lots au 2026-09-30 (soir, assemblage `c893e7b`)

Constat de la coordination, pas une décision ; « intégré » n'est pas « vérifié » (définition de « terminé » en tête de
ce document). Détail par cas d'usage : `STATUS.md` ; revues : `chantiers/controle/revues/2026-09-30-moment-C-MC11-*.md`.
Dernière vérification de l'assemblage : `npm run verify` sur `c893e7b` (dix chantiers), sortie 0 : 2 120 tests réussis
(29 ignorés), 89 parcours e2e réussis (1 ignoré), sous Linux.

| Lot | État | Preuve | Reste ouvert |
|---|---|---|---|
| Collaboration C1 à C5 (K) | C1, C2, C3, C4 intégrés ; C5 : protocole seul, sans écran (en développement) | revue MC11-K (levée sous réserves) ; e2e `sync-conflicts.spec.ts` ; registre `UC42.conflits-c4`, `UC42.fichiers-c5` | réserves MC11-K-1, MC11-K-2 ; C5 : fichiers des modules et écrans ; partage des enregistrements entre postes (R-35, ADR-K8) non codé ; deux PC réels et Windows non vérifiés |
| Hébergements C6, C7 (O, P, K) | C6 (point hébergé sur ce poste) intégré ; C7 (a) à (c) (passer en équipe, rejoindre) intégrés ; C7 (d)(e) (changement de point, sortie d'équipe) : protocole seul (en développement) | revues MC11-O, MC11-P (levées sous réserves), MC11-K ; e2e `hosting.spec.ts`, `team-setup.spec.ts` ; registre `UC42.hebergements-c6`, `UC42.promotion-c7`, `UC42.changement-point-c7` | MC11-O-1 (données propres au poste dans l'état initial du point, en priorité) ; « Rejoindre une équipe » sur l'accueil (MC11-P-2) ; exploitant cloud, conteneur, systemd réel et Windows non vérifiés ; écrans de C7 (d)(e) |
| Formats FMT-0 à FMT-6 (L ; import : R) | intégrés en partie, format par format : le 2026-09-30, FMT-4 (PDF, convertisseur facultatif), FMT-5 (`.rtf`, binaires anciens par conversion), part de FMT-6 (dessins, diagrammes, publications par Draw ; messages ; formule ODF ; XML Word 2003 ; import `.vcf`, `.mpx`, XML de projet par R) | `formats/MATRICE.md` (fait foi) ; revues `2026-09-30-moment-C-L.md`, MC11-L (levée), MC11-R | export des binaires anciens ; `.mpp` binaire, `.odb`, `.accdb`, `.one` ; déclarations de R6 à brancher (la matrice affiche encore « à faire » pour `.vcf` et `.mpx`) ; conversion sous Windows ; ouverture réelle dans Word, Excel, PowerPoint : recette |
| Fournisseurs P1 à P5 (M) | P1, P2, P3, P5 intégrés ; P4 : moteur externe intégré, moteur local non intégré | revue MC11-M (levée sous réserves) ; e2e `recordings-micro.spec.ts`, `connectors-mail.spec.ts`, `providers-meeting-source.spec.ts` | WebDAV, CalDAV et messagerie testés sur serveurs simulés seulement, aucun serveur réel ; réserve MC11-M-3 ; moteur livré : choix du propriétaire après la mesure (R-34, M-8) ; Ollama non vérifié ici (limite écrite) ; micro réel et Windows |
| Extensions exécutables X1 à X4 (N) | X1, X2, X3 intégrés (Linux) ; **X4 non fait** | `conception/EXTENSIONS_CODE.md` §4 ; revue MC11-N (levée sous réserves) ; `REP-20260930-2130-MC11` (MC11-N-1) | revue indépendante de X4 faite (satisfait sous réserves sous Linux ; X4-1 à faire par N) ; code d'extension inactivé sous Windows et macOS ; MC11-N-3, MC11-N-4 |
| Diffusion (propriétaire, coordination) | non commencée : aucune signature, aucun achat, aucune diffusion | R-24, R-25, R-33, R-39 | option B à relancer sur la tête courante, recette humaine (option A) ; installateur final après la recette Windows ; nom, signature, texte de licence validé : propriétaire |

## État au 2026-10-15 (décisions du propriétaire R-53)

Constat de la coordination, pas une décision. Le propriétaire a tranché les douze sujets ouverts de la reprise
(`coordination/REGISTRE_DECISIONS.md`, R-53) ; les huit sujets techniques sont construits et vérifiés sous Linux
(Vitest sur `8914e8cf` : 4 357 réussis, 89 ignorés, 1 échec environnemental connu ; e2e sur le même arbre : 137 réussis,
4 ignorés, 0 échec ; deux revues indépendantes en lecture seule, chacune suivie de ses corrections).

- Restent ouverts : qualification Windows (issues #4 à #8) — GitHub Actions Windows pour les essais automatiques et
  machine virtuelle Windows 11 locale pour l'installateur, l'audio et la recette (6A+B) ; chaque exécution facturable
  attend l'accord du propriétaire ; les dix essais natifs X4 restent à instrumenter avant qu'une exécution puisse être
  verte. Recette humaine sous Windows 11 après l'installateur (12B).
- Inchangé : pas de signature, diffusion de test restreinte jusqu'à la qualification Windows (7A) ; licence, données
  réelles et validation finale réservées au propriétaire.

## État au 2026-10-14 (reprise par la coordination seule)

Constat de la coordination, pas une décision. Le propriétaire a arrêté Codex et Devin et confié toute la reprise à la
coordination ; la branche `claude/cool-curie-c6snmd` porte désormais l'assemblage (base `132e18f3` de la ligne Codex,
plus les correctifs de la reprise). Version 0.9.0 ; aucun installateur construit depuis.

- Vérification sous Linux de la tête de la reprise : Vitest sur `4e428615` : 4 318 essais réussis, 89 ignorés, 1 échec environnemental connu (matrice des formats : `imports-odb` exige un ODB réel absent ici) ; e2e Electron sous Xvfb : 137 parcours réussis, 4 ignorés, 0 échec ; typecheck, frontières et chevauchements conformes.
- Revues du jour et suites : `chantiers/controle/revues/2026-10-14-reprise-*.md` ; chaque constat y a un statut, un
  commit et un essai.
- Restent ouverts : qualification Windows (issues #4 à #8 : ONE, isolation X4, formats, ODB, installateur et audio),
  MC88-U-9 (opération mixte), portée des objets non retrouvés (zone 2 m8), ONE sans bac à sable OS, recette humaine.
- Décisions du propriétaire avant toute diffusion : `OPEN_QUESTIONS.md` (suivi au 2026-10-14).

