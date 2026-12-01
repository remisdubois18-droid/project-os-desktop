# E2E-INSTABLES — Essais e2e instables sous charge rendus robustes (cause réelle, aucun délai fixe ; produit inchangé)

- Chantier inscrit le 2026-12-01 par la coordination (D-274, demande du propriétaire « lance tout ceux qui peut l'être ») ; consigne ci-dessous, relue au moment A ; passage CH-284 au registre. *(Orchestrateur, moment A, D-274.)*

## Essais e2e instables sous charge : les rendre robustes (cause réelle, aucun délai fixe), lancement (moment A, ORCH)

- Relecture indépendante du moment A (niveau 1, Opus 5.5) : « à corriger » ; corrections reprises ci-dessous. *(Orchestrateur, moment A, D-274.)*

- Niveau 2 : Sonnet 5.5, effort moyen. Raison : six essais à lire et à corriger un par un, produit inchangé, aucune règle métier ; le modèle de correction existe déjà (`w4-2-equipe-coffre`). Branche `claude/e2e-instables`, partie de `0f935acbb` ou plus récente (branche `claude/orch-sauvegarde`). UC : aucun comportement changé (essais seulement ; UC touchés par lecture : UC-09, UC-10, UC-16, UC-18, UC-42). *(Orchestrateur, moment A, D-274.)*

**Constat vérifié par ORCH** (journaux `g79`, `g80`, `g81`, tête `0f935acbb`) : un seul des six essais est rouge dans ces journaux : `w3-4-a2-restauration-refus.spec.ts:21` (`g79/e2e-12.log`, l. 85-110) : `locator.click` expire à 30 s sur « Vérifier la sauvegarde » (`restore.getByRole('button', …)`, l. 74 de l'essai), le bouton reste `disabled`. Les cinq autres ne sont pas rouges dans ces trois jeux : leur cause est à établir par le rejeu sous charge, pas à deviner. Rien n'est déjà fait : aucune branche `claude/e2e-instables` n'existe ; `origin/claude/instab-team-setup` traite `team-setup.spec`, pas ces six essais. *(Orchestrateur, moment A, D-274.)*

**Attendu** (pour chaque essai : cause lue, puis correction de l'essai seul) :

1. `w3-4-a2-restauration-refus.spec.ts` (l. 21-92). Cause d'origine (corrigée par la relecture, voir la cause lue ci-dessous) : `Parcourir…` (l. 72) lance un choix de fichier asynchrone ; le bouton `Vérifier la sauvegarde` reste désactivé tant que `path` est vide, qu'un mot de passe manque ou que `busy` est vrai (`src/renderer/features/backup/RestoreBackupDialog.tsx` l. 266-271, lu sur la tête). Cause lue : `chooseFile` (l. 161-170) vide le mot de passe (l. 167) après la réponse asynchrone ; au second fichier, le champ déjà visible reçoit `fill` (l. 73) avant ce vidage, et le bouton reste désactivé (l. 269). Correction : après chaque `Parcourir…` (l. 60 et 72), attendre que le champ « Fichier de sauvegarde » porte le nouveau chemin (`toHaveValue`), avant de remplir le mot de passe. Jamais un délai. Les deux clics « Vérifier la sauvegarde » sont l. 62 et l. 74. Avant `fill` du dossier (l. 79), attendre la fin de la vérification (champ « Dossier du nouvel espace » non vide), puis remplir et vérifier `toHaveValue(occupe)`. Même motif à vérifier pour `Restaurer` (bouton aussi désactivé selon `directory`, `busy`).
2. `fin-b1-objets-lies.spec.ts` : l'aide `tests/e2e/helpers/onglets-projet.ts` a déjà `CLIC_MS` (l. 56-140, D-267, chantier ONGLETS-PLUS). Rejouer d'abord ; si l'essai reste instable, lire la trace (`--trace on`) et trouver l'attente en cause dans l'essai lui-même. Si la cause est dans l'aide, **ne pas la toucher** : demande à la coordination.
3. `t6-inserer-colonne.spec.ts` (3 essais, `Escape` l. 54, 72, 75 ; instable connu « focus » : AUD-4, AUD-7, W4-2) : lire la trace ; viser l'attente de l'état (menu fermé, fenêtre `toBeHidden`, focus rendu), pas de délai.
4. `bao4-fusion.spec.ts`, 5. `bao13-modeles-livrables.spec.ts`, 6. `connectors-lignes-signalees.spec.ts` : même méthode : rejeu, trace, cause, correction de l'essai.
7. Modèle à imiter : `tests/e2e/w4-2-equipe-coffre.spec.ts` l. 24 (`fermerLaFenetreDuMotDePasse`) et la note de fin de `docs/chantiers/W4-2-EQUIPE.md` : attente bornée sur l'état attendu de la page, produit inchangé. Si une aide commune existe déjà dans `tests/e2e/helpers/`, l'utiliser (CH-12 : jamais une seconde implémentation) ; sinon, une aide par essai, dans l'essai.
8. Si la cause est un défaut du produit (la page ne rend jamais l'état attendu, même sans charge) : **ne pas corriger le produit** ; l'écrire en « Demandes à la coordination » avec la trace.
9. Interdits : `waitForTimeout`, `setTimeout`, `retries`, `test.slow`, allonger un délai, `test.fixme` ou `skip` pour cacher l'instabilité, toucher `.github/`, `playwright.config.ts`. Aucune règle métier ni de droits nouvelle. *(Orchestrateur, moment A, D-274.)*

**Fichiers** (titulaires) : `tests/e2e/w3-4-a2-restauration-refus.spec.ts` (W3-4-RESILIENCE, clos), `tests/e2e/fin-b1-objets-lies.spec.ts` (FIN-B1-VERIF-PROJET, clos), `tests/e2e/t6-inserer-colonne.spec.ts` (T6-COLONNES, clos), `tests/e2e/bao4-fusion.spec.ts` (BAO-4, actif), `tests/e2e/bao13-modeles-livrables.spec.ts` (BAO-13, actif), `tests/e2e/connectors-lignes-signalees.spec.ts` (connecteurs, ligne `cf-E0` du registre l. 1091), cette fiche (`docs/chantiers/E2E-INSTABLES.md`, neuve). Les trois chantiers clos : passage « CH-284 (à numéroter) » ; BAO-4 et BAO-13 : passage aussi (chantiers actifs, titulaires d'autres sessions) ; voir « Passages à inscrire ». Ne rien modifier en dehors. Ne pas toucher les fichiers de la session EQUIPE-DROITS 1b relance 1 (CH-277, CH-283). *(Orchestrateur, moment A, D-274.)*

**Essais, rouges d'abord** (prénoms) : Anna : avant toute correction, rejouer chaque essai **6 fois sous charge simulée** (deux cœurs occupés par des boucles `while :; do :; done &`, tuées à la fin ; `--repeat-each=6 --workers=1`) avec `--trace on`, et noter par essai : passages / échecs, message, appel qui attendait. Un essai qui passe 6 sur 6 avant correction : le dire, ne rien y changer à l'aveugle. Source qui désigne les cinq autres comme instables : non trouvée dans g79 à g81 ; à défaut, un essai qui passe 6 sur 6 avant correction n'est pas modifié (« non reproduit » au journal) et sa ligne du passage reste sans emploi. Bruno : après correction, le même rejeu 6 fois par essai, tout vert. Chloé : lecture : aucun délai fixe ajouté (`grep waitForTimeout|setTimeout` sur les fichiers modifiés vide). *(Orchestrateur, moment A, D-274.)*

**Mutations** : pour `w3-4-a2`, retirer l'attente `toHaveValue` ; l'essai redevient rouge au moins une fois sur 6. Pour chaque correction, retirer l'attente ajoutée (remettre le clic nu) et montrer l'essai de nouveau rouge sous charge au moins une fois sur 6 ; si la mutation reste verte, dire que la preuve est faible. *(Orchestrateur, moment A, D-274.)*

**Rejeu** : `npm run typecheck` ; `npm run lint:boundaries` ; `node scripts/build.mjs` puis, charge lancée, `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/w3-4-a2-restauration-refus.spec.ts tests/e2e/fin-b1-objets-lies.spec.ts tests/e2e/t6-inserer-colonne.spec.ts tests/e2e/bao4-fusion.spec.ts tests/e2e/bao13-modeles-livrables.spec.ts tests/e2e/connectors-lignes-signalees.spec.ts --repeat-each=6 --workers=1` (le script relaie les options à Playwright). Écrire dans la fiche : par essai, cause, correction, passages avant et après. Restitution : UC, fichiers modifiés, commandes, résultats, limites (une machine, Linux, charge simulée), demandes. *(Orchestrateur, moment A, D-274.)*

E2E-INSTABLES, lancement (moment A, ORCH) *(Orchestrateur, moment A, D-274.)*

### Passages à inscrire (inscrits au registre par la coordination)

Numéro attribué : CH-284, passage unique regroupé (CH-277 et CH-283 pris par EQUIPE-DROITS).

| Passage | Fichier | Lignes | Titulaire (chantier) | État |
|---|---|---|---|---|
| CH-284 (à numéroter) | `tests/e2e/w3-4-a2-restauration-refus.spec.ts` | l. 59-62 et 71-74 (attentes après « Parcourir… »), l. 79 si M1 se confirme, attentes de l'état seulement | W3-4-RESILIENCE | clos |
| CH-284 (à numéroter) | `tests/e2e/fin-b1-objets-lies.spec.ts` | à fixer après la trace (attente en cause) | FIN-B1-VERIF-PROJET | clos |
| CH-284 (à numéroter) | `tests/e2e/t6-inserer-colonne.spec.ts` | `Escape` l. 54, 72, 75 et attentes voisines | T6-COLONNES | clos |
| CH-284 (à numéroter) | `tests/e2e/bao4-fusion.spec.ts` | à fixer après la trace | BAO-4 | actif |
| CH-284 (à numéroter) | `tests/e2e/bao13-modeles-livrables.spec.ts` | à fixer après la trace | BAO-13 | actif |
| CH-284 (à numéroter) | `tests/e2e/connectors-lignes-signalees.spec.ts` | à fixer après la trace | connecteurs (`cf-E0`, registre l. 1091) | confirmé (D-274) |

Les lignes « à fixer » seront précisées par la session avant la modification, puis rendues à ORCH. Un seul passage regroupé : CH-284 (décision D-274), attentes des essais seulement.

### Décisions de la coordination (D-274, au plus prudent, signalées au propriétaire)

- Passage : un seul passage regroupé, **CH-284**, sur les six essais, attentes des essais seulement.
1. BAO-4 et BAO-13 : passage accepté sur leurs essais e2e (aucune session en cours sur eux) ; annonce P-6 faite par la coordination.
2. Titulaire de `connectors-lignes-signalees.spec.ts` : `cf-E0` (COORD), confirmé.
3. Garder les six essais ; un essai qui passe 6 fois sur 6 sous charge avant toute correction n'est pas modifié (« non reproduit » au journal).
4. Aide `helpers/onglets-projet.ts` (ONGLETS-PLUS) : seulement si la trace le montre ; alors demande à la coordination.
5. Sans objet : `scripts/run-e2e.mjs` relaie déjà les options.
- Cause de `w3-4-a2` : celle de la relecture (B1) : attendre que le champ « Fichier de sauvegarde » porte le nouveau chemin, puis remplir le mot de passe.

## Demandes au coordinateur

## Journal

### Rejeu avant correction, 2026-12-01 (session E2E-INSTABLES, tête `f378273`, Linux, 4 cœurs, une machine)

Méthode : `node scripts/build.mjs`, puis charge de 2 boucles `while :; do :; done &` (tuées à la fin), `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs <essai> --repeat-each=6 --workers=1 --trace on`. Un essai à la fois.

| Essai | Passages / 6 (charge prescrite) | Passages (charge forte : 6 boucles sur 4 cœurs, 12 répétitions) | Décision |
|---|---|---|---|
| `w3-4-a2-restauration-refus.spec.ts` | 6 / 6 | 12 / 12 | non reproduit, non modifié |
| `fin-b1-objets-lies.spec.ts` | 6 / 6 | 12 / 12 | non reproduit, non modifié |
| `t6-inserer-colonne.spec.ts` (3 essais) | 18 / 18 | 36 / 36 | non reproduit, non modifié |
| `bao4-fusion.spec.ts` | 6 / 6 | 12 / 12 | non reproduit, non modifié |
| `bao13-modeles-livrables.spec.ts` | 6 / 6 | 12 / 12 | non reproduit, non modifié |
| `connectors-lignes-signalees.spec.ts` | 6 / 6 | 12 / 12 | non reproduit, non modifié |

- Aucun échec, aucun essai relancé, aucune trace d'attente en cause : la règle du chantier (un essai qui passe 6 fois sur 6 sous charge avant correction n'est pas modifié) s'applique aux six. **Aucun fichier d'essai modifié ; aucune mutation à faire** (rien à muter). Les lignes du passage CH-284 restent sans emploi.
- `w3-4-a2` : le défaut vu dans `g79/e2e-12.log` (bouton « Vérifier la sauvegarde » désactivé, clic expiré à 30 s) n'est pas reproduit ici, même à charge forte ; la cause lue par la relecture (mot de passe vidé par `chooseFile` après la réponse asynchrone, attente `toHaveValue` à ajouter) reste une **hypothèse** non vérifiée par un rouge. À reprendre si le rouge reparaît dans un passage complet de la suite : l'attente serait alors à ajouter au même endroit (l. 60-62, 72-74).
- Limites : une machine, Linux, charge simulée ; la suite complète tourne en parallèle d'autres tâches en intégration continue, ce que ce rejeu ne reproduit pas.

- 2026-12-01 — **Moment C et intégration** : relecture indépendante (niveau 1, Opus 5.5) « conforme avec réserves ». R1 : le compte de `bao13-modeles-livrables` (2 essais) est à lire 12 / 12 et 24 / 24 si les deux ont tourné. R2 : la course de `w3-4-a2-restauration-refus` est réelle à la lecture du code (le choix du fichier vide le mot de passe à sa réponse) ; **corrigée à l'intégration par la coordination** (attente `toHaveValue` du champ « Fichier de sauvegarde » après chaque « Parcourir… », attente du dossier suggéré avant de le remplacer), malgré la décision 3, parce que la cause est prouvée et l'essai rouge en g79 ; rejeu 6 fois sous charge et mutation à faire après la vérification g82. Intégrée dans `integ-d274c`. *(Orchestrateur, intégration, D-274.)*
