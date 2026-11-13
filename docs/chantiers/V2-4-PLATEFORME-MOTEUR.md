# V2-4 — Vague 2 de l’audit avant diffusion, domaine « moteur de la plateforme »

**Statut** : en cours (lancé le 2026-11-13, décision D-216). **Branche** : `claude/v2-4-plateforme-moteur`, depuis la tête extraite `claude/orchestration-base` (intégration g46, `cf5921e`).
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
