> Revue en lecture seule du 2026-10-14, état **avant** correctifs (base `132e18f3`). Suites données : `2026-10-14-reprise-suites.md`.

# Audit complet du dépôt `project-os-desktop` — 14 octobre 2026

Lecture seule. Rien n'a été poussé, fusionné ni supprimé ; aucune routine relancée.
Légende : **[V]** vérifié par moi aujourd'hui · **[R]** rapporté par un document ou une issue, non rejoué · **[H]** hypothèse · **[O]** point ouvert.

## 1. Ce qui a changé sans moi (constat [V])

| Fait | Détail |
|---|---|
| Mon assemblage n'est plus la ligne principale | `claude/cool-curie-c6snmd` est resté à `fdf2c1a` (6 oct. 18:20Z). La ligne vivante est **`codex/qualification-one-windows`** (`132e18f3`, 13 oct.) : **+546 commits** sur mon assemblage, 0 en retard. Elle contient `devin/preparation-locale` (+394) puis 152 commits Codex (ONE, XLSB, recette Windows). |
| Les 6 chantiers « MC90 » ont été fusionnés sans moment C | G, K, L, M, N, U sont ancêtres de la ligne Codex mais **aucune revue `MC90` n'existe** dans `docs/chantiers/controle/revues/`. Le correctif revendiqué de MC88‑M‑1 (blocant) n'a donc pas été relu indépendamment. |
| `main` | Reste à `a168adf` (+2 PR de workflow fusionnées le 13/10 : #2, #3). Il ne contient pas l'application. |
| Branches | ≈117 branches distantes. ~78 `devin/*` (lots K‑L2…L7, UI‑01…16, SEC‑01 CH‑78…CH‑103, EC‑12/19/58/60/61), 4 `codex/*`, 6 `reprise/*`, `enamel-kepler`, `claude/recette-windows`. Tous les `devin/*` sauf la campagne Linux sont ancêtres de la ligne Codex. |
| Auteurs | Les commits Devin/Codex sont signés du compte propriétaire ; je ne les ai pas produits ni revus. |

## 2. Tâches fermées

**[V] fermées sur GitHub** : issue #9 (collecteur de preuves, livrable autonome) ; PR #2 et #3 (workflows Windows enregistrés dans `main`, fusionnés).

**[R] livrées dans la ligne Codex (non revues par la coordination)** :
- **SEC‑01 (sécurité), CH‑78 à CH‑103** : 3 constats élevés corrigés (SEC‑A‑1 `PROJECT_OS_DEV_URL`, A‑2 variables d'aiguillage de code, A‑3 confiance d'origine par préfixe) ; Electron 44.7.0 ; POSENC (sauvegardes et exports chiffrés) ; coffre POSVAULT ; temporisation anti‑force‑brute ; ACL NTFS ; code local par compte (B‑15) ; jetons à expiration (B‑16) ; SQL cité ; exports en flux ; NSIS durci. Revue crypto indépendante avec 107 essais de fuzz.
- **UI‑01…UI‑16** (CH‑68 à CH‑76) : saisie fiable, six familles de projet, « Mon travail », petite fenêtre/zoom, portefeuille orienté priorités, réunion en trois zones.
- **R‑48 (copies partielles)** : K‑L2…L7 (portée du compte, extrémités de remplacement, pièces jointes par empreinte, preuve de bout en bout).
- **Formats** : ONE (lecteur natif Linux x64, 7 sections fictives) et XLSB (SheetJS 0.20.3 hors ligne) — **partiels**, Linux seulement ; EC‑12, EC‑19, EC‑58, EC‑60, EC‑61 bis (export RGPD).
- Dernier verify annoncé par SEC‑01 : 3 720 réussis / 0 échec, e2e 125/1 ; paquet `Project-OS-Setup-0.8.0.exe` 309 Mio, `check-package` vert. **[R]**

## 3. Tâches en cours (ouvertes)

| Élément | État [V] |
|---|---|
| Issue #4 ONE Windows / PR #10 | candidat `cd48bf0`, 58 tests Linux ; rien exécuté sous Windows |
| Issue #5 isolation Windows X4 / PR #11 | candidat `bddf242`, 85 tests ; **dix essais natifs jamais exécutés** ; run Actions `38412881540` en échec (sortie 1, démarrage non diagnostiqué) |
| Issue #6 formats Windows / PR #13 | supervision Excel + exports ; 136 tests dont 7 gardes textuelles ; aucun XLSB réel produit |
| Issue #7 ODB / non‑régression / PR #12 | séparation polices data/desktop ; SIGSEGV Node non expliqué (1 fois) |
| Issue #8 installateur + audio / PR #14 | `dist-win.mjs` fiabilisé + 10 tests PCM ; installation réelle jamais faite |
| PR #1 (Devin, campagne Linux des 55 essais) | ouverte depuis le 9/10 contre mon assemblage ; **ses 2 runs CI sont en échec** [V] ; non fusionnée |
| Workflows Windows | run ONE `38410901162` : échec ; X4 : 3 échecs + 1 SKIPPED (`cost_authorized=false`) |
| Revue indépendante A/B/C + contrôle multi‑branches | **non faits** pour les 5 candidats « reprise » (aveu dans leurs propres textes) |

## 4. Anomalies et bugs

| # | Constat | Preuve |
|---|---|---|
| A1 | **Recette Windows nocturne en échec 3 nuits de suite** (11, 12, 13/10) : 5 essais en dépassement de délai sur Windows 10 (`recordings-shares` ×2, `sync-relance-lk3`, `extensions-schedule`, `point-package`) ; typecheck et frontières OK. | [V] `claude/recette-windows` rapport 2026‑10‑13‑1316 |
| A2 | Même famille de lenteur vue ici sous Linux : `sync-conflicts` MC10‑K‑4 (20 s dépassés). Pas de défaut fonctionnel démontré. | [V] |
| A3 | Suite complète sur la ligne Codex dans mon bac à sable : **4 224 réussis / 38 échoués / 107 ignorés** (415 fichiers). 36 échecs = composants **non préparés ici** (lecteur ONE, runtime Access/HSQLDB : `imports-access` ×30, `documents-one` ×4, `formats-pieces` ×2, matrice qui en dépend) ; 1 = délai A2 ; 1 erreur non rattrapée `UNSUPPORTED` en fin de `imports-access`. Aucun échec fonctionnel démontré, mais **« non vérifié »** tant que les composants ne sont pas préparés. | [V] |
| A4 | Le rapport Codex annonçait 4 279 PASS / 8 FAIL puis « verify exit 1 conservé » : **aucun verify vert sur la ligne finale n'est documenté** ; la « qualification composée » additionne des passes de sources différentes. | [R] `RAPPORT_RESOLUTION_FONC.md` |
| A5 | `docs/STATUS.md` de la ligne Codex est resté daté du 27/09 dans son en‑tête ; les UC‑42 et autres lignes ne reflètent ni R‑48 ni SEC‑01. Documentation périmée. | [V] |
| A6 | Rendu des glyphes CJK/emoji absent dans le paquet (cause non établie) ; le test d'aperçu continue de passer. | [R] |
| A7 | Corruption d'encodage : 2 787 U+FFFD réparés par reconstruction (`SUIVI_LOCAL.md`) — « reconstruction, pas récupération » ; des artefacts `?`/`''` subsistent. | [R] |
| A8 | Reprise : « dernier assemblage local Codex non récupéré », `actions_collect.py` perdu, modifications locales perdues. | [R] |

Anciennes réserves de ma file **toujours ouvertes** (aucune preuve de fermeture dans la ligne Codex) : MC88‑M‑1 (blocant, correctif non relu) et M‑2…M‑8 ; MC88‑L‑1/L‑2 et MC89‑L‑1 (borne du HTML d'impression) ; MC88‑N‑1…N‑7 (fixes non relus) ; MC88‑U‑2…U‑4 ; MC88‑U‑9/U‑10 (K, pour L1) ; `expectedAccountId` avant le L3 de K ; #149 (version au‑delà de 0.8.0 avant tout nouvel installateur : l'installateur SEC‑01 est encore **0.8.0**).

## 5. Sécurité

**[V] positif** : `npm audit` sur la ligne Codex (`npm ci`, 0 critique / 0 haute / 0 modérée / 0 basse) ; frontières d'architecture conformes ; typecheck 0 erreur ; recherche de motifs de secrets (jetons GitHub, clés AWS/OpenAI/Slack, clés privées) : **un seul résultat**, voir S2.

| # | Constat | Gravité |
|---|---|---|
| S1 | **Valeur égale au nom de compte Windows masqué du propriétaire** dans 3 fichiers de la ligne Codex **et de mon propre assemblage** (`tests/integration/access-review-r2.test.ts`, deux fichiers de revue `2026-09-28-relance2-K`) et 1 dans `claude/recette-windows` (journal verbeux). Elle apparaît dans des chemins d'essai (`C:\Users\<…> Dupont\Documents\ws`). Je ne la reproduis pas ici. [H] c'est un patronyme fictif de fixture qui coïncide avec le compte ; **[O]** à confirmer par le propriétaire. | moyen si réel, nul si coïncidence |
| S2 | `tests/fixtures/connectors/tls/serveur-essai.key` : clé privée TLS **d'essai**, versionnée volontairement (LISEZMOI présent). Acceptable pour un certificat d'essai ; ne jamais réutiliser. | faible (documenté) |
| S3 | Installateur et exécutable **non signés** (`signAndEditExecutable:false`) ; pas de canal de mise à jour signé (SEC‑H‑1/H‑10). Décision propriétaire ouverte. | moyen (décision) |
| S4 | Extensions à code sous Windows : **inertes** (`PLATFORM_ACTIVATION.win32.active=false`), fail‑closed vérifié ; isolation native non qualifiée (dix essais non faits). Ne pas activer. | élevé si activé trop tôt, maîtrisé aujourd'hui |
| S5 | Paquet SEC‑01 vérifié sur la machine de développement seulement ; **aucune installation sur un poste distinct**. | moyen (non vérifié) |
| S6 | Décisions de sécurité encore ouvertes : chiffrement au repos des données métier ; SEC‑H‑12 réinstallation NSIS silencieuse ; limites POSVAULT (mot de passe en tas JS, frein scrypt seul). | à arbitrer |
| S7 | 10 CVE d'outillage non livrées et binaires de construction anciens (SEC‑H‑6/7), documentés. `npm audit` ne les remonte pas. | faible |
| S8 | Les accès GitHub/Windows des agents tiers (Codex/Devin) agissent avec le compte propriétaire ; aucune séparation d'identité entre actions humaines et d'agents. | [H] à traiter par le propriétaire |

## 6. Tâches restantes

**A. Avant toute intégration dans une ligne unique**
1. Décider quelle ligne est la référence (`codex/qualification-one-windows`, 546 commits en avance, ou mon assemblage). Les deux ne doivent pas évoluer séparément.
2. Rattraper les revues manquantes : moment C pour G, K, L, M, N, U (MC90), registre des responsabilités et `check-overlaps` sur la ligne Codex, puis un **verify vert** documenté avec composants ONE/Access préparés.
3. Fermer MC88‑M‑1 puis M‑2…M‑8, L‑1/L‑2/MC89‑L‑1, N‑1…N‑7, U‑2…U‑4 ; poser `expectedAccountId` avant le L3 de K ; version > 0.8.0.
4. Mettre à jour STATUS.md / DELIVERY_PLAN / registre selon l'état réel.

**B. Qualification Windows (issues #4 à #8)**
Exécuter PowerShell/C#, vraies archives Rust, dix essais natifs, 27 parcours, Excel réel, installateur NSIS, microphone matériel ; Windows 11 non administrateur ; diagnostiquer la sortie 1 du run `38412881540`. Dépendances : #4 et #5 bloquent #6 et #8. Coût d'un job Windows : arbitrage propriétaire en attente.

**C. Correctifs produit**
Stabiliser les délais de tests (A1/A2) — trois nuits rouges ; glyphes CJK/emoji ; backlog MC79‑B‑2/B‑3/B‑4, MC79‑CO‑5, MC80‑CO‑1/3/4/5, MC78‑CO‑4, U‑4 textes Studio, EC‑61, knownCovers, MC66‑CO‑4/5, écran « À propos », tri du rapport de nuit Windows.

**D. Décisions réservées au propriétaire (inchangées)**
Heure de la tâche de nuit (03:30 proposée) ; MC68‑K‑5 (brouillon de réunion lisible) ; M‑18 SMTP/nodemailer ; signature et distribution ; chiffrement au repos ; politique de coût Windows ; S1 ci‑dessus ; validation finale et activation des extensions sous Windows ; désactiver la routine « veille des décisions » (je ne peux pas, créée par `http_api`).

## 7. Limites de cet audit
- Je n'ai pas relu le code des ~550 nouveaux commits ; j'ai lu les rapports, le registre SEC, les issues/PR et exécuté typecheck, frontières, `npm audit`, suite Vitest (sans composants ONE/Access, sans Electron/e2e).
- Aucun e2e Electron rejoué ; aucune construction d'installateur ; aucun accès Windows.
- Chiffres [R] proviennent des documents des agents tiers et n'ont pas été reproduits.
