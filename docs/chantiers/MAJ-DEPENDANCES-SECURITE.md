# MAJ-DEPENDANCES-SECURITE — Correctifs de sécurité des dépendances

- **Branche** : `claude/maj-dependances-securite` (depuis la tête de `claude/scr-integration` ; cite le SHA exact à l'étape 0).
- **Identifiant de chantier** : `MAJ-DEPENDANCES-SECURITE` (chantier hors Studio du plan `docs/studio/STUDIO_IMPLEMENTATION_PLAN.md` ; mission du Studio §46 : « 0 vulnérabilité critique connue »).
- **UC** : aucun UC fonctionnel ; sécurité de l'application installée.
- **Constat d'ORCH le 2026-11-04** : `npm audit` : **electron 44.7.0 en faille « haute »** (corrigée dans 44.10.x, même version majeure) ; failles moyennes sur `@vitest/mocker`, `fast-uri`, `ip-address`, `minimatch` (via `@electron/asar`), `deepmerge`. La Phase 0 citait aussi zod (4.6.5 → 4.6.6) : à revérifier.
- **Décision** : D-144 (choix d'ORCH, défaut prouvé). **Estimation** : 6 à 15 $ [H].

## Mission

**Étape 0** (aucune modification) : SHA ; `npm audit` complet et `npm audit --omit=dev` ; pour chaque faille : paquet, version, chemin, s'il part dans l'installateur ou n'est qu'un outil de construction ou d'essai, correctif dans la même version majeure ; licences des versions visées (`scripts/check-licenses.mjs`, `docs/DEPENDENCIES.md`). Écris le tableau au journal.

**Étape 1** : mets à jour, **dans la même version majeure seulement**, electron (vers 44.10.x) et chaque paquet dont un correctif sûr existe ; jamais `npm audit fix --force` ; resynchronise `package-lock.json` par npm ; une faille sans correctif dans la même majeure reste et est écrite.

**Étape 2 — preuve** : `node scripts/ensure-electron.mjs` ; typecheck, lint:boundaries, lint:overlaps, `scripts/check-licenses.mjs` (ou la commande de contrôle des licences du dépôt), vitest complet, build, e2e COMPLET ; les 19 méthodes fournies gardent leurs empreintes (essais des méthodes verts) ; `npm audit` après : plus aucune faille « haute ». `docs/DEPENDENCIES.md` : versions et revue. Journal, limites (rien sous Windows : l'installateur Windows n'est pas reconstruit ici).

## Fichiers attribués (seuls modifiables)

- `package.json` et `package-lock.json` (uniquement les versions des paquets corrigés ; COORD, attribution conditionnelle CH-13 ; passage accordé le 2026-11-04 par ORCH).
- `docs/DEPENDENCIES.md` (uniquement les lignes des paquets mis à jour ; COORD ; passage accordé le 2026-11-04 par ORCH).
- `docs/chantiers/MAJ-DEPENDANCES-SECURITE.md` (cette fiche).

## Journal

(Une ligne par étape.)

2026-11-04 — **Accord d'ORCH avant lancement** (D-144). Aucune autre session ne touche `package.json` ni `package-lock.json` en ce moment (CAL-b, SM-02, SM-03, SM-05 : non). Enchaîne SANS demander de validation ; arrête-toi à la fin prouvée et poussée, ou si une mise à jour demande une version majeure (écris-la en Demande). Pousse souvent.

## Demandes au coordinateur

## Limites

- Rien essayé sous Windows ; l'installateur Windows n'est pas reconstruit (`dist:win` non lancé).
- Échecs OneNote (19 vitest, 1 e2e) : composant facultatif absent de ce conteneur ; **non comparés par une exécution sur la base** (leur message d'erreur est « composant absent », indépendant des versions).
- 20 failles moyennes/basses restent : toutes sous electron-builder 26 (construction) ; seul correctif npm = retour à electron-builder 20 (majeure inférieure), refusé. À revoir quand electron-builder publiera des versions avec minimatch ≥ 11.0.1.
- `@electron/get` 3 et global-agent 3 conservés (décision SEC-004).

## Règles de travail

Applique `CLAUDE.md`. Ne modifie que les « Fichiers attribués ». Aucune dépendance nouvelle. Exécute réellement les vérifications. Restitution : tableau des failles avant/après, commandes et résultats, limites.
