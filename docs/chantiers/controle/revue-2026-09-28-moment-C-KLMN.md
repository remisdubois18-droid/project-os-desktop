# Moment C des chantiers K, L, M, N — 2026-09-28

Intégration de la mission 1 des quatre chantiers lancés le matin (LIV-20260928-0746). Têtes examinées : K `4e35678`,
L `3ca3011`, M `3417022`, N `95aa15f` ; base de coordination `e6e3490`.

## Contrôles et fusion à blanc (coordination)

- `node scripts/controle/check-overlaps.mjs --chantier K|L|M|N` : aucun bloquant ; un point « à examiner » commun à K
  et N (`SYMBOLE_DOUBLE scopeText`).
- Fusion à blanc K+L+M+N (arbre temporaire, `13a0355`) : **sans conflit** ; `npm run verify` : 912 tests (4 ignorés),
  56 e2e réussis, 1 ignoré (parcours avec un utilisateur non root, variable de N-3).
- Parcours positif de l'hôte isolé de N rejoué avec l'utilisateur non root `ubuntu` du conteneur (demande N-3) :
  `tests/e2e/extensions-host.spec.ts` 2 réussis (bac à sable Chromium réellement actif : lecture accordée ; fichiers,
  réseau, sous-processus, secrets, portées voisines, boucle, mémoire, rafale et retrait en cours d'exécution refusés ;
  aucun témoin sorti). Premier essai en échec (statut 126) : arbre placé dans un dossier privé non lisible par cet
  utilisateur ; sans lien avec le code.

## Revues indépendantes (quatre agents distincts, lecture seule)

| Chantier | Verdict | Bloquant | À corriger | Décision de la coordination |
|---|---|---|---|---|
| K | chevauchement à résoudre (chez N, rien à changer chez K) | aucun chez K | **élévation de privilèges** : la seule capacité « Modifier un rôle » ou « Attribuer un rôle » permet d'obtenir toute l'administration (essais E1, E2 sur la fusion) ; `shell.openPath` accordée par une lecture sur n'importe quelle portée (mineur) ; comptes de la fiche | **Intégré** (`3af58a1`) ; élévation de privilèges écrite comme limite (ADR-0011, STATUS) et corrigée en relance 1 ; M-2 et précisions des méthodes de N transmises après leur intégration |
| L | chevauchement à résoudre (interfaces L-1, attribution de futures lignes) | aucun | **détection du contenu actif ODF incomplète** (cadre flottant, images de fond ou de remplissage liées, bouton de formulaire externe, script en ligne, adresse écrite en entité, préfixe d'espace de noms différent, modèle attaché) ; contrôle des preuves trop permissif (une marque dans un test désactivé suffirait) ; messages recopiés du DOCX (CH-37) ; métadonnées non retirées si `meta.xml` contient une déclaration refusée | **Intégré** (`20772a3`) ; limite écrite (STATUS, FORMATS.md) ; relance 1 |
| M | chevauchement à résoudre | **B1** : classeur XLSX sur WebDAV affiché « testé sur serveur simulé » sans test, et défaillant (entrées ZIP datées à l'heure courante : le passage à blanc et l'application diffèrent dès 2 s ; refus « le projet a changé ») — contraire à R-26 | délai non appliqué au corps d'une réponse WebDAV (C1) et second transport HTTP (CH-36) ; échec d'une application par politique tracé « confirmé » (C2) ; fragment de clé possible dans un message d'erreur conservé (C3) ; mineurs m1 à m7 | **Non intégré** ; relance 1 (B1, C1 à C3, m2 à m4, m7, déclarations des formats), puis nouveau moment C |
| N | chevauchement à résoudre | **second modèle de portée** des accords (NOUVEAU-C-K-1, NOUVEAU-C-N-1 ; CH-35), contraire à NOUVEAU-KLMN-5, et figé par la migration `extensions.0002_code` | sonde Linux trop permissive (valeurs absolues ; options qui affaiblissent le bac à sable non refusées) ; politique de signature non réappliquée à l'exécution ; mineurs (jeton lisible par le code isolé, changement de compte pendant une exécution, appels refusés non comptés, existence d'un objet révélée, portée par défaut la plus large, aucun plafond global, copie `fingerprintText`) | **Non intégré** ; K-7 (a) : adopter le modèle de K avant de figer la migration ; relance 1 puis nouveau moment C ; branchement N-1 et rejeu N-3 à l'intégration |

Aucun contournement de l'isolation de N n'a été trouvé (lecture du code, tests unitaires, parcours rejoué par la
coordination). Aucune seconde implémentation entre chantiers autre que CH-35 ; réutilisations vérifiées : ZIP et XML
communs (L), fonctions pures de l'import et moteur des connecteurs (M, CH-26 et CH-31), dispatcher et contrôle de K
(courtier de N).

## Intégration de K et L (coordination)

- Fusions `3af58a1` (K) et `20772a3` (L), sans conflit.
- Ajouts de la coordination dans le même lot :
  - K-1, M-1 : libellés du journal et de l'historique ; sujet = résumé du module pour les comptes, droits et
    fournisseurs ;
  - K-2 : compte courant affiché dans le cadre ;
  - K-3, K-4 : crochets `resolveAccessTarget` et `filterApiResult` ;
  - K-6 : migration `access.0001_initial` figée ;
  - L-2 : `ZipWriter.add(…, { store: true })` ;
  - L-3 : `npm run formats:matrice`, matrice reportée dans `FORMATS.md` et `STATUS.md`, lignes au registre ;
  - origine d'une proposition commune (`PROPOSAL_SOURCE_LABELS`).
- Assertions de l'e2e de K adaptées aux libellés demandés par K-1 (CH-38) : la première vérification de l'assemblage
  avait échoué sur ces assertions, et sur l'e2e des extensions tant que le sujet par résumé s'appliquait à tous les
  modules. Règle restreinte aux comptes, droits et fournisseurs.
- Vérification de l'assemblage : voir le message du commit qui publie ce compte rendu.

## Réponses

K-1 à K-7, L-1 à L-3, M-1 à M-4, N-1 à N-4 : rapports `docs/coordination/reponses/REP-20260928-0900-*.md` ; relances
LIV-20260928-0915-K, -L, -M, -N (`docs/coordination/LIVRAISONS.md`).

## Non vérifié

Windows et macOS ; `safeStorage` réel ; serveurs WebDAV et API de fournisseurs réels ; ouverture réelle des formats
dans Word et LibreOffice ; évasion par code natif du bac à sable (lot X4) ; deux postes sur un même espace.
