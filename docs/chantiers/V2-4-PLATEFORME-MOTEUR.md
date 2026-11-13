# V2-4 — Vague 2 de l’audit avant diffusion, domaine « moteur de la plateforme »

**Statut** : restitué (lancé le 2026-11-13, décision D-216). **Branche** : `claude/v2-4-plateforme-moteur`, depuis la tête extraite `claude/orchestration-base` (intégration g46, `cf5921e`).
**Responsable** : une seule session (cette fiche). Aucun UC neuf.

## Étape 0 — liste reçue et fichiers attribués

Fichiers corrigeables : `src/backend/app/**`, `src/backend/workspace/**`, `src/main/**`, `src/preload/**`, module `backup` (backend, `src/core/backup/**`,
`src/renderer/features/backup/**`), `hosting`, `shell`, `projectfile`, `vault`, et leurs essais.
Hors périmètre : grille des droits, équipe complète (SD), connecteurs par familles (CF), méthodes fournies figées, `src/core/contracts/**`, fichiers des autres lots V2-1 à V2-7, synchronisation et enregistrements (V2-7), `docs/**`.

Liste : (1) coffre verrouillé à l’arrêt malgré un détachement en échec, essai ; (2) deux essais relâchés de `audit-lignes-poste` ; (3) D-5 ; (4) D-6 ; (5) D-7 ;
(6) D-9 ; (7) D-10 ; (8) D-12 (gardes : D-3 jamais changer la valeur gagnante ; NFC sans empêcher de rouvrir ; purge des sauvegardes d’avant migration = fonction neuve = Demande) ;
(9) D-1 d’AUD-8 (dossier relatif refusé par le serveur) ; (10) D-2 d’AUD-8 (« N événement(s) » dans la ligne d’intégrité du Journal).

## Journal

| N° | Élément | Reproduit ? | Essai rouge | Commit correctif | Mutation |
|----|---------|-------------|-------------|------------------|----------|
| 1 | Coffre verrouillé à l’arrêt malgré un détachement qui lève (`backend-app.ts` `dispose`, `shutdown`) | `dispose` déjà protégé mais sans essai ; `shutdown` non protégé : reproduit | `tests/integration/aud-5-fermeture.test.ts`, rouge `76f75ac` | `6975011` | `try/finally` retiré de `dispose` : rouge ; retiré de `shutdown` : rouge |
| 2 | Essai relâché (`audit-lignes-poste`, lignes 77 et 163) | oui (regex acceptant singulier et pluriel ; condition recalculée) | resserré : `3 numéros (n° 16 à 18), gardés sans contenu` ; `et 1 autre plage` (3 ajoutées) et `et 3 autres plages` (5 ajoutées, la copie en porte déjà une) ; un cas au singulier (`1 numéro (n° N), gardé sans contenu`) ajouté | essai seul, aucun changement de code | `autres plages` rendu singulier : rouge ; `numéro` rendu pluriel : rouge ; `numéros` fixe, singulier : rouge |
| 3 | D-5 : écriture du réglage échouée après publication, une copie programmée toutes les 5 minutes (`backup/schedule.ts`) | oui : 6 copies en 25 minutes | `tests/integration/v2-4-sauvegarde-programmee-ecriture-reglage.test.ts`, rouge `527430a` | commit « V2-4 : D-5 … reprise espacée » | garde en mémoire retirée : rouge (6 copies). Correctif : tentative non écrite retenue en mémoire, reprise au délai des échecs ; l’erreur reste dite |
| 4 | D-6 textes techniques : « POSENC v1 », « quick_check », « SHA-256 » (contrôles d’une sauvegarde, écran Sauvegarde) | oui. **Non reproduits** : zlib (`stream-zip.ts:520`, le texte anglais n’est que dans `details`, le message montré est français) ; `ECONNREFUSED` (`providers/http.ts`) et `ERR_` (`extension-host/host.ts`) : fichiers hors de ma liste → Demande | `tests/integration/v2-4-sauvegarde-controles-lisibles.test.ts` (rouge `a53dc0a`), `tests/unit-web/v2-4-ecran-sauvegarde-sans-format.test.ts` | commit « V2-4 : D-6 … textes en langage clair » | chaque texte remis (3 serveur, 1 écran) : rouge. e2e `resilience.spec.ts` mis au rendu exact (« Empreintes des fichiers conformes ») |
| 5 | D-7 export sur disque plein : cause ENOSPC perdue (message « Impossible d’écrire l’export… » seul) | oui, export en clair et chiffré | `tests/integration/v2-4-export-disque-plein.test.ts`, rouge `34b914d` | commit « V2-4 : D-7 … » (correctif dans `backup/export.ts`, seul appelant de `streamExportFile` ; `util/export-target.ts` hors de ma liste, non touché) | `explainWriteFailure` neutralisé : rouge (2 cas) |
| 6 | D-9 verrou périmé du même poste (pid réutilisé) : aucune reprise confirmée | comportement confirmé par le code (`workspace/lock.ts`, `stale` seulement si le pid est mort ; `confirmed` seulement pour un autre poste) **et épinglé comme voulu** par `tests/unit/workspace-lock.test.ts:82` (« instance vivante du même poste : jamais reprise, même avec une confirmation ») | aucun : **Demande** | aucun commit de code | sans objet |
| 7 | D-10 réglages du poste illisibles remplacés par les défauts puis écrasés sans copie (`app/settings.ts`) ; écriture des réglages échouée pendant `attach` (`backend-app.ts` `rememberRecent`) | oui, les deux. Nuance : le profil du poste non écrit (première écriture) **continue** de refuser l’ouverture, à juste titre (identité non gardée) | `tests/integration/v2-4-reglages-poste.test.ts`, rouge `48937a9` (le troisième cas a été resserré ensuite sur la liste des récents, le profil déjà écrit) | commit « V2-4 : D-10 … » | copie retirée : rouge ; ancien `rememberRecent` : rouge. Copie gardée sous `settings.illisible-<date>.json`, une fois, avant le premier écrasement ; échec d’écriture de la liste des récents journalisé, l’espace s’ouvre |
| 8a | D-12, texte « Un enregistrement… » (`IN_PROGRESS`, `projectfile/shared.ts`) pour un don ou un retour | oui | `tests/integration/v2-4-pret-en-cours.test.ts`, rouge `994130c` | commit « V2-4 : D-12 … texte du don et du retour » | ancien texte remis : rouge (2 cas). Le texte de l’enregistrement ordinaire est inchangé (`f2-depot` vert) |
| 8b | D-12, `readToken`/`tokenState` (hébergement) | `readToken` : verrouillé déjà traité par AUD-4 (non reproduit). `tokenState` : coffre verrouillé rendu « illisible », l’écran disait « coffre illisible : renouvelez-le » (reproduit, texte seul) | `tests/unit-web/v2-4-hebergement-jeton-coffre.test.ts` (lecture du source), rouge `ddea007` | commit « V2-4 : D-12 … jeton » | ancien texte remis : rouge. Pas de nouvelle valeur au contrat (`bootstrapToken` inchangé) : le texte couvre les deux causes |
| 8c | D-12, secrets en clair migrés par `revokeRisk` sans test d’existence (`vault.ts` `migratePlaintextInto`) | oui par lecture : la valeur du fichier en clair écrase celle du coffre | aucun : **Demande** (c’est la décision D-3 : quelle valeur l’emporte ; garde du lot : ne jamais la changer) | aucun | sans objet |
| 8d | D-12, sauvegardes d’avant migration jamais purgées | oui par lecture | aucun : **Demande** (purge = fonction neuve, garde du lot) | aucun | sans objet |
| 8e | D-12, `backup.cancel` « toujours permis » | grille des droits : hors périmètre | aucun : **Demande** (grille) | aucun | sans objet |
| 8f | D-12, `publisher` du manifeste d’extension non rapproché du nom signé ; relecture du modèle « mesuré » après un test long | fichiers (`extensions`, `providers`) hors de ma liste | aucun : **Demande** | aucun | sans objet |
| 8g | D-12, mot de passe de sauvegarde non normalisé NFC (`backup/crypto.ts`) | oui : écrit « e + accent », rouvert avec « é » en un signe : refusé | `tests/integration/v2-4-mot-de-passe-nfc.test.ts`, rouge `b250281` | commit « V2-4 : D-12 mot de passe normalisé (NFC)… » | normalisation à l’écriture retirée : rouge ; essai de la forme d’origine retiré : rouge ; essai des deux formes retiré : rouge. Garde tenue : une sauvegarde faite avec la saisie brute (jouée par une clé nommée, `keyId`) se rouvre avec elle ; une clé d’espace (`keyId`) n’est jamais normalisée ; un mauvais mot de passe garde le même message. Coût : une seconde dérivation seulement si la saisie n’est pas déjà en NFC et que la première forme échoue |
| 9 | D-1 d’AUD-8 : le serveur accepte un dossier relatif (`workspace/manager.ts` `create`) | oui, et `open` aussi (même défaut, message trompeur « ne contient pas d’espace ») | `tests/integration/v2-4-espace-chemin-relatif.test.ts`, rouge `db70965` | commit « V2-4 : D-1 d’AUD-8 … » (`manager.create`, `manager.open`, `backend-app.openWorkspace` : refus avant de fermer l’espace courant) | contrôle retiré de `create` : rouge ; retiré de `openWorkspace` : rouge. Phrase identique à `FULL_PATH_NEEDED` de l’écran |
| 10 | D-2 d’AUD-8 : « N événement(s) » dans la ligne d’intégrité du Journal (`backup/audit.ts`) | **non reproduit** : le code porte déjà `plural(n, 'événement', 'événements')` depuis `15d2768` (AUD-5, AUD-2) ; `grep "événement(s)"` ne trouve plus que l’essai de détection `cal-cadence-ecrans` | `tests/integration/v2-4-journal-integrite-accords.test.ts` ajouté pour épingler le rendu exact au pluriel (le singulier n’est pas atteignable : un espace garde les événements de sa création, et une suppression laisse des numéros manquants) | essai seul, aucun changement de code | `plural` remis à « événement(s) » : rouge |

## Passe de lecture

Même défaut ailleurs dans le domaine : fermeture protégée par `try/finally` (`shutdown` : trouvé et corrigé, élément 1) ; réglages illisibles écrasés (le coffre garde déjà une copie `.illisible-…` : `settings.ts` fait de même, élément 7) ; planificateur de l’hébergement (`hosting/backup-schedule.ts`) : une archive roulante unique, état en base, pas d’accumulation, rien à corriger ; « (s) », apostrophes droites, « Phase », « dérogation » dans les textes du domaine : aucun reste. Seul « alerte(s) » subsiste dans `backup/audit.ts:847`, relu à l’identique d’un texte écrit par les réunions (D-2 d’AUD-5) : à changer ensemble, hors de ma liste.

## Demandes (non corrigées)

- **D-9 (verrou du même poste, pid réutilisé)** : comportement voulu, épinglé par `tests/unit/workspace-lock.test.ts:82` ; reprise confirmée pour un processus vivant = décision de sûreté.
- **Secrets en clair migrés sans test d’existence** (`vault.ts` `migratePlaintextInto`) : c’est la décision D-3 (quelle valeur l’emporte), non changée.
- **Purge des sauvegardes d’avant migration** : fonction neuve.
- **`backup.cancel` « toujours permis »** : grille des droits, hors périmètre.
- **`publisher` du manifeste d’extension**, **modèle « mesuré »**, **`ECONNREFUSED`** (`providers/http.ts`), **`ERR_…`** (`extension-host/host.ts`), **`util/export-target.ts`** : fichiers hors de ma liste.
- **« alerte(s) »** (`meetings/service.ts:1106`, relu par `backup/audit.ts:847`) : à changer ensemble par le responsable des réunions.
- **`workspace.open` d’un chemin relatif déjà stocké** : refus désormais ; aucun cas connu, à surveiller.

## Documents `docs/**` à reprendre par ORCH

Aucune citation trouvée dans `docs/guide` ni `docs/VERIFICATION_WINDOWS.md` des textes changés (« Archive chiffrée (POSENC v1) », « Empreintes SHA-256 conformes », « quick_check », « coffre illisible : renouvelez-le », « Un enregistrement de ce projet… » pour un don ou un retour). Fiche `AUD-5-PLATEFORME.md` : D-5, D-6, D-7, D-9, D-10, D-12 et `AUD-8-INTERFACE.md` D-1, D-2 sont traitées ici ; à mettre à jour.

## Restitution

**Corrigés** : éléments 1, 2, 3, 4, 5, 7, 8 (a, b, g), 9 ; **non reproduit** : 10 (déjà corrigé) ; **Demande** : 6 et le reste de 8. Aucun contrat modifié, aucune migration.

**Résultats exacts** (conteneur Linux, `POS_E2E_SANDBOX_USER=ubuntu`) :
- `npm run typecheck` : 0 erreur à chaque commit.
- `npx vitest run` complet : 7 fichiers en échec, 19 échecs, 15 571 réussis, 147 ignorés, 1 échec attendu. Échecs connus du conteneur : `documents-one` (4), `formats-pieces` (2), `formats-matrix` (1), `one-wasm-component` (10), `one-wasm-parity` (2). Septième fichier : `tl1b-notification` (« Electron failed to install », téléchargement concurrent du binaire pendant l’exécution complète) ; relancé seul : 20 réussis. Un échec passager de `backup-interruptions` pendant une mutation faite en parallèle ; relancé seul : 6 réussis, puis vert dans l’exécution complète.
- `node scripts/build.mjs` : réussi.
- e2e (`aud-8-accueil-chemin-relatif`, `export-au-choix`, `f3b-pret-confirmation`, `hosting`, `resilience`) : 6 réussis.

**Limites** : rien n’a été vu par une personne ; rien exécuté sous Windows (EPERM, EBUSY, DPAPI, NTFS non éprouvés ; pannes disque simulées par injection). Le singulier de « 1 événement » n’est pas atteignable par l’application.
