# D228-PORT-6 — balayage de portabilité Windows des essais, part 6 sur 8 (D-228)

Branche `claude/d228-port-6` (depuis `claude/scr-integration`). **Rien n'est prouvé sous Windows** : aucun Windows dans ce conteneur, aucune exécution GitHub Actions. Les marques ci-dessous sont des jugements de lecture ; seul le rejeu Linux est un résultat vérifié.

## Fichiers attribués

249 fichiers Vitest, de `tests/unit/guide-cal-cadence.test.ts` à `tests/unit/zip.test.ts` (`LC_ALL=C`, exclus retirés). Compte vérifié : **249**, tous sous `tests/unit/` (liste : `git show` du calcul ci-dessous).

```
for d in unit integration unit-web qualite; do LC_ALL=C ls tests/$d | grep -E '\.(test|spec)\.(ts|tsx|mts)$' | sed "s#^#tests/$d/#"; done | LC_ALL=C sort | grep -vxF -f <(echo "$X" | tr ' ' '\n' | grep .) | LC_ALL=C awk -v a='tests/unit/guide-cal-cadence.test.ts' -v b='tests/unit/zip.test.ts' '$0>=a && $0<=b'
```

Étendue réellement examinée : balayage par motifs sur les 249 fichiers (chemins `/`, `/tmp`, `/proc`, `sh`/`bash`, `spawn`, `chmod`, `0o`, `getuid`, signaux, `symlink`, `ino`, `realpath`, `tmpdir`, `file://`, `process.platform`, EOL, EBUSY/EPERM, fuseau, locale, noms interdits, ADS, séparateurs, parcours de `src/`), puis lecture du code de l'essai et du produit appelé pour les ≈ 40 fichiers qui ressortent (liste dans « Constats »). Les ≈ 158 fichiers sans accès au système de fichiers, aux processus ni à `process.*` (logique pure) n'ont reçu que le balayage par motifs, pas une lecture complète.

Fins de ligne : la recette fixe `core.autocrlf false` (workflow, lignes 102 et 285) ; `.gitattributes` force LF sur les fixtures textuelles. Les essais qui relisent des sources ou des guides sont donc en LF ; ceux de `guide-*` normalisent en plus `\r\n`. Aucun essai de la part ne compare le contenu d'un fichier du dépôt à un `\n` en dépendant d'un CRLF. Fuseau horaire : un seul fichier touche aux dates locales (`sm13-controles-croises`, `toLocaleString('fr-FR')`, même appel que le produit) — sans objet.

## Constats

**[certain]**

- C1 — `tests/unit/t10-sans-methode-ecriture.test.ts:52-53` (essai « search.run n'est appelé que par le dispatcher »). `walk()` rend des chemins `join(...)` ; sous Windows ils contiennent `\`. `allowed.has(f)` (liste en `/`) et `f.startsWith('src/backend/modules/search/')` ne reconnaissent alors plus aucun fichier : `access/service.ts`, `access/index.ts`, `search/index.ts` et `search/sources.ts` (qui citent tous `search.run`, vérifié par `grep`) sortent en « offenders » → échec certain. Règle : `path.join` utilise `path.win32.sep` sous Windows. Cause déjà vue en D-226 (séparateur de chemin). → corrigé (voir Corrections).

**[probable]** — aucun.

**[hypothèse]** (aucune modification) :

- H1 — `sec-ouverture-programmes.test.ts:39,60-62` : `file('rapport.exe.')`, `file('rapport.exe ')`, `file('rapport.exe:Zone.Identifier')` écrivent un vrai fichier. Sous Windows, Win32 retire le point et l'espace finaux (le fichier créé est `rapport.exe`) et `nom:flux` crée un flux de données alternatif sur `rapport.exe`. Les écritures réussissent ; ce que `shell.openPath` fait ensuite de ces chemins (`isWithinDirectory` → `realpathSync.native` sur un chemin à flux) n'est pas établi. Le refus attendu (`FORBIDDEN`, `PROGRAM_OPEN_REFUSAL`) tient si le contrôle d'extension précède le contrôle d'emplacement ; sinon l'essai verrait un autre message. À observer au prochain passage, ne pas pré-corriger.
- H2 — Sauts `skipIf(win32)` au motif ancien ou non écrit, désormais discutables puisque la recette est administrateur et crée des liens (D-226) : `realign-magasin-sauvegardes.test.ts:323` (lien symbolique nommé comme une empreinte ; motif : « créer un lien demande un droit que la recette n'a pas »), `:480` (liens durs NTFS ; motif : « non exécuté ici »), `vault-throttle.test.ts:201` (alias par lien symbolique, aucun motif écrit), `sec-ouverture-programmes.test.ts:64` (lien nommé `.pdf`, aucun motif écrit). Les lever est une proposition, pas une certitude : non faite sans pouvoir l'éprouver (un faux rouge coûte une recette).
- H3 — Seuils de durée absolus, non majorés par le profil lent (qui ne multiplie que les délais d'essai, pas les `expect(ms).toBeLessThan(…)`) : `import-bornes-enregistrement.test.ts` (800 à 3 000 ms), `imports-bornes-totales.test.ts` (10 s, 15 s), `imports-planning-bornes.test.ts:96-116` (`r.ms < 5 000`, `maxRssMb < 250`, y compris en Node d'Electron où la base RSS est plus haute), `station-rm-lecture-seule.test.ts:117` (`< 500 ms`). Calcul pur, sans `fsync` : risque modéré, non mesuré.
- H4 — Liens symboliques sans type : `hosting-archive.test.ts:128-145`, `package-odb.test.ts:71-77`, `one-manifest-pins.test.ts:71`, `save-dialog-export-target.test.ts:87,160,173`, `sec-ouverture…:66`. Sous Windows, Node choisit « dossier » ou « fichier » d'après l'existence de la cible au moment de la création. Les cibles existantes passent ; les cibles absentes (`absent.vsdx`, `nulle-part.csv`, `missing`) deviennent des liens « fichier » — ce qu'attendent ces essais. Rien ne montre d'écart ; non éprouvé.
- H5 — `one-component.test.ts` : lit `build/one/win32-x64/project-os-one.exe` ; dépend du composant construit, hors du périmètre d'un essai portable. Les parties Windows sont déjà gardées (`skipIf`).
- H6 — `ui-plural-unique.test.ts:80` : `f.endsWith('components/text.ts')` ne peut pas reconnaître un chemin à `\` sous Windows. **Sans effet aujourd'hui** (`src/renderer/components/text.ts` ne contient ni `const plural` ni `function plural`, vérifié) ; reste un piège si ce fichier change. Même remarque pour `recovery-fields-ecrans.test.ts:136` (`relative(...)` n'est utilisé que dans les messages).

**Sans objet / déjà prévu pour Windows** (lu, pas de défaut vu) : `paths.test.ts` (racine résolue par `realPathOf`, donc insensible au nom court 8.3 ; casse déjà branchée sur `process.platform`), `main-shell.test.ts` et `main-trust.test.ts` (le produit compare des chemins réels ; `fileURLToPath` lève sous Windows pour `file:///etc/passwd`, ce qui rend le refus attendu), `save-dialog-export-target.test.ts` (branche Windows de la lecture seule déjà écrite), `station-rm-lecture-seule*.test.ts` (nettoyage par `removeTreeSync`, lien en `junction` sous Windows), `sync-fichiers-objets.test.ts` (idem), `packaged-env.test.ts` (`chmod` conditionnel), `workspace-lock.test.ts` / `point-lock-own.test.ts` / `hosting-archive.test.ts` (pids hors plage → `ESRCH`/`EINVAL` rendus en « absent » par libuv ; `utimes` accepté par NTFS), `one-isolation.test.ts` (plan pur en `posix` ; sandbox gardé par `process.platform === 'linux'`), `package-odb.test.ts` (`mkfifo` gardé par `runIf(linux)` ; composant ODB sous Linux seulement), `restore-created-chain.test.ts` et `vault-throttle.test.ts:216` (chemins Windows passés comme chaînes à `win32`), `sm13` (locale).

**Défauts de produit** : aucun constaté dans cette part. **Défauts d'aides** (`tests/helpers/**`, `*-montage.ts`…) : aucun constaté.

## Corrections

| Fichier | Changement | Branche Linux |
|---|---|---|
| `tests/unit/t10-sans-methode-ecriture.test.ts:52-54` | `walk(...)` est passé par `.map((f) => f.replaceAll('\\', '/'))` avant les comparaisons à `allowed` et à `src/backend/modules/search/` ; `readFileSync` reçoit le chemin en `/` (accepté par Windows). | Identique : mêmes assertions, même force (sous Linux `\` n'apparaît jamais dans un chemin du dépôt, le `map` est neutre). |

## Demandes

Aucune (aucun défaut de produit vu, `src/` intact).

## Hypothèses

H1 à H6 ci-dessus, dans l'ordre d'intérêt pour le prochain passage Windows : H1 (messages de refus), H3 (seuils de durée), H2 (sauts à rouvrir sur décision du propriétaire de la recette).

## Vérifications

Toutes sous Linux (Node du conteneur), aucune sous Windows.

- `npm ci --ignore-scripts` puis `node scripts/ensure-electron.mjs` : faits.
- `npm run typecheck` : 0 erreur.
- Fichier modifié rejoué : `t10-sans-methode-ecriture.test.ts` vert (dans la passe complète ci-dessous).
- Part entière, une fois à la fin (`npx vitest run <les 249 fichiers>`) : **249 fichiers passés sur 249 ; 2 888 essais passés, 29 sautés, 0 échec** (durée 66 s).
- `git diff` relu : une seule assertion touchée (le calcul de la liste, pas son attendu) ; aucune assertion Linux changée.
- Limites : jugement de lecture, pas d'exécution Windows ; les 158 fichiers de logique pure n'ont reçu que le balayage par motifs ; le produit n'a pas été modifié.
- Décisions ouvertes : lever ou non les sauts de H2 ; mesurer H3 au prochain passage.


## Revue d'intégration (ORCH, D-229)

Revue adverse de la fusion des parts D228-PORT-0 à 7 (tête `06ea1dc3`), à partir du journal Vitest Windows du run 43643654092 (commit `949d7f71`, avant la fusion ; extrait de 4 999 lignes, 280 fichiers). « Réfuté » : l'essai d'origine est vert sous Windows sans la modification. Corrections faites dans l'arbre de correction D-229 ; le reste de cette fiche n'est pas réécrit.

- **`tests/unit/t11-balayage.test.ts:12` : oubli certain.** Même motif que `t12-sans-methode-cachee` (part 3) : `new URL('../../', import.meta.url).pathname` puis `join` ; sous Windows `\D:\a\…`, résolu en `D:\D:\a\…` (introuvable : le fichier entier tombe à la collecte). Corrigé par `fileURLToPath(new URL('../../', import.meta.url))`. Simulation avec les règles de Windows (`path.win32`, `fileURLToPath(…, { windows: true })`) : forme d'avant `D:\D:\a\…\src\backend\modules\automations`, forme corrigée `D:\a\…\src\backend\modules\automations` ; sous Linux, chaîne identique. Inventaire du motif dans `tests/` : `t11-balayage` (corrigé), `t12-sans-methode-cachee` (déjà corrigé, part 3), `w4-4-confirmations` et `w5-1-gardes-navigation` (contournés par la part 5, rendus à `fileURLToPath`) ; les autres `.pathname` sont des adresses `http` (serveurs simulés, connecteurs), sans objet.
