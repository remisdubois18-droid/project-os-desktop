# REP-20261024-INTEGRATION-STU-SAV-PIL — Intégration de stu-T1, SAV-1, pil-PIL-P ; réponses aux demandes de SEC, SAV, PIL, SD

- **Auteur** : coordination (`session_01DicSTsgHcvBZyier39WbgU`, branche `claude/cool-curie-c6snmd`)
- **Date** : 2026-10-24
- **Nature** : intégration de tranches livrées (moment C) ; réponses aux demandes des fiches ; choix techniques réversibles de la
  coordination. Aucune décision du propriétaire n'est prise ici.
- **Remplace** : aucune
- **Registre** : lignes de fonctions des trois tranches (« intégré » + empreinte, O-20) ; entrées **CH-111** et **CH-112**.

Repères : **[V]** vérifié par commande ; **[C]** choix de la coordination (réversible) ; **[O]** point ouvert.

## 1. Tranches intégrées [V]

| Tranche | Branche, commit livré | Commit d'intégration | Exclu |
|---|---|---|---|
| `stu-T1` (jalons au Studio : éléments attendus, prérequis, dérogation, clôture) | `claude/chantier-stu-studio-methodes`, `aeecbac7` | `2cb7f0d5` | `30d4a690` (`stu-C1`, « en cours, non livré ») |
| `SAV-1` (export chiffré par défaut ou en clair après avertissement, REV-DE-2) | `claude/chantier-sav-sauvegarde-export`, `746f42ea` | `f36593d4` | rien |
| `pil-PIL-P` (champ personne : comptes de l'équipe et saisie libre, REV-PI-3) | `claude/chantier-pil-pilotage-cr`, `467bcd21` | `b9912490` | rien (les commits après `b05fdc09` ne touchent que la fiche) |

Fusions `--no-ff` sans conflit sur `70102898`. Vérifications sur l'arbre assemblé : voir § 4.

## 2. SEC (D-SEC-8 à D-SEC-11) et SAV (D-11 à D-14)

- **D-SEC-10 / SAV D-11 (ordre sur `backup/index.ts`)** [C] : **SAV-1 d'abord**, c'est fait (intégrée ci-dessus). SAV-1 ne touche
  ni la l. 32 ni les gestionnaires `backup.audit*`. SEC fusionne l'assemblage dans sa branche, résout s'il y a lieu et signale
  `SEC-2c` livrée ; aucune reprise de SEC-2c n'est attendue au-delà de cette fusion.
- **SAV D-12 (`backup/reads.ts`)** : **sans objet**, SEC a retiré le fichier (`3dabf50f`, décideur recopié dans `audit.ts`).
- **SAV D-13 (état de DATA)** [V] : `codex/corrections-access` n'existe pas sur le dépôt distant (`git ls-remote`) ; rien n'est
  attendu de DATA sur `backup/index.ts` ni `archive.ts` (CH-110). La ligne DATA du tableau des chantiers garde son statut ; la
  note est inscrite en CH-111. La « vérification incomplète » de SAV due à cette branche absente est levée pour ces fichiers.
- **SAV D-14 (`STATUS.md` UC-03)** : ligne alignée (chantier A intégré, suite SAV en cours : SAV-1 intégrée).
- **D-SEC-8 (écrans et fixture de N)** [C] : **passage C-3 accordé** à SEC pour `src/renderer/features/extensions/{CodePanel.tsx,
  ExtensionPanels.tsx,ExtensionsPage.tsx,code-platform.ts}` et `tests/fixtures/extensions/fake-host.ts`, N n'étant pas relancé.
  `AppliedWrites.tsx` (SEC-1) régularisé au même titre. Inscrit en CH-112.
- **D-SEC-9 (`codex/resolution-windows-x4`)** [V][C] : branche distante présente, 13 commits, dernier le 2026-10-13, non intégrée.
  **SEC-2d passe d'abord** (refus du code sous Windows et macOS, REV-IA-5 a, décidé par le propriétaire). Si WIN-X4 reprend, il
  repart de l'assemblage qui contiendra SEC-2d. La dérogation `declareQualificationHost` sera relue par la coordination au moment C
  de SEC-2d (aucun responsable de la recette X4 actif). CORR-WIN-X4 (parcours `product_closed`) : [O], à la reprise de WIN-X4.
- **D-SEC-11 (coût des refus à blanc, `access/service.ts`)** [C] : transmis à **UC08**, propriétaire du fichier : « refus à blanc
  sans message », petite tranche à placer **avant** l'intégration de `SEC-2a`. SEC n'intègre pas SEC-2a sans elle.
- **D-SEC-6** reste accepté ; **D-SEC-5** reste à UC08.

## 3. PIL (D-PIL-17) et SD

- **D-PIL-17** : **sans objet**, PIL-P est intégrée ; **PIL-M peut commencer** (`my-work/**`).
- **SD — Q-SD-24** : décision lue, rien à ajouter par la coordination.
- **SD — chiffrage du 2026-10-23** (48 à 79 cycles, « proposition, non relue ») : la coordination demande d'abord **une relecture
  hostile** par la session SD ; il sera présenté au propriétaire ensuite, avec celui de SAV (SAV-2 à SAV-5).

## 4. Vérifications sur l'assemblage [V]

Exécutées le 2026-10-24 sur `8d1cdd3a` (arbre des trois fusions) :

- `npm run -s typecheck` : code 0 ; `npm run -s lint:boundaries` : conformes ; `npm run -s lint:overlaps` : « aucun chevauchement trouvé ».
- Suite complète `TMPDIR=/dev/shm/x npx vitest run --maxWorkers=3` : **5 591 passés**, 4 échecs dans 3 fichiers, tous
  d'environnement connus : `extensions-x3`, `extensions-x3-securite` (relancés avec le TMPDIR par défaut : 30/30 passés) et
  `formats-matrix` (preuve ODB absente du conteneur).
- e2e `stu-jalons`, `export-au-choix`, `pil-champ-personne` : **3/3 passés**.
