# V9b — Vérification : parcours e2e qui dépendent des composants facultatifs (OneNote, Access)

- **Branche** : `claude/v9b-e2e-composants` (depuis `claude/scr-integration`, tête réelle au démarrage ; **cite le SHA exact vérifié**)
- **UC** : preuve d'intégration (CLAUDE.md « Restitution ») ; UC-06 (import Access), UC-25 (documents OneNote)
- **État** : lancé le 2026-10-26 par ORCH (vague 31)
- **Estimation** [H] : 0,3 à 0,8 $.

## Mission

Les passes V7 et V8 ont laissé **1 échec e2e « connu »** (`documents-one.spec.ts:18`, composant OneNote absent) et **un e2e ignoré** par composant (`imports-access.spec.ts`, composant Access non préparé ; `imports-odb` ×2 reste ignoré, voir plus bas). Cette passe prépare les composants **dans un conteneur neuf** et rejoue les parcours e2e concernés dans l'application assemblée. **Aucune correction de code.**

### Préparation (dans l'ordre, noter durée et sortie)

1. `npm ci --ignore-scripts`.
2. `apt-get update -qq && apt-get install -y -qq bubblewrap` (version 0.9.0 constatée ; `bwrap --version`).
3. `rustup toolchain install 1.90.0 --profile minimal`, puis `node scripts/one/build.mjs --cargo "$(rustup which --toolchain 1.90.0 cargo)" --rustc "$(rustup which --toolchain 1.90.0 rustc)"` → `build/one/linux-x64`.
4. `NODE_USE_ENV_PROXY=1 npm run prepare:access` → `build/access` (JDK 21 déjà installé ; noter `java -version`).
5. `node scripts/build.mjs` puis `node scripts/ensure-electron.mjs` (le lanceur e2e l'appelle aussi).

### Parcours à rejouer

- `node scripts/run-e2e.mjs tests/e2e/documents-one.spec.ts` (l'échec connu : doit-il passer maintenant ? sinon cause réelle fichier:ligne, message, et si ce n'est pas le composant mais autre chose).
- `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/imports-access.spec.ts`.
- Cherche (`git grep -il` sur `tests/e2e`) **tout autre spec** qui exerce OneNote, Access ou Bubblewrap (`one`, `access`, `bwrap`, `confin`) et rejoue-le ; liste ce que tu as trouvé et ce que tu as laissé de côté, avec la raison.
- **Deux passes** pour chaque spec rejoué (stabilité) : un spec qui passe une fois et échoue l'autre est instable, à rapporter comme tel.
- `imports-odb` (×2) : **ne tente pas de le faire tourner** : l'ODB réel exige un runtime Debian 13 / LibreOffice Base 25.2 / Bubblewrap 0.12.0 exact, non préparable ici (miroirs Debian refusés par le proxy). Confirme seulement qu'il reste ignoré avec son motif.

Règles : **aucune correction de code** ; tu ne peux pas conclure « vérifié » sur un parcours que tu n'as pas exécuté ; aucun chiffre inventé. Si `Electron failed to install correctly` apparaît, c'est un échec de `scripts/ensure-electron.mjs` à rapporter avec le message complet (après trois tentatives automatiques).

## Fichiers attribués (seuls modifiables)

- `docs/revue/VERIFICATION_V9B_2026-10-26.md`
- `docs/chantiers/V9b-e2e-composants.md` (cette fiche)

## Journal

2026-10-26 — V9b exécutée : préparation OK, documents-one ×2 et imports-access ×2 passés, formats ×2 passé, imports-odb ignoré. Rapport : docs/revue/VERIFICATION_V9B_2026-10-26.md.

2026-10-26 — Fiche écrite par ORCH (moment A/B) en parallèle de V9a.

## Demandes au coordinateur

(aucune pour l'instant)

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, aucune correction de code.
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » et continue sans.
- Aucune règle de sécurité n'est affaiblie. Aucun code Exempleville/DSI dans le noyau. Messages en français clair. Aucune dépendance nouvelle au dépôt.
- Si tu dépasses 1,5 fois l'estimation ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche.
- Pas de pull request. Pousse sur ta branche. Rends : SHA vérifié, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »).
- Le journal de cette fiche reçoit une ligne par étape.
