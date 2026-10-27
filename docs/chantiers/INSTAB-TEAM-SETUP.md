# INSTAB-TEAM-SETUP — Instabilité rare de `tests/e2e/team-setup.spec.ts` : la reproduire avec des traces et trouver la cause

- **Branche** : `claude/instab-team-setup` (depuis `claude/scr-integration`, tête réelle au démarrage ; **cite le SHA exact vérifié**)
- **UC** : UC-36, UC-42 (passer en équipe, rejoindre une équipe)
- **État** : **cause établie (défaut du produit, course dans `JoinWizard.tsx`), non corrigée** (hors fichiers attribués) — voir Journal et Demandes. Lancé le 2026-10-27 par ORCH (vague 45). Constat de C2 (1 échec sur ≈ 10 passes) et de C3b (1 sur 33) : `toBeVisible` en échec, « element(s) not found », ≈ 39 à 40 s ; **cause non établie** (le rapport de la passe en échec a été écrasé).
- **Nature** : enquête, **aucune correction de code sans preuve de cause** ; **estimation** [H] : 1 à 3 $.

## Mission

Un échec rare mais réel d'un parcours central (passage en équipe, jonction d'un second poste) peut cacher un vrai défaut de synchronisation ou de dialogue. Le but est **d'établir la cause**.

Préparation d'un conteneur neuf : `npm ci --ignore-scripts`, `node scripts/build.mjs`, `node scripts/ensure-electron.mjs`. Puis :
1. Boucle de passes de `tests/e2e/team-setup.spec.ts` **une par une**, chacune avec sa **propre sortie** (`--output=<dossier distinct par passe>`, `--trace on` ou `retain-on-failure`, reporter `list` et fichier JSON) pour qu'aucune passe n'écrase la précédente ; vise au moins **40 passes**, dont une moitié **sous charge CPU** (quatre boucles `yes > /dev/null` ou équivalent) ; garde le dossier de toute passe en échec.
2. Dès qu'un échec apparaît : lis la trace (étape, ligne du test, capture), les journaux de l'application des deux instances et l'état du point ; **établis la cause réelle** (fichier:ligne du test **et** du code applicatif concerné), dis si c'est un défaut **du test** (attente trop courte, ordre), **du produit** (course entre la jonction et l'affichage, dialogue, événement perdu) ou **de l'environnement**.
3. Si la cause est dans le test : corrige-le **seulement** si la correction est évidente et locale (attente sur un état observable plutôt que sur une durée), sans affaiblir ce que le test prouve. Si elle est dans le produit : **ne corrige pas** ; écris-la en « Demandes au coordinateur » avec la trace et un essai minimal rouge si possible.
4. Si **aucune** reproduction après 40 passes : dis combien de passes exactes, dans quelles conditions, et propose la **surveillance** à garder (par exemple conservation automatique du rapport d'une passe en échec dans le lanceur e2e).

Preuve : nombre exact de passes, nombre d'échecs, conditions, traces citées. **Hors mission** : `src/**` (écrire seulement une demande).

## Fichiers attribués (seuls modifiables)

- `tests/e2e/team-setup.spec.ts` (uniquement une attente rendue observable, si la cause est dans le test)
- `docs/qualite/ANOMALIES.md` (uniquement une entrée si le défaut est établi)
- `docs/chantiers/INSTAB-TEAM-SETUP.md` (cette fiche)

## Journal

2026-10-27 — Fiche écrite par ORCH (moment A/B) d'après les constats de C2 et C3b.
2026-10-27 — Base vérifiée : `a65815795265be7c1278154cfeeafcc6217b0917` (tête de `claude/scr-integration`). Préparation : `npm ci --ignore-scripts`, `node scripts/build.mjs`, `node scripts/ensure-electron.mjs`.
2026-10-27 — Série 1 (build du dépôt, une sortie distincte par passe : `--output`, `--trace on`, reporter list + JSON, dossier temporaire conservé) : **41 passes**, 21 sans charge puis 20 sous 4 boucles `yes > /dev/null`. **7 échecs** : 6 sur 21 sans charge (passes 1, 3, 8, 11, 14, 16), 1 sur 20 sous charge (passe 23). Signature identique à chaque fois : `team-setup.spec.ts:457` `expect(finish).toBeVisible({timeout: 30_000})`, « element(s) not found » (passe en échec ≈ 42 s contre ≈ 20 s). Taux ≈ 17 %, bien plus que le « 1 sur 10 à 33 » relevé avant (là, runs groupés) ; la charge CPU **ne l'aggrave pas** (1/20).
2026-10-27 — Lecture de la passe 1 (`error-context.md`) : seconde instance sans coffre ; l'espace « Équipe » est ouvert, bandeau « Aucun compte choisi sur ce poste », bouton « Choisir mon compte » ; les deux notifications `Rejoindre une équipe` sont là : refus du jeton révoqué, puis « Aucun coffre chiffré… L'espace rejoint a été créé et ouvert … mais ce poste n'est pas inscrit ». **Le dialogue « Choisir mon compte et définir mon code » est absent** alors que `team` est vrai, qu'aucun compte n'est choisi et que des comptes sont sélectionnables.
2026-10-27 — Cause (lecture du code, puis preuve par instrumentation provisoire, retirée, `git checkout src`) : `JoinWizard.tsx:72` pose le marqueur de jonction (`markJoinPending`) ; sans coffre, `sync.join` ouvre l'espace puis **rejette** (jeton non enregistré) ; le `catch` fait `if (mounted.current) clearJoinPending()` (`JoinWizard.tsx:79`). L'accueil n'est démonté que sur l'événement poussé `workspace.changed` (`App.tsx:36-40`, émis par `main.ts:423`), **sans ordre garanti** avec la réponse du `invoke` qui rejette. Si la réponse arrive d'abord, l'écran est encore monté, le marqueur est effacé, et `finishVisible` (`join-finish.ts`, `isJoinPending()`) ne montre plus jamais l'étape. Preuve : build instrumenté (ligne 79 écrivant `mounted` dans le DOM) ; 26 passes, 4 échecs ; dans les **deux échecs dont le contexte a été lu par échec** (e08, e11), la seconde capture du `catch` donne `mounted=true` (t≈1120 ms), après la première (jeton refusé, 560-580 ms, normale). Limite : `mounted=false` n'a pas été observé dans les passes vertes (le DOM n'est conservé que sur échec) ; la corrélation échec ↔ `mounted=true` est donc établie sur les 2 cas lus, pas sur la totalité.
2026-10-27 — Classement : **défaut du produit** (pas du test : le test attend l'état observable pendant 30 s ; pas de l'environnement). Test non modifié (aucune attente plus longue ne le guérirait : le dialogue n'apparaîtra jamais). Total : **67 passes** (41 + 12 + 14), **11 échecs**, tous de même signature.
2026-10-27 — Traces conservées (conteneur, éphémères) : `/tmp/instab/p01…p41/{list.txt,report.json,artifacts/…/trace.zip}` ; échecs relus : p01 (`error-context.md`), e08, e11. Résumé : `/tmp/instab/summary.txt`.

## Demandes au coordinateur

1. **Défaut produit (UC-36, UC-42), à confirmer et attribuer** : l'étape finale « Choisir mon compte et définir mon code » peut ne jamais s'afficher après « Rejoindre une équipe » quand `sync.join` rejette après avoir ouvert l'espace (cas sans coffre, ou échec d'enregistrement du jeton/inscription). Cause : `src/renderer/features/team-setup/JoinWizard.tsx:79` efface le marqueur (`clearJoinPending`) si l'accueil est encore monté à l'arrivée du rejet, ce qui dépend de l'ordre entre la réponse de `sync.join` et l'événement `workspace.changed` (`src/renderer/App.tsx:36`, `src/main/main.ts:423`). Effet visible : la personne reste sans compte, bandeau « Aucun compte choisi », sans l'étape guidée (récupérable par « Choisir mon compte »). Correction suggérée (non faite) : n'effacer le marqueur que si l'espace n'a pas été ouvert (par ex. relire `workspace.current` dans le `catch`, ou distinguer les erreurs survenues après ouverture), ou poser le marqueur sur l'événement d'ouverture. Essai rouge minimal : `node scripts/build.mjs`, puis `node scripts/run-e2e.mjs tests/e2e/team-setup.spec.ts` en boucle : ≈ 1 passe sur 6 rouge (ligne 457). Un essai unitaire déterministe (rejet avant démontage → étape absente) est possible une fois la correction décidée. Responsable selon le registre : à confirmer par la coordination (`REGISTRE_RESPONSABILITES.md` non modifié ici).

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (sauf mission de vérification) : typecheck des deux projets, lint des frontières, essais ciblés que tu ajoutes ou touches et essais existants des fichiers modifiés. Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>` (deux passes). Préparation d'un conteneur neuf : `npm ci --ignore-scripts`, puis `node scripts/ensure-electron.mjs` avant tout e2e (trois tentatives automatiques).
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Essais écrits d'abord et constatés **rouges**, puis verts. Aucune règle de sécurité n'est affaiblie. Place tout nouvel import en dernier dans un fichier de module. Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair, sans jargon interne ni identifiant technique. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation de coût ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »). Ne dis jamais « terminé » sans preuve exécutée sur l'application assemblée.
- Le journal de cette fiche reçoit une ligne par étape.
