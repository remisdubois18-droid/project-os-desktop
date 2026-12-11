# Livraisons aux sessions Cloud

Ajout seul, ordre chronologique. Une livraison n'est « livrée » qu'avec une preuve : voir le mécanisme dans `README.md`.
Livré ne veut pas dire appliqué : l'application se prouve par un commit et une vérification.

## Sessions et branches

| Chantier | Session | Branche | État (dernière mise à jour : 2026-09-28T09:4xZ) |
|---|---|---|---|
| Coordination | `session_01DicSTsgHcvBZyier39WbgU` | `claude/cool-curie-c6snmd` | active |
| A — résilience | `session_01TRU6Auo2sqLsqeBwzjPvMs` | `claude/chantier-a-resilience` | intégré le 2026-09-26 ; relance (6 commits, `82bbcd4` → `dada806`) intégrée le 2026-09-27 (`61a746a`), après signalement à 01:25Z ; clos |
| B — Studio | `session_01Vy4z2Z4rU1sTStPciyf4ob` | `claude/chantier-b-studio` | clos, intégré (reprise comprise) |
| C — réunions | `session_01RvMVEwFUVduyiTEzc4UHSM` | `claude/chantier-c-reunions` | intégré le 2026-09-26 ; relance (3 commits, `e2ef225` → `d339477`) intégrée le 2026-09-27 (`14f2408`) ; clos |
| D — documents | `session_01VDbuTkErgLeV7o2RYRo7GQ` | `claude/chantier-d-documents` | relances intégrées (`f1b790d`) ; clos pour cette vague |
| E — risques et budget | `session_01SPjCdKvM9NuAHk4y9qwkM8` | `claude/chantier-e-risques-budget` | intégré le 2026-09-26 ; relance 2 (`9b3c804`) intégrée le 2026-09-27 (`e64cd5b`) ; clos |
| F — portefeuille | `session_0174ajFbPeCozgKbKr8p3Zgm` | `claude/chantier-f-portefeuille` | intégré le 2026-09-26 ; relance (6 commits, `fb86179` → `27ee8a4`) intégrée le 2026-09-27 (`2715b19`, conflit résolu) ; clos |
| G — Studio 2 | `session_01EH1Lst7xDfpzM5mu6YJLm1` | `claude/chantier-g-studio-2` | mission 1 intégrée (`89561c8`), close ; mission 2 (EC-39) intégrée `66c9be8` le 2026-09-29, relance 1 intégrée (`28e79a7`), relance 2 |
| H — import | `session_01X5Y37pc8Cgf8nDRpad6wmc` | `claude/chantier-h-import` | intégré (jusqu'à `9ca0b14`) ; clos pour cette vague |
| CTRL — contrôle des chevauchements | `session_01BSSctPtZnNSbC9rsWRW8X1` | `claude/youthful-brown-6f5hvz` | intégré (`11e8e3a`) ; clos ; registre et procédure adoptés par la coordination |
| I — extensions | `session_01ANMFnwm1563gqy1ZdHoxgW` | `claude/chantier-i-extensions` | lancé le 2026-09-27 à 02:40:00Z (vague 6) |
| J — connecteurs | `session_01TmewG1KrtoHLBsLMRLpV79` | `claude/chantier-j-connecteurs` | lancé le 2026-09-27 à 02:40:01Z (vague 6) |
| K — collaboration | `session_01TsxmU9TyRUTBy3aQdZaDYk` | `claude/chantier-k-collaboration` | lancé le 2026-09-28 à 07:47:47Z (moment A du 2026-09-28, base `ecc747c`) ; missions 1 et 2 intégrées ; mission 3 lancée (LIV-20260929-0850-K, partielle), points 1 à 4 débloqués (LIV-20260929-1120-K) |
| L — formats | `session_01WV9zLd5KwnconcqgEiE3gR` | `claude/chantier-l-formats` | lancé le 2026-09-28 à 07:47:59Z (moment A du 2026-09-28, base `ecc747c`) ; missions 1 et 2 intégrées ; mission 3 intégrée le 2026-09-29 (`01a9ed1`, sous réserves), relance 1 |
| M — fournisseurs | `session_015EgUvDUdQDKJrC8snxCeFb` | `claude/chantier-m-fournisseurs` | lancé le 2026-09-28 à 07:48:12Z (moment A du 2026-09-28, base `ecc747c`) ; missions 1 et 2 intégrées ; mission 3 lancée (LIV-20260929-0830-M), points 1 et 2 débloqués (LIV-20260929-0850-M), point 7 débloqué (LIV-20260929-1031-M) ; évaluation Windows de la transcription locale (précision R-34, LIV-20260929-1205-M) |
| N — extensions à code | `session_01PxEk2xhamsWWerisv9LeeM` | `claude/chantier-n-extensions-code` | lancé le 2026-09-28 à 07:48:24Z (moment A du 2026-09-28, base `ecc747c`) ; missions 1 et 2 intégrées ; mission 3 lancée (LIV-20260929-0830-N), point 4 débloqué (LIV-20260929-1135-N) |
| U — ergonomie | `session_01WbM7LBBHw2vnKr7Ap5gqPh` | `claude/chantier-u-ergonomie` | lancé le 2026-10-05 à 10:42:47Z (moment A du 2026-10-05, base `4b34514`, LIV-20261005-LANCE-U) |
| MANDAT-AUTONOMIE vague 4 — doc-g | `session_01FeHsbkkuZ21Kxfohxa6spj` | `claude/mandat-doc-g` | lancée le 2026-12-07 à 23:04:08Z depuis `d8e89efb9` (LIV-20261207-LANCE-V4) |
| MANDAT-AUTONOMIE vague 4 — j2b | `session_01FeHsbj9R6MvNMipAfWTmLA` | `claude/mandat-j2b` | lancée le 2026-12-07 à 23:04:11Z depuis `d8e89efb9` (LIV-20261207-LANCE-V4) |
| MANDAT-AUTONOMIE vague 4 — l3-5 | `session_01FeHsbh2wrCRsyXpuJGQdf2` | `claude/mandat-l3-5` | lancée le 2026-12-07 à 23:04:13Z depuis `d8e89efb9` (LIV-20261207-LANCE-V4) |
| MANDAT-AUTONOMIE vague 4 — j3b | `session_01FeHsbhCfFDWMXu2nwFJTiV` | `claude/mandat-j3b` | lancée le 2026-12-07 à 23:04:15Z depuis `d8e89efb9` (LIV-20261207-LANCE-V4) |
| MANDAT-AUTONOMIE — v4-suites | `session_01FeHsbk7yYvD62a5ioBeq7U` | `claude/mandat-v4-suites` | lancée le 2026-12-08 à 08:56:47Z depuis `3a7b9a391` (LIV-20261208-LANCE-V4-SUITES) |
| MANDAT-AUTONOMIE vague 5 — l4-5 | `session_01FeHsbjSp6Z6X9Y1p2eXXD7` | `claude/mandat-l4-5` | lancée le 2026-12-08 à 11:59:48Z depuis `beda3dcb8` (LIV-20261208-LANCE-V5) |
| MANDAT-AUTONOMIE vague 5 — l4-4b | `session_01FeHsbjv8fCa5BgUSSJ3iG2` | `claude/mandat-l4-4b` | lancée le 2026-12-08 à 11:59:51Z depuis `beda3dcb8` (LIV-20261208-LANCE-V5) |
| MANDAT-AUTONOMIE vague 5 — l3-5b | `session_01FeHsbguimXNEHJo9q6q2i9` | `claude/mandat-l3-5b` | lancée le 2026-12-08 à 11:59:53Z depuis `beda3dcb8` (LIV-20261208-LANCE-V5) |
| MANDAT-AUTONOMIE vague 5 — l3-5c | `session_01FeHsbm2m3wVg8oHiPhw5tq` | `claude/mandat-l3-5c` | lancée le 2026-12-08 à 11:59:55Z depuis `beda3dcb8` (LIV-20261208-LANCE-V5) |
| MANDAT-AUTONOMIE (D-293) — l3-6 | `session_01FeHsbhT89cmn5WjUdjJLj1` | `claude/mandat-l3-6` | lancée le 2026-12-08 à 13:15:44Z depuis `288c79ef5` (LIV-20261208-LANCE-D293) ; relance 1 le 2026-12-08 à 15:05:29Z (LIV-20261208-D293-RELANCE1) |
| MANDAT-AUTONOMIE (D-293) — ch-rd | `session_01FeHsbiq1ZGrfJxSj3ethqi` | `claude/mandat-ch-rd` | lancée le 2026-12-08 à 13:15:46Z depuis `288c79ef5` (LIV-20261208-LANCE-D293) ; relance 1 le 2026-12-08 à 15:00:37Z (LIV-20261208-D293-RELANCE1) |
| MANDAT-AUTONOMIE (D-294) — ch-rd-m | `session_01FeHsbhcMWyUMSFHszUVCRg` | `claude/mandat-ch-rd-m` | lancée le 2026-12-08 à 17:11:55Z depuis `7238df1be` (LIV-20261208-LANCE-D294) ; relance 1 le 2026-12-08 à 22:54:49Z (LIV-20261208-CHRDM-RELANCE1) ; intégrée et vérifiée le 2026-12-09 (LIV-20261209-CHRDM-INTEG) |
| MANDAT-AUTONOMIE (défaut) — id-mono | `session_01FeHsbigvPBRKu8X8GBLU78` | `claude/mandat-id-mono` | lancée le 2026-12-08 à 17:12:56Z depuis `cb2e0d41d` (LIV-20261208-LANCE-D294) |
| MANDAT-AUTONOMIE (vague 6) — x-b1 | `session_01FeHsbj9u7LKtnwLKNdiEJu` | `claude/mandat-x-b1` | lancée le 2026-12-09 à 06:46:59Z depuis `71988ef78` (CH-344 ; LIV-20261209-LANCE-V6) ; relance 1 le 2026-12-09 à 08:30:16Z (LIV-20261209-V6-RELANCES) ; intégrée et vérifiée le 2026-12-09 (LIV-20261209-V6-INTEG) |
| MANDAT-AUTONOMIE (vague 6) — r1-sources | `session_01FeHsbhE8JwRUGKWTVwy47Z` | `claude/mandat-r1-sources` | lancée le 2026-12-09 à 06:47:01Z depuis `71988ef78` (CH-345 ; LIV-20261209-LANCE-V6) ; relance 1 le 2026-12-09 à 08:35:52Z (LIV-20261209-V6-RELANCES) ; intégrée et vérifiée le 2026-12-09 (LIV-20261209-V6-INTEG) |
| MANDAT-AUTONOMIE (vague 6) — r1-regen | `session_01FeHsbgwCKEehL7N9st51r4` | `claude/mandat-r1-regen` | lancée le 2026-12-09 à 06:47:03Z depuis `71988ef78` (CH-346 ; LIV-20261209-LANCE-V6) ; relance 1 le 2026-12-09 vers 08:36Z (LIV-20261209-V6-RELANCES) ; intégrée et vérifiée le 2026-12-09 (LIV-20261209-V6-INTEG) |
| MANDAT-AUTONOMIE (vague 6) — r1-public | `session_01FeHsbiimkz81zXZkbRd1tH` | `claude/mandat-r1-public` | lancée le 2026-12-09 à 06:47:06Z depuis `71988ef78` (CH-347 ; LIV-20261209-LANCE-V6) ; relance 1 le 2026-12-09 à 08:32:04Z (LIV-20261209-V6-RELANCES) ; intégrée et vérifiée le 2026-12-09 (LIV-20261209-V6-INTEG) |
| MANDAT-AUTONOMIE (vague 6) — s05 | `session_01FeHsbkg1cy14SPXDHE6YSr` | `claude/mandat-s05` | lancée le 2026-12-09 à 06:47:08Z depuis `71988ef78` (CH-348 ; LIV-20261209-LANCE-V6) ; intégrée et vérifiée le 2026-12-09 (LIV-20261209-V6-INTEG) |
| MANDAT-AUTONOMIE (vague 6) — s24a | `session_01FeHsbj7ZDms76ofrDmeoad` | `claude/mandat-s24a` | lancée le 2026-12-09 à 06:47:10Z depuis `71988ef78` (CH-349 ; LIV-20261209-LANCE-V6) ; intégrée et vérifiée le 2026-12-09 (LIV-20261209-V6-INTEG) |
| MANDAT-AUTONOMIE (vague 7) — s36a1 | `session_01FeHsbm2d7wcKjrH9hPVe6w` | `claude/mandat-s36a1` | lancée le 2026-12-09 à 12:23:11Z depuis `1362d06fb` (CH-350 ; LIV-20261209-LANCE-V7) ; relance 1 le 2026-12-09 à 13:26:29Z (LIV-20261209-V7-RELANCES) ; intégrée et vérifiée le 2026-12-09 (LIV-20261209-V7-INTEG) |
| MANDAT-AUTONOMIE (vague 7) — j4a | `session_01FeHsbhvWg3diTZ1oCj6LrJ` | `claude/mandat-j4a` | lancée le 2026-12-09 à 12:23:13Z depuis `1362d06fb` (CH-351 ; LIV-20261209-LANCE-V7) ; relance 1 le 2026-12-09 à 13:26:30Z (LIV-20261209-V7-RELANCES) ; intégrée et vérifiée le 2026-12-09 (LIV-20261209-V7-INTEG) |
| MANDAT-AUTONOMIE (vague 7) — studio-suites | `session_01FeHsbi6xivnSJxwAK6WeeV` | `claude/mandat-studio-suites` | lancée le 2026-12-09 à 12:23:15Z depuis `1362d06fb` (CH-352 ; LIV-20261209-LANCE-V7) ; relance 1 le 2026-12-09 à 13:26:32Z (LIV-20261209-V7-RELANCES) ; intégrée et vérifiée le 2026-12-09 (LIV-20261209-V7-INTEG) |
| MANDAT-AUTONOMIE (vague 7) — r2-seance | `session_01FeHsbmVqE7yTv3hxXC3iUd` | `claude/mandat-r2-seance` | lancée le 2026-12-09 à 12:23:18Z depuis `1362d06fb` (CH-353 ; LIV-20261209-LANCE-V7) ; relance 1 le 2026-12-09 à 13:26:34Z (LIV-20261209-V7-RELANCES) ; intégrée et vérifiée le 2026-12-09 (LIV-20261209-V7-INTEG) |
| MANDAT-AUTONOMIE (vague 7) — r3-micro | `session_01FeHsbiv2BrLyHsNwW3QW3z` | `claude/mandat-r3-micro` | lancée le 2026-12-09 à 12:23:20Z depuis `1362d06fb` (CH-354 ; LIV-20261209-LANCE-V7) ; relance 1 le 2026-12-09 à 13:23:41Z (LIV-20261209-V7-RELANCES) ; intégrée et vérifiée le 2026-12-09 (LIV-20261209-V7-INTEG) |
| MANDAT-AUTONOMIE (vague 7 bis) — j4b | `session_01FeHsbjmxHSXUcZHQZR9y3p` | `claude/mandat-j4b` | lancée le 2026-12-09 à 16:11:50Z depuis `559b783e3` (CH-355 ; LIV-20261209-LANCE-V7B) ; relance 1 le 2026-12-09 à 18:03:12Z (LIV-20261209-V7B-RELANCES) ; relance 2 le 2026-12-09 à 19:25:29Z (LIV-20261209-V7B-RELANCES2) ; intégrée et vérifiée le 2026-12-09 (LIV-20261209-V7B-INTEG) |
| MANDAT-AUTONOMIE (vague 7 bis) — decision-motif | `session_01FeHsbiQ1egd39Cam1jZC35` | `claude/mandat-decision-motif` | lancée le 2026-12-09 à 16:11:53Z depuis `559b783e3` (CH-356 ; LIV-20261209-LANCE-V7B) ; relance 1 le 2026-12-09 à 18:03:14Z (LIV-20261209-V7B-RELANCES) ; intégrée et vérifiée le 2026-12-09 (LIV-20261209-V7B-INTEG) |
| MANDAT-AUTONOMIE (vague 7 bis) — r2-source | `session_01FeHsbjcsLtZKkMTk6N2FKv` | `claude/mandat-r2-source` | lancée le 2026-12-09 à 16:11:55Z depuis `559b783e3` (CH-357 ; LIV-20261209-LANCE-V7B) ; relance 1 le 2026-12-09 à 18:03:15Z (LIV-20261209-V7B-RELANCES) ; relance 2 le 2026-12-09 à 19:25:31Z (LIV-20261209-V7B-RELANCES2) ; intégrée et vérifiée le 2026-12-09 (LIV-20261209-V7B-INTEG) |
| MANDAT-AUTONOMIE (vague 7 bis) — r3-avant | `session_01FeHsbkRgf7YhPCV8RqkkpZ` | `claude/mandat-r3-avant` | lancée le 2026-12-09 à 16:11:58Z depuis `559b783e3` (CH-358 ; LIV-20261209-LANCE-V7B) ; relance 1 le 2026-12-09 à 18:03:17Z (LIV-20261209-V7B-RELANCES) ; relance 2 le 2026-12-09 à 19:25:32Z (LIV-20261209-V7B-RELANCES2) ; intégrée et vérifiée le 2026-12-09 (LIV-20261209-V7B-INTEG) |
| MANDAT-AUTONOMIE (vague 7 bis) — s36a2 | `session_01FeHsbi3FjApjLeLqDsVyZr` | `claude/mandat-s36a2` | lancée le 2026-12-09 à 16:12:00Z depuis `559b783e3` (CH-359 ; LIV-20261209-LANCE-V7B) ; relance 1 le 2026-12-09 à 18:03:18Z (LIV-20261209-V7B-RELANCES) ; relance 2 le 2026-12-09 à 19:25:34Z (LIV-20261209-V7B-RELANCES2) ; intégrée et vérifiée le 2026-12-09 (LIV-20261209-V7B-INTEG) |
| MANDAT-AUTONOMIE (vague 7 bis) — anon-intervenants | `session_01FeHsbi1xqNgyyCHYYTxjrF` | `claude/mandat-anon-intervenants` | lancée le 2026-12-09 à 16:12:03Z depuis `559b783e3` (CH-360 ; LIV-20261209-LANCE-V7B) ; relance 1 le 2026-12-09 à 18:03:20Z (LIV-20261209-V7B-RELANCES) ; relance 2 le 2026-12-09 à 19:25:35Z (LIV-20261209-V7B-RELANCES2) ; intégrée et vérifiée le 2026-12-09 (LIV-20261209-V7B-INTEG) |
| MANDAT-AUTONOMIE (vague 8) — anon-v2 | `session_01FeHsbku2UC8yjHitZaK3Kz` | `claude/mandat-anon-v2` | lancée le 2026-12-10 à 09:39:14Z depuis `5e40bbc29` (CH-362 ; LIV-20261210-LANCE-V8) ; relance 1 le 2026-12-10 à 11:16:21Z (LIV-20261210-V8-RELANCES) ; relance 2 le 2026-12-10 à 12:20:22Z (LIV-20261210-V8-RELANCES2) ; intégrée et vérifiée le 2026-12-10 (LIV-20261210-V8-INTEG) |
| MANDAT-AUTONOMIE (vague 8) — kanban-focus | `session_01FeHsbkxsPWcbPs9DmTXibU` | `claude/mandat-kanban-focus` | lancée le 2026-12-10 à 09:39:16Z depuis `5e40bbc29` (CH-363 ; LIV-20261210-LANCE-V8) ; relance 1 le 2026-12-10 à 11:16:23Z (LIV-20261210-V8-RELANCES) ; relance 2 le 2026-12-10 à 12:20:20Z (LIV-20261210-V8-RELANCES2) ; intégrée et vérifiée le 2026-12-10 (LIV-20261210-V8-INTEG) |
| MANDAT-AUTONOMIE (vague 8) — jalons-suites | `session_01FeHsbmA46Haew8ZGRN9FUo` | `claude/mandat-jalons-suites` | lancée le 2026-12-10 à 09:39:19Z depuis `5e40bbc29` (CH-364 ; LIV-20261210-LANCE-V8) ; relance 1 le 2026-12-10 à 11:16:24Z (LIV-20261210-V8-RELANCES) ; relance 2 le 2026-12-10 à 12:20:19Z (LIV-20261210-V8-RELANCES2) ; relance 3 le 2026-12-10 à 13:17:17Z (LIV-20261210-V8-RELANCES3) ; intégrée et vérifiée le 2026-12-10 (LIV-20261210-V8-INTEG) |
| MANDAT-AUTONOMIE (vague 8) — doc-i | `session_01FeHsbhy1jmTYKPv99v13kH` | `claude/mandat-doc-i` | lancée le 2026-12-10 à 09:39:21Z depuis `5e40bbc29` (CH-365 ; LIV-20261210-LANCE-V8) ; relance 1 le 2026-12-10 à 11:16:26Z (LIV-20261210-V8-RELANCES) ; relance 2 le 2026-12-10 à 12:20:12Z (LIV-20261210-V8-RELANCES2) ; relance 3 le 2026-12-10 à 13:17:12Z (LIV-20261210-V8-RELANCES3) ; intégrée et vérifiée le 2026-12-10 (LIV-20261210-V8-INTEG) |
| MANDAT-AUTONOMIE (vague 8) — suites-libelles | `session_01FeHsbjD3cjQLRP1YL7QcDT` | `claude/mandat-suites-libelles` | lancée le 2026-12-10 à 09:39:23Z depuis `5e40bbc29` (CH-366 ; LIV-20261210-LANCE-V8) ; relance 1 le 2026-12-10 à 11:16:27Z (LIV-20261210-V8-RELANCES) ; relance 2 le 2026-12-10 à 12:20:17Z (LIV-20261210-V8-RELANCES2) ; relance 3 le 2026-12-10 à 13:17:14Z (LIV-20261210-V8-RELANCES3) ; intégrée et vérifiée le 2026-12-10 (LIV-20261210-V8-INTEG) |
| MANDAT-AUTONOMIE (vague 8) — s21-options | `session_01FeHsbhy8CBxeB6fuVXpiji` | `claude/mandat-s21-options` | lancée le 2026-12-10 à 09:39:26Z depuis `5e40bbc29` (CH-367 ; LIV-20261210-LANCE-V8) ; relance 1 le 2026-12-10 à 11:16:29Z (LIV-20261210-V8-RELANCES) ; relance 2 le 2026-12-10 à 12:20:14Z (LIV-20261210-V8-RELANCES2) ; relance 3 le 2026-12-10 à 13:17:16Z (LIV-20261210-V8-RELANCES3) ; intégrée et vérifiée le 2026-12-10 (LIV-20261210-V8-INTEG) |
| MANDAT-AUTONOMIE (vague 8) — seance-points | `session_01FeHsbjdKNiB1TVcuGqu18G` | `claude/mandat-seance-points` | lancée le 2026-12-10 à 09:39:28Z depuis `5e40bbc29` (CH-368 ; LIV-20261210-LANCE-V8) ; relance 1 le 2026-12-10 à 11:16:30Z (LIV-20261210-V8-RELANCES) ; relance 2 le 2026-12-10 à 12:20:16Z (LIV-20261210-V8-RELANCES2) ; intégrée et vérifiée le 2026-12-10 (LIV-20261210-V8-INTEG) |
| MANDAT-AUTONOMIE (vague 9) — r1-panne | fil `cmsg_01CL3Qm4RYZzsGznP7qY8VyjTvUbLo2qnhPQnvM5n3QaeW` | `claude/project-thread-y4w5yv` | lancée le 2026-12-10 (CH-369 ; LIV-20261211-V9-INTEG) ; relue (moment C), relance 1 au besoin ; intégrée à `e95b72b51` et vérifiée le 2026-12-11 (LIV-20261211-V9-INTEG) |
| MANDAT-AUTONOMIE (vague 9) — rd-4g | fil `cmsg_01CL3Qm4RYZzsGznP7qY8VyjWSjtWf99XibNU5CdpjZ88r` | `claude/project-thread-2t9h9g` | lancée le 2026-12-10 (CH-370 ; LIV-20261211-V9-INTEG) ; relue (moment C), relance 1 au besoin ; intégrée à `45d54984b` et vérifiée le 2026-12-11 (LIV-20261211-V9-INTEG) |
| MANDAT-AUTONOMIE (vague 9) — ti-invitation | fil `cmsg_01CL3Qm4RYZzsGznP7qY8Vyj4Lm1TE5XHuqBNKx37MHVDk` | `claude/project-thread-70wm3z` | lancée le 2026-12-10 (CH-371 ; LIV-20261211-V9-INTEG) ; relue (moment C), relance 1 au besoin ; intégrée à `d103eac98` et vérifiée le 2026-12-11 (LIV-20261211-V9-INTEG) |
| MANDAT-AUTONOMIE (vague 9) — doc-f | fil `cmsg_01CL3Qm4RYZzsGznP7qY8VyjAgpxf1eeqoTnRx6CMNbaZJ` | `claude/project-thread-83cc0d` | lancée le 2026-12-10 (CH-372 ; LIV-20261211-V9-INTEG) ; relue (moment C), relance 1 au besoin ; intégrée à `a02cf6b47` et vérifiée le 2026-12-11 (LIV-20261211-V9-INTEG) |
| MANDAT-AUTONOMIE (vague 9) — deck-doc-g | fil `cmsg_01CL3Qm4RYZzsGznP7qY8Vyj17EFGiBCcyU7fnDQ6zKgNP` | `claude/project-thread-blki01` | lancée le 2026-12-10 (CH-373 ; LIV-20261211-V9-INTEG) ; relue (moment C), relance 1 au besoin ; intégrée à `05440a8e2` et vérifiée le 2026-12-11 (LIV-20261211-V9-INTEG) |
| MANDAT-AUTONOMIE (vague 9) — x-e | fil `cmsg_01CL3Qm4RYZzsGznP7qY8VyjXmzrzHKeWmjPtRq3UjPmUb` | `claude/project-thread-qc1eyj` | lancée le 2026-12-10 (CH-374 ; LIV-20261211-V9-INTEG) ; relue (moment C), relance 1 au besoin ; intégrée à `8a2608153` et vérifiée le 2026-12-11 (LIV-20261211-V9-INTEG) |
| MANDAT-AUTONOMIE (vague 9) — x-b4 | fil `cmsg_01CL3Qm4RYZzsGznP7qY8VyjN3gFefxqurxLYi2MvLHmdb` | `claude/project-thread-fejf7f` | lancée le 2026-12-10 (CH-375 ; LIV-20261211-V9-INTEG) ; relue (moment C), relance 1 au besoin ; intégrée à `a8fca203f` et vérifiée le 2026-12-11 (LIV-20261211-V9-INTEG) |
| MANDAT-AUTONOMIE (vague 9) — atelier | fil `cmsg_01CL3Qm4RYZzsGznP7qY8VyjEuVgt9138QX5ctdN2y3jCB` | `claude/project-thread-3bjywz` | lancée le 2026-12-10 (CH-376 ; LIV-20261211-V9-INTEG) ; relue (moment C), relance 1 au besoin ; intégrée à `e87b1b15d` et vérifiée le 2026-12-11 (LIV-20261211-V9-INTEG) |
| MANDAT-AUTONOMIE (vague 9) — atelier-exigence | fil `cmsg_01CL3Qm4RYZzsGznP7qY8VyjMMX7UVgs1NXviMjFKL2WAe` | `claude/project-thread-3bjywz` | lancée le 2026-12-10 (CH-377 ; LIV-20261211-V9-INTEG) ; relue (moment C), relance 1 au besoin ; intégrée à `1e3d0824f` et vérifiée le 2026-12-11 (LIV-20261211-V9-INTEG) |
| MANDAT-AUTONOMIE (vague 9) — word-langue | fil `cmsg_01CL3Qm4RYZzsGznP7qY8Vyj1e1sDNsdzuitQrqaEP9uqC` | `claude/project-thread-fz3eci` | lancée le 2026-12-10 (CH-378 ; LIV-20261211-V9-INTEG) ; relue (moment C), relance 1 au besoin ; intégrée à `5734c0fa9` et vérifiée le 2026-12-11 (LIV-20261211-V9-INTEG) |
| MANDAT-AUTONOMIE (vague 10) — x-t-essais | `session_01FeHsbi3Xrb9SP4GAFMxuu9` | `claude/project-thread-m7tm5d` | lancée le 2026-12-11 depuis `d72e199c8` (CH-379) ; relue (moment C), relance 1 ; intégrée à `b9751b323` le 2026-12-11 (LIV-20261211-V10-INTEG) |
| MANDAT-AUTONOMIE (vague 10) — s06-versions | `session_01FeHsbkRfBMo7ein6XzwL8t` | `claude/project-thread-krntdn` | lancée le 2026-12-11 depuis `d72e199c8` (CH-380) ; relue (moment C), relance 1 ; intégrée à `a6b87ca9d` le 2026-12-11 (LIV-20261211-V10-INTEG) |
| MANDAT-AUTONOMIE (vague 10) — doc-h2 | `session_01FeHsbj3oVo1spehG2j8PUs` | `claude/project-thread-osrnjt` | lancée le 2026-12-11 depuis `d72e199c8` (CH-381) ; relue (moment C), relance 1 ; intégrée à `e3eb7fc90` le 2026-12-11 (LIV-20261211-V10-INTEG) |
| MANDAT-AUTONOMIE (vague 10) — rd-0e | `session_01FeHsbmbpt6y6YFFWWVmHPP` | `claude/project-thread-ghf06e` | lancée le 2026-12-11 depuis `d72e199c8` (CH-382) ; relue (moment C), relance 1 ; intégrée à `4b50e8bb3` le 2026-12-11 (LIV-20261211-V10-INTEG) |
| MANDAT-AUTONOMIE (vague 10) — envois | `session_01FeHsbimUEMGFjZoFCqHA4V` | `claude/project-thread-uevsfu` | lancée le 2026-12-11 depuis `d72e199c8` (CH-383) ; relue (moment C), relance 1 ; intégrée à `419fb06dd` le 2026-12-11 (LIV-20261211-V10-INTEG) |
| MANDAT-AUTONOMIE (vague 10) — b3-notes | `session_01FeHsbmBgKumqWnTDZBBPvD` | `claude/project-thread-c8grhg` | lancée le 2026-12-11 depuis `d72e199c8` (CH-384) ; relue (moment C), relance 1 ; intégrée à `25c911324` le 2026-12-11 (LIV-20261211-V10-INTEG) |
| MANDAT-AUTONOMIE (vague 11) — heures | `session_01FeHsbjjf8AG8R7NmcJFaXk` | `claude/project-thread-56i6ke` | lancée le 2026-12-11 depuis `b5ab4550c` (CH-385) ; relue (moment C), relance 1 ; intégrée à `64b3472d0` le 2026-12-11 (LIV-20261211-V11-INTEG) |
| MANDAT-AUTONOMIE (vague 11) — r4-propositions | `session_01FeHsbjdNbsNx71eQjVDQPv` | `claude/project-thread-jkzuj4` | lancée le 2026-12-11 depuis `b5ab4550c` (CH-386) ; relue (moment C), relance 1 ; intégrée à `887f78ff5` le 2026-12-11 (LIV-20261211-V11-INTEG) |
| MANDAT-AUTONOMIE (vague 11) — b3-editeur | `session_01FeHsbj2qx6ygdy1jdg8mE4` | `claude/project-thread-2r2p7g` | lancée le 2026-12-11 depuis `b5ab4550c` (CH-387) ; relue (moment C), relance 1 ; intégrée à `4f9dd03f7` le 2026-12-11 (LIV-20261211-V11-INTEG) |
| MANDAT-AUTONOMIE (vague 11) — x-c-connecteurs | `session_01FeHsbmf37HkNuHmytqE8ZF` | `claude/project-thread-6v1kj0` | lancée le 2026-12-11 depuis `b5ab4550c` (CH-388) ; relue (moment C), relance 1 ; intégrée à `e38bda244` le 2026-12-11 (LIV-20261211-V11-INTEG) |
| MANDAT-AUTONOMIE (vague 11) — natif-vues | `session_01FeHsbjqkyhugFXweiVefYq` | `claude/project-thread-gr6pwg` | lancée le 2026-12-11 depuis `b5ab4550c` (CH-389) ; relue (moment C), relance 1 ; intégrée à `835fc598c` le 2026-12-11 (LIV-20261211-V11-INTEG) |
| MANDAT-AUTONOMIE (vague 11) — jalon-ferme | `session_01FeHsbhmHJMn1xj9D7hts8M` | `claude/project-thread-x4yxv7` | lancée le 2026-12-11 depuis `b5ab4550c` (CH-390) ; relue (moment C), relance 1 ; intégrée à `06d686fc7` le 2026-12-11 (LIV-20261211-V11-INTEG) |
| MANDAT-AUTONOMIE (vague 11) — tablettes-e2e | `session_01FeHsbhA4V12onfWZEpFZfV` | `claude/project-thread-kqrw8g` | lancée le 2026-12-11 depuis `910f1b2fd` (CH-391) ; relue (moment C), relance 1 ; intégrée à `bc01bfc75` le 2026-12-11 (LIV-20261211-V11-INTEG) |

## Registre

### LIV-20260926-2140-A, -B, -C — Messages initiaux des chantiers A, B et C
- Mécanisme : `create_session` avec message initial (texte dans l'historique de la session de coordination).
- Preuve : sessions créées à 21:40:00Z (A), 21:40:15Z (B) et 21:40:32Z (C). Chaque chantier a remis son compte rendu
  dans sa fiche, et ce travail a été intégré : A et C avant `6d2b0ad` (22:07Z), B avant `6bb9d34` (22:10Z).
- Résultat : livrées.

### LIV-20260926-2213-D, -E — Messages initiaux des chantiers D et E
- Mécanisme : `create_session` avec message initial.
- Preuve : sessions créées à 22:13:56Z (D) et 22:13:58Z (E). Comptes rendus intégrés : E avant `16e2524` (22:39Z),
  D avant `9f2ee02` (23:10Z).
- Résultat : livrées.

### LIV-20260926-2301-F — Message initial du chantier F
- Mécanisme : `create_session` avec message initial.
- Preuve : session créée à 23:01:32Z ; compte rendu intégré avant `f2a9c51` (23:27Z).
- Résultat : livrée.

### LIV-20260926-2328-G et LIV-20260926-2332-H — Messages initiaux des chantiers G et H
- Mécanisme : `create_session` avec message initial.
- Preuve : sessions créées à 23:28:19Z (G) et 23:32:10Z (H). Commits ultérieurs sur leurs branches : G `5039a09`,
  H `1a56150`.
- Résultat : livrées.

### LIV-20260926-2347-G — Changement de périmètre du chantier G (formules et formulaires)
- Expéditeur : coordination. Destinataire : `session_01EH1Lst7xDfpzM5mu6YJLm1`, branche `claude/chantier-g-studio-2`.
- Contexte : chevauchement B/G signalé par le propriétaire (2026-09-26T23:39Z). La session G a été interrompue au
  préalable (`interrupt_session`, 23:42:56Z) pour éviter deux implémentations concurrentes.
- Message exact : « Message de la coordination (branche claude/cool-curie-c6snmd) — changement de périmètre du
  chantier G, à appliquer avant de continuer. … » (quatre points : formules de B retenues, `form-layout.ts` de la
  coordination fait foi, travaux restants (a) à (d), procédure de fusion). Texte intégral dans le compte rendu de G
  (`docs/chantiers/G-studio-2.md` sur sa branche, « Changement de périmètre ») et dans l'historique de la session de
  coordination.
- Déclencheur : `trig_013DJFwZ3SKkk3r7WSdL2XK6` (supprimé après usage).
- Preuve : `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`, `fired_at = 2026-09-26T23:47:04.811Z`,
  `session_id = cse_01EH1Lst7xDfpzM5mu6YJLm1`.
- Résultat : **livrée**. Application constatée : commit G `21dc934` (23:49Z), fusion de la coordination, formules
  confiées à l'éditeur de B.

### LIV-20260926-2355-H — Méthodes fournies ramenées (information)
- Expéditeur : coordination. Destinataire : `session_01X5Y37pc8Cgf8nDRpad6wmc`, branche `claude/chantier-h-import`.
- Message exact : « Information de la coordination (branche claude/cool-curie-c6snmd, commit 63c344c), à prendre en
  compte sans interrompre ton périmètre (UC-06 Import, fiche H-import.md inchangée) : … » Il indique :
  - versions courantes `builtin.simple` 1.3.0 et `builtin.phases` 1.0.0 ;
  - méthodes d'exemple dans `tests/fixtures/example-methods.ts` ;
  - fusion de la coordination en fin de chantier ;
  - pas de seuils par défaut.
  Texte intégral dans l'historique de la session de coordination.
- Déclencheur : `trig_01QKfJd1FGiKfhamWCZu15J8` (supprimé après usage).
- Preuve : `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`, `fired_at = 2026-09-26T23:55:13.187Z`,
  `session_id = cse_01X5Y37pc8Cgf8nDRpad6wmc`.
- Résultat : **livrée**. Accusé de réception : non demandé à l'époque.

### LIV-20260927-D-R16 — Décision R-16 transmise au chantier D (test de livraison réelle)
- Expéditeur : coordination. Destinataire : `session_01VDbuTkErgLeV7o2RYRo7GQ`, branche `claude/chantier-d-documents`,
  session **active** (relancée par le propriétaire).
- Objet : décision R-16 (REP-20260927-0014-R-16). Le message indique qu'elle remplace la formulation précédente. Il
  demande d'adapter contrat, persistance, interface et tests, rappelle les règles, et demande un accusé de réception.
- Message exact : texte intégral ci-dessous.
- Déclencheur : `trig_01NRiFFMggso4JHiNqx5rTAY`, créé à 00:17:32Z, tiré, puis supprimé après lecture de la preuve.
- Preuve (`get_trigger`) : `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`,
  `fired_at = 2026-09-27T00:17:35.364767457Z`, `finished_at = 2026-09-27T00:17:35.376300Z`,
  `session_id = cse_01VDbuTkErgLeV7o2RYRo7GQ`, qui correspond bien à la session D.
- Résultat : **livrée**. Accusé de réception : **reçu** au journal de la fiche D à 00:29Z, confirmé par le message de D à la coordination (00:34:54Z, ci-dessous).
- Texte intégral envoyé :

> Message de la coordination (session session_01DicSTsgHcvBZyier39WbgU, branche claude/cool-curie-c6snmd) au chantier D — référence LIV-20260927-D-R16. Décision produit R-16, confirmée par le propriétaire le 2026-09-27 à 00:14 UTC. À intégrer à ton travail en cours.
>
> 1. Cette décision REMPLACE la formulation précédente du propriétaire (00:12 UTC), qu'il retire comme erreur de cadrage. Ignore toute référence à une méthode, un pack, une organisation ou un territoire précis. La décision concerne uniquement Project OS en général. N'écris aucun contexte métier particulier dans le code, les tests, la fiche ou ton compte rendu.
>
> 2. Décision R-16 (texte de référence) : « La bibliothèque doit permettre des modèles documentaires anonymisés et sans appartenance : un modèle générique existe sans être rattaché à une méthode, un pack, une organisation ni un projet ; il contient des champs neutres et aucune identité ou métadonnée identifiante par défaut. L'utilisateur peut le créer, importer, prévisualiser, copier, conserver, archiver, restaurer et réutiliser, puis l'associer ou le personnaliser volontairement plus tard. Aucun modèle utilisateur n'est retiré automatiquement quand un catalogue évolue. »
>
> 3. Demande du propriétaire : adapter contrat, persistance, interface et tests du module Documents. Constat de la coordination sur la base actuelle, à confirmer par ton audit : `TemplateSummary.methodKey` et `typeKey` sont obligatoires ; `documents.importTemplate` exige un rattachement ; il n'existe pas de copie de modèle ; la restauration d'un modèle archivé n'existe que par `documents.updateTemplate({ archived: false })` (à rendre visible dans l'interface si elle ne l'est pas) ; aucune propriété identifiante du fichier importé n'est retirée.
> (a) Contrat `documents.*` (`src/core/contracts/api/documents.ts`, qui t'est attribué) : modèle de bibliothèque sans rattachement ; association à une méthode et à un type, puis dissociation, par action volontaire ; copie ; archivage et restauration ; prévisualisation sans projet sur des valeurs neutres. Les ajouts restent compatibles avec les appels existants.
> (b) Persistance : migration additive `documents.0002_*`. Modèles, versions et documents existants conservés sans suppression ni conversion silencieuse ; les rattachements actuels restent valides.
> (c) Anonymat par défaut : à l'import d'un modèle, aucune identité ni métadonnée identifiante conservée par défaut (propriétés du fichier : auteur, dernier modificateur, société, gestionnaire, modèle d'origine…). L'écran dit ce qui a été retiré. La conservation doit être un choix explicite. Les emplacements et les champs proposés restent neutres.
> (d) Évolution d'un catalogue (nouvelle version de méthode, méthode dépréciée, pack remplacé) : aucun retrait automatique. Signaler le modèle comme obsolète ou remplacé au niveau du catalogue, avec restauration et personnalisation possibles.
> (e) Interface : bibliothèque de modèles (créer, importer, prévisualiser, copier, archiver, restaurer, réutiliser, associer, dissocier), avec filtre « sans rattachement ».
> (f) Tests : unitaires (anonymisation, copie, association), intégration (migration sur un espace existant, aucun modèle perdu, rattachements conservés), e2e sur Electron réel avec relance.
>
> 4. Règles : ne modifie pas les contrats du noyau (`src/core/contracts/method.ts`, `entities.ts`, `api/core.ts`). Si tu en as besoin, écris une question dans ta fiche, section « Demandes au coordinateur », au format de `docs/coordination/README.md` (publié sur la branche de coordination, à fusionner avant usage) : ID stable D-7, D-8…, statut « en attente d'une réponse », ta session et ta branche, commit, contexte, options, ce qui est bloqué, ce qui peut continuer. Pousse ta branche, puis poursuis ce qui ne dépend pas de la réponse. Branche claude/chantier-d-documents uniquement, pas de pull request. Fusionne origin/claude/cool-curie-c6snmd avant ton compte rendu final. Compte rendu final dans ta fiche avec preuves : npm run verify et npm run licenses.
>
> 5. Accusé de réception demandé : une ligne au journal de ta fiche, « LIV-20260927-D-R16 reçu », avec date et heure UTC.

### LIV-20260927-D-REP — Réponses au chantier D et demande H-3
- Expéditeur : coordination. Destinataire : `session_01VDbuTkErgLeV7o2RYRo7GQ`, branche `claude/chantier-d-documents`
  (session active, en attente de validations).
- Objet : réponses D-Q6, D-Q7, D-7 à D-10, D-Q11 à D-Q14 (`reponses/REP-20260927-0040-*`) ; transmission de la
  demande H-3 ; accusé de réception demandé.
- Déclencheur : `trig_01FuKiCpSFgT1mab7tdCj9bv`, créé à 00:36:24Z, tiré, puis supprimé.
- Preuve : `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`, `fired_at = 2026-09-27T00:36:28.705029983Z`,
  `session_id = cse_01VDbuTkErgLeV7o2RYRo7GQ`.
- Résultat : **livrée**. Accusé de réception : **reçu** (fiche D, 00:39Z ; message de D, 00:44:22Z). Application : relance 4 de D (`ef4fbad`, `52de9fd`).
- Texte intégral envoyé :

> Message de la coordination (session session_01DicSTsgHcvBZyier39WbgU, branche claude/cool-curie-c6snmd, commit 0f3e73a) au chantier D — référence LIV-20260927-D-REP. Réponses à tes questions ; rapports complets dans docs/coordination/reponses/REP-20260927-0040-<ID>.md.
>
> 1. D-7 et D-Q11 (décision du propriétaire, 2026-09-27 00:26 UTC) : le principe général « l'outil ne doit pas limiter l'utilisateur » et la possibilité de modèles documentaires anonymisés et sans appartenance sont CONFIRMÉS et inscrits au registre (R-16). Le propriétaire demande de retirer toute référence à une méthode, une organisation ou un territoire particulier des nouvelles consignes. Ne modifie pas CLAUDE.md, DECISIONS.md ni ANALYSE.md (documents du propriétaire). Dans ta fiche, retire les références de ce type de tes sections récentes, par exemple le « Rappel » à la fin du point 4 de la note de décision de la relance 1.
>
> 2. Choix techniques provisoires, révisables (classés ainsi par le propriétaire à 00:26 UTC) :
>    - D-Q12 : garder les trois modèles de la bibliothèque ;
>    - D-Q14 : garder la copie proposée pour changer l'association d'un modèle publié ;
>    - D-Q13 (choix de la coordination, réversible) : case d'anonymisation COCHÉE par défaut à l'import, notice listant ce qui sera retiré, possibilité de décocher ; seule la copie est anonymisée, jamais le fichier source.
>
> 3. D-Q6 : confirmé ; « version validée » = version en place au passage à un état de catégorie done. Affiche aussi le libellé de l'état de la méthode s'il n'y est pas.
>
> 4. D-Q7 : oui. Ajoute un encart « Documents à examiner » au tableau de bord par FeatureModule.cockpitCards (dans tes fichiers). Vues génériques : après l'écart EC-09 (coordination).
>
> 5. D-8 : retenue. La coordination ajoute au ProjectContext un indicateur « le module a des données pour ce projet » (écart EC-21) ; tu l'utiliseras dans isAvailable quand il sera publié. D-9 : retenue ; la coordination signalera dans le plan de migration un type qui perd un trait (EC-22). D-10 : fait par le chantier G, intégré dans la coordination (89561c8).
>
> 6. Demande H-3 du chantier H, transmise car tu es responsable du contrat documents.* : ajoute à documents.importFile un paramètre facultatif de provenance { kind: 'import', importId, sourceLabel }, additif, enregistré comme provenance du document importé. Test d'intégration.
>
> Travaux demandés : D-Q13 (valeur par défaut), D-Q6 (libellé de l'état si absent), D-Q7 (encart), H-3 (provenance). La coordination intègre dès maintenant ton commit 162ce8c ; pousse la suite sur ta branche, fusionne origin/claude/cool-curie-c6snmd (≥ 0f3e73a) avant ton compte rendu final, avec npm run verify et npm run licenses. Pas de pull request. Accusé de réception : ajoute « LIV-20260927-D-REP reçu », avec date et heure UTC, au journal de ta fiche.

### LIV-20260927-H-REP — Réponses au chantier H et protocole des questions
- Expéditeur : coordination. Destinataire : `session_01X5Y37pc8Cgf8nDRpad6wmc`, branche `claude/chantier-h-import`
  (session active).
- Objet : protocole des questions ; réponses H-1 à H-6 (`reponses/REP-20260927-0040-H-*`) ; accusé de réception demandé.
- Déclencheur : `trig_01UQYJ2RRsrFveHqDvXJexMv`, créé à 00:36:25Z, tiré, puis supprimé.
- Preuve : `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`, `fired_at = 2026-09-27T00:36:29.244204789Z`,
  `session_id = cse_01X5Y37pc8Cgf8nDRpad6wmc`.
- Résultat : **livrée**. Accusé de réception : **reçu** (fiche H, 00:36Z). Application : H-1 et H-5 (`fa20c1f`).
- Texte intégral envoyé :

> Message de la coordination (session session_01DicSTsgHcvBZyier39WbgU, branche claude/cool-curie-c6snmd, commit 0f3e73a) au chantier H — référence LIV-20260927-H-REP.
>
> Nouveau protocole des questions : docs/coordination/README.md.
> - Format de chaque question dans ta fiche : ID stable H-n ; statut exact « en attente d'une réponse » ; ta session et ta branche ; commit ; contexte ; options ; ce qui est bloqué ; ce qui peut continuer.
> - Réponses : docs/coordination/reponses/.
> - Accusé de réception : ligne au journal de ta fiche.
>
> Réponses à tes demandes (rapports complets : docs/coordination/reponses/REP-20260927-0040-H-<n>.md) :
> - H-1 : retenue. Rends l'onglet « Imports » permanent. Autorisation limitée : après fusion de origin/claude/cool-curie-c6snmd (≥ 0f3e73a), modifie la seule ligne 176 de tests/e2e/tranche1.spec.ts pour y ajouter « Imports » à sa place, en conservant « Dépendances », ajouté par la coordination (F-7).
> - H-2 : la coordination ajoute dans ses fichiers les libellés d'historique (« import », « Import », « annulation d'import ») ; ne modifie pas ces fichiers.
> - H-3 : transmise au chantier D, responsable du contrat documents.* : paramètre facultatif de provenance pour documents.importFile. Garde ta trace de lot en attendant ; n'écris pas dans les fichiers de D.
> - H-4 : retenue. La coordination ajoute côté service, hors API, une option facultative correlationId pour la mise à jour et la transition, et t'indiquera le commit. Garde import_rows en attendant.
> - H-5 : hypothèse retenue, réversible. La confirmation explicite de l'aperçu vaut acceptation humaine (règle 5 de CONTRACTS.md), à quatre conditions :
>   1. l'état visé est montré par ligne ;
>   2. une ligne qui arrive dans un état terminé d'un type de trait decision est signalée « décision importée comme prise » et demande une case de confirmation distincte ;
>   3. la provenance, le fichier, la ligne et l'auteur de la confirmation sont enregistrés ;
>   4. aucune condition de transition n'est contournée.
>   Qui peut confirmer un import relève des droits (R-03, décision du propriétaire).
> - H-6 : la coordination met à jour CONTRACTS.md et ARCHITECTURE.md à ton intégration.
>
> Rappels : aucune référence à une méthode, une organisation ou un territoire particulier ; branche claude/chantier-h-import uniquement ; pas de pull request ; compte rendu final dans ta fiche avec npm run verify et npm run licenses. Accusé de réception : ajoute « LIV-20260927-H-REP reçu », avec date et heure UTC, au journal de ta fiche.

### Message reçu — D → coordination, 2026-09-27T00:34:54Z (réponse à LIV-20260927-D-R16)
- Mécanisme : déclencheur `trig_01SBPL6xpwbXsAWZ24GxowiC` (« D → Coordination : R-16 livré (498fbef) »), reçu dans la session de coordination. C'est la première livraison d'un chantier vers la coordination par ce mécanisme.
- Contenu :
  - accusé de réception de LIV-20260927-D-R16 ;
  - R-16 réalisé sur la branche D (`498fbef`) ;
  - preuves annoncées : 315 tests et 24 e2e, licences en règle ;
  - hypothèses provisoires notées H-D1 à H-D3 ;
  - questions D-7 à D-10 au format du protocole.
- Suite : la vérification de la coordination montre que `fbb894c` modifie la migration déjà livrée
  `documents.0002_bibliotheque` : intégration de `498fbef` bloquée, voir LIV-20260927-D-MIG.

### Message reçu — D → coordination, 2026-09-27T00:44:22Z (réponse à LIV-20260927-D-REP)
- Mécanisme : déclencheur `trig_01KA16UVvbydsC8qtPmYeTyj`, reçu dans la session de coordination.
- Contenu : accusé de LIV-20260927-D-REP (00:39Z) ; relance 4 (`52de9fd`) :
  - D-Q13 : case d'anonymisation cochée par défaut, et inspection préalable `documents.inspectFile` ;
  - D-Q6 : libellé de l'état validé ;
  - D-Q7 : encart « Documents à examiner » ;
  - H-3 : paramètre `origin` de `documents.importFile`.

  Preuves annoncées sur la branche D : 332 tests, 27 e2e, licences en règle.

### LIV-20260927-D-MIG — Migration déjà livrée modifiée (bloquant pour l'intégration de 498fbef)
- Expéditeur : coordination. Destinataire : `session_01VDbuTkErgLeV7o2RYRo7GQ`, branche `claude/chantier-d-documents`.
- Objet :
  - rétablir `documents.0002_bibliotheque` comme en `162ce8c` et ajouter `documents.0003_portee` (colonne `scope`),
    avec un test de migration depuis le schéma de `162ce8c` ;
  - renommer les hypothèses H-D1 à H-D3 en D-H1 à D-H3 ;
  - fusionner la coordination, vérifier, prévenir la coordination.
- Déclencheur : `trig_011YEdkq5ujkxjHudZ9vELyg`, créé à 00:44:39Z, tiré, puis supprimé.
- Preuve : `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`, `fired_at = 2026-09-27T00:44:42.568460797Z`,
  `session_id = cse_01VDbuTkErgLeV7o2RYRo7GQ`.
- Résultat : **livrée**. Application constatée : D a rétabli `documents.0002_bibliotheque` à l'identique et ajouté
  `documents.0003_portee` (`4633a51`, 00:45:35Z), avec tests de migration depuis le schéma livré. Accusé de réception :
  **reçu** (fiche D, 00:47Z ; message de D à la coordination, 00:48:11Z, `trig_01313AcF1iCgr1Ro75FKw6AC`). Hypothèses
  renommées D-H1 à D-H3. Texte intégral dans l'historique de la session de coordination. Contre-épreuve : le nouveau test
  `migrations-frozen` échoue avec la version `fbb894c` de la migration.

### LIV-20260927-H-INT — H intégré ; H-3 à brancher sur `origin`
- Expéditeur : coordination. Destinataire : `session_01X5Y37pc8Cgf8nDRpad6wmc`, branche `claude/chantier-h-import`.
- Objet : intégration de H (`fcf2b35`, 381 tests, 31 e2e) ; dernier travail H-3 (provenance `import` des documents
  importés par le paramètre `origin`) ; H-4 reste à la coordination ; accusé de réception demandé.
- Déclencheur : `trig_01Fx1AiCNfpWZ9JTVobefkc4`, tiré puis supprimé.
- Preuve : `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`, `fired_at = 2026-09-27T00:54:44.824708108Z`,
  `session_id = cse_01X5Y37pc8Cgf8nDRpad6wmc`.
- Résultat : **livrée**. Accusé de réception : **reçu** (fiche H ; message de H à la coordination, 00:58:45Z,
  `trig_01DcbFKhFEwAsrkH3Tyc6Umc`). Application : H-3 (`b9af48f`).

### LIV-20260927-D-INT — D intégré ; chantier clos pour cette vague
- Expéditeur : coordination. Destinataire : `session_01VDbuTkErgLeV7o2RYRo7GQ`, branche `claude/chantier-d-documents`.
- Objet : intégration des relances 3 et 4 (`f1b790d`) ; migration conforme ; aucune action demandée ; D-8 attend EC-21.
- Déclencheur : `trig_013ak4imEjzsveGPPtjLfZ7q`, tiré puis supprimé.
- Preuve : `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`, `fired_at = 2026-09-27T00:54:45.427233528Z`,
  `session_id = cse_01VDbuTkErgLeV7o2RYRo7GQ`.
- Résultat : **livrée**. Accusé de réception : **reçu** (fiche D, commit `f6ab71f`, 00:55Z).

### Message reçu — H → coordination, 2026-09-27T00:58:45Z (réponse à LIV-20260927-H-INT)
- Mécanisme : déclencheur `trig_01DcbFKhFEwAsrkH3Tyc6Umc`, reçu dans la session de coordination.
- Contenu : accusé de LIV-20260927-H-INT ; H-3 appliquée (`b9af48f`) ; preuves annoncées : 381 tests, 31 e2e, licences en règle ; H-4 en attente de la coordination.
- Suite : `b9af48f` intégré (`a13447e`), H-4 réalisé par la coordination (`b2337e9`).

### LIV-20260927-H-H4 — Option `correlationId` disponible pour le chantier H
- Expéditeur : coordination. Destinataire : `session_01X5Y37pc8Cgf8nDRpad6wmc`, branche `claude/chantier-h-import`.
- Objet : H-3 intégrée (`a13447e`) ; H-4 disponible (`b2337e9`) ; dernier travail demandé : passer `correlationId` aux mises à jour et transitions d'un lot, et à l'annulation d'un lot.
- Déclencheur : `trig_01AWRUR8AaQmd6aRsmhCMvf8`, tiré puis supprimé.
- Preuve : `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`, `fired_at = 2026-09-27T01:05:48.319044131Z`,
  `session_id = cse_01X5Y37pc8Cgf8nDRpad6wmc`.
- Résultat : **livrée**. Accusé de réception : **reçu** (fiche H ; message de H, 01:09:09Z,
  `trig_01GX7JionXHQ6Jmx83rXvT3c`). Application : H-4 (`d509a4b`). Limite signalée par H : la suppression logique
  lors d'une annulation n'était pas corrélée ; option ajoutée au noyau par la coordination (`ItemService.delete`).

### LIV-20260927-H-DEL — Suppression corrélée disponible (dernier travail de H)
- Expéditeur : coordination. Destinataire : `session_01X5Y37pc8Cgf8nDRpad6wmc`, branche `claude/chantier-h-import`.
- Objet : H-4 intégrée (`c4f9e72`) ; `ItemService.delete` accepte `correlationId` (`3bcbf93`) ; demander à H de corréler la suppression logique d'une annulation de lot, avec test.
- Déclencheur : `trig_0139cZqQRRCBxSpPyKM93heJ`, tiré puis supprimé.
- Preuve : `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`, `fired_at = 2026-09-27T01:12:44.954708102Z`,
  `session_id = cse_01X5Y37pc8Cgf8nDRpad6wmc`.
- Résultat : **livrée**. Accusé de réception : **reçu** (fiche H ; message de H, 01:15:53Z,
  `trig_01NkUANfrKXBYymh5t2KAVzb`). Application : `303cec7` ; fin du travail de H pour cette vague.

## Relances hors coordination (consignées, sans preuve de livraison détenue par la coordination)

- **Correction du 2026-09-27 à 01:25Z** : les états « clos, intégré » publiés plus haut pour A, C, E et F étaient
  faux depuis leurs relances du 2026-09-26 (22:35–23:57Z), poussées sur leurs branches et non intégrées. Signalé
  par la session de contrôle des chevauchements (branche `claude/youthful-brown-6f5hvz`, message au coordinateur),
  vérifié par la coordination (`git log HEAD..origin/claude/chantier-*`). Intégrées le 2026-09-27 : E (`e64cd5b`), A (`61a746a`),
  C (`14f2408`), F (`2715b19`, conflit résolu) ; vérification sur l'assemblage : 415 tests, 33 e2e.

- Reprise du chantier B, demandée par le propriétaire le 2026-09-26. Travail constaté sur la branche B, puis intégré
  (`0f3b248`, 23:46Z).
- Relance du chantier D constatée par le commit `a08bbba` (2026-09-26T23:47Z), initiateur non consigné. Nouvelle
  relance par le propriétaire, annoncée le 2026-09-27 vers 00:12Z, pour un audit ; elle est suivie de
  LIV-20260927-D-R16.

### LIV-20260927-0240-I et LIV-20260927-0240-J — Messages initiaux des chantiers I et J (vague 6)
- Expéditeur : coordination. Destinataires : `session_01ANMFnwm1563gqy1ZdHoxgW` (I, branche
  `claude/chantier-i-extensions`) et `session_01TmewG1KrtoHLBsLMRLpV79` (J, branche `claude/chantier-j-connecteurs`).
- Préalable : moment A de la procédure de contrôle (contrôles automatiques ciblés sans constat ; revue indépendante
  « chevauchement à résoudre » puis contre-revue, décisions appliquées : `4fd6cbf`, `12d9b60` ;
  `docs/chantiers/controle/revue-2026-09-27-vague-6.md`), base `12d9b60` vérifiée (`npm run verify` : 475 tests,
  35 e2e).
- Mécanisme : `create_session` avec message initial (texte dans l'historique de la session de coordination) ;
  sessions créées depuis `claude/cool-curie-c6snmd` (`12d9b60`).
- Preuve : sessions créées à 02:40:00Z (I) et 02:40:01Z (J). `get_session` : I en cours d'exécution
  (`SESSION_STATUS_RUNNING`, branche courante `claude/chantier-i-extensions`) ; J d'abord inactive
  (`SESSION_STATUS_IDLE`, démarrage du conteneur), puis en cours d'exécution à la vérification suivante
  (`SESSION_STATUS_RUNNING`, mise à jour 02:40:23Z, tâche « Inspecting repository state », branche courante
  `claude/chantier-j-connecteurs`).
- Résultat : **livrées** (I et J).
- Correction du 2026-09-27 à 02:53Z (commit `784af3e`, 02:53:54Z ; la première rédaction de cette ligne indiquait
  « vers 02:57Z », heure postérieure au commit, rectifiée le 2026-09-27 à 03:03Z) : la coordination avait aussi inscrit la session et le lancement dans les
  fiches I et J (`d5dfa24`), fichiers des chantiers actifs. Le contrôle ciblé (`npm run overlaps -- --chantier I`,
  puis `J`) a signalé `MODIF_CONCURRENTE` et un conflit de fusion sur chaque fiche, les chantiers ayant consigné
  eux-mêmes leur session et leur base vérifiée. Ces ajouts de la coordination sont retirés (fiches remises à
  `12d9b60`) : les chantiers restent seuls à écrire leur fiche (règle 13) ; l'information de lancement reste ici.


### LIV-20260927-0248-J-EC21 — Écart EC-21 livré au chantier J
- Expéditeur : coordination. Destinataire : `session_01TmewG1KrtoHLBsLMRLpV79`, branche `claude/chantier-j-connecteurs`.
- Objet : EC-21 livré (`cbcb381`, vérifié : 476 tests, 36 e2e) ; un onglet de projet « Connecteurs » est désormais
  permis **seulement** par `isAvailable: (ctx) => ctx.moduleData.connectors === true`, avec `hasProjectData` déclaré
  dans le module backend de J (fichier attribué) ; la section d'espace reste l'entrée principale ; à faire par J :
  fusionner la branche de coordination, consigner la réception dans sa fiche et mettre à jour sa section 3 (J est
  seul à modifier sa fiche, règle 13).
- Déclencheur : `trig_01CufrB114q6eMQykAizGRar`, tiré puis supprimé.
- Preuve : `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`, `fired_at = 2026-09-27T02:47:34.649035349Z`,
  `session_id = cse_01TmewG1KrtoHLBsLMRLpV79`.
- Résultat : **livrée**. Accusé de réception : **reçu** (fiche J : première mention dans `4171db6`, 2026-09-27T03:06:25Z ; ligne datée ajoutée par `6245a49`, 03:14:07Z ; correction du 2026-09-27 à 04:04Z, revue du moment C de J, C-J-10 : cette entrée citait seulement `6245a49`).

### LIV-20260927-0327-I-RELANCE — Intégration de I, revue du moment C, réponses I-1 à I-4, relance
- Expéditeur : coordination. Destinataire : `session_01ANMFnwm1563gqy1ZdHoxgW`, branche `claude/chantier-i-extensions`.
- Objet : branche intégrée (`4a6f383`, `960fc45`, `b6e08a4`, `0527029` ; vérifié : 511 tests, 40 e2e, licences) ;
  verdict de la revue indépendante du moment C (chevauchement limité à C-I-1, corrigé par la coordination avant de
  pousser) ; réponses `REP-20260927-0310-I-1` à `I-4` ; relance de I pour les constats non bloquants (C-I-2 à -5, -7,
  -8, -9, -12, -13) sur ses seuls fichiers, après fusion de la branche de coordination ; consigne d'horodatage réel.
- Déclencheur : `trig_01W7D6WjAjcPNKLquRzjQmbk`, tiré puis supprimé.
- Preuve : `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`, `fired_at = 2026-09-27T03:27:37.290643628Z`,
  `session_id = cse_01ANMFnwm1563gqy1ZdHoxgW`.
- Résultat : **livrée**. Accusé de réception : **reçu** (fiche I : dépôt de la notification à 03:27:37Z, lecture à 03:27:53Z ; commit `79fe5fe`, 2026-09-27T03:30:54Z).

### LIV-20260927-0327-J-REP — Réponses J-1 à J-4
- Expéditeur : coordination. Destinataire : `session_01TmewG1KrtoHLBsLMRLpV79`, branche `claude/chantier-j-connecteurs`.
- Objet : réponses `REP-20260927-0313-J-1` à `J-4` (J-1 et J-4 faits par la coordination ; J-2 : CSV pour ce chantier,
  besoin XLSX conservé en EC-30 ; J-3 : documentation à l'intégration de J) ; à faire par J : fusionner la branche de
  coordination (qui contient l'intégration de I), relancer `npm run verify`, consigner la réception avec l'heure
  réelle, compléter son compte rendu final.
- Déclencheur : `trig_01SLCCFomiaPervMEBvVmzkw`, tiré puis supprimé.
- Preuve : `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`, `fired_at = 2026-09-27T03:27:37.855589759Z`,
  `session_id = cse_01TmewG1KrtoHLBsLMRLpV79`.
- Résultat : **livrée**. Accusé de réception : **reçu** (fiche J, 2026-09-27T03:27:53Z, commit `5eeaee8` ; mis à jour le 2026-09-27
  à 04:04Z, revue du moment C de J, C-J-10).

### LIV-20260927-0339-I-EC31 — Contenu actif des modèles (complément de la relance de I)
- Expéditeur : coordination. Destinataire : `session_01ANMFnwm1563gqy1ZdHoxgW`, branche `claude/chantier-i-extensions`.
- Objet : écart EC-31 livré (`d7497d2`, vérifié : 522 tests, 42 e2e, licences) ; `documents.inspectFile` rend
  `activeContent`, l'import d'un modèle à contenu actif exige `acceptActiveContent` ; à ajouter à la relance de I : un
  `activeContent` non vide est un constat bloquant à l'inspection d'une extension, jamais d'`acceptActiveContent`
  transmis par une installation (décision d'ensemble : R-17).
- Déclencheur : `trig_018hiGXM5bPKncuDkjPGL29d`, tiré puis supprimé.
- Preuve : `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`, `fired_at = 2026-09-27T03:39:13.209927010Z`,
  `session_id = cse_01ANMFnwm1563gqy1ZdHoxgW`.
- Résultat : **livrée**. Accusé de réception : **reçu** (fiche I : dépôt de la notification à 03:39:13Z, lecture à 03:39:18Z ; commit `230f2bf`, 2026-09-27T03:39:50Z).

### LIV-20260927-0409-J-RELANCE — Intégration de J, revue du moment C, relance
- Expéditeur : coordination. Destinataire : `session_01TmewG1KrtoHLBsLMRLpV79`, branche `claude/chantier-j-connecteurs`.
- Objet : branche intégrée (`1457325`, `53b7028` ; vérifié : 560 tests, 43 e2e, licences) ; verdict de la revue
  indépendante du moment C (chevauchement limité à C-J-1, corrigé par la coordination avant de pousser) ; apports de la
  coordination (`csvVerbatim`, badge commun, rapport J-2 révisé, documentation J-3) ; relance de J pour C-J-5 à C-J-11
  sur ses seuls fichiers ; UC-39 « intégré », « vérifié » après la relance.
- Déclencheur : `trig_013qbPhq6NFD3rQ3SG8GcY3E`, tiré puis supprimé.
- Preuve : `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`, `fired_at = 2026-09-27T04:09:17.662224086Z`,
  `session_id = cse_01TmewG1KrtoHLBsLMRLpV79`.
- Résultat : **livrée**. Accusé de réception : **reçu** (fiche J : 2026-09-27T04:09:36Z, livraison partie à 04:09:17Z ; commit `df5d02a`, 2026-09-27T04:17:41Z).

### LIV-20260927-0445-I-RELANCE2 — Intégration de la relance 1 de I, revue du moment C, contrats, relance 2
- Expéditeur : coordination. Destinataire : `session_01ANMFnwm1563gqy1ZdHoxgW`, branche `claude/chantier-i-extensions`.
- Objet : relance 1 intégrée (`cf3d9bd`, documentation `f0eeef4` ; vérifié : 570 tests, 43 e2e, licences) ; verdict de
  la revue indépendante du moment C (aucun chevauchement) ; ajouts de contrat de la coordination (`22851b6` :
  `remarks` de `documents.inspectFile`, `METHOD_DEPRECATION_REASON_MAX`, `forArchive` de `studio.exportPack`) ;
  relance 2 de I (moment A) pour C-I-8 et NOUVEAU-R-2 à R-10 sur ses seuls fichiers ; consigne d'horodatage réel.
- Déclencheur : `trig_019VV12mzSbJpZuNy8hmtEWE`, tiré puis supprimé.
- Preuve : `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`, `fired_at = 2026-09-27T04:45:45.995616911Z`,
  `session_id = cse_01ANMFnwm1563gqy1ZdHoxgW`.
- Résultat : **livrée**. Accusé de réception : **reçu** (fiche I : dépôt de la notification à 04:45:45Z, lecture à 04:46:03Z ; commit `37da1eb`, 2026-09-27T04:48:30Z).

### LIV-20260927-0513-J-RELANCE2 — Intégration de la relance 1 de J, revue du moment C, relance 2 (première partie)
- Expéditeur : coordination. Destinataire : `session_01TmewG1KrtoHLBsLMRLpV79`, branche `claude/chantier-j-connecteurs`.
- Objet : relance 1 intégrée (`0d3f791`, documentation `c67ffcf` ; vérifié : 579 tests, 43 e2e, licences) ; verdict de
  la revue indépendante du moment C (chevauchement limité à NOUVEAU-J-1, accepté comme dette, CH-31) ; relance 2 de J
  (moment A) : NOUVEAU-J-5 à J-9 dès maintenant ; NOUVEAU-J-1, J-3, J-4 et l'aide de chemin commune (J-7, EC-32) en
  complément, après les ajouts de la coordination ; consigne d'horodatage réel.
- Déclencheur : `trig_01QwtQJ3nC28yRsZfxfbJYm8`, tiré puis supprimé.
- Preuve : `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`, `fired_at = 2026-09-27T05:13:28.219803023Z`,
  `session_id = cse_01TmewG1KrtoHLBsLMRLpV79`.
- Résultat : **livrée**. Accusé de réception : **reçu** (fiche J : 2026-09-27T05:13:48Z ; commit `b24a617`, 2026-09-27T05:20:31Z).

### LIV-20260927-0523-J-COMPLEMENT — Complément de la relance 2 de J (ajouts de la coordination)
- Expéditeur : coordination. Destinataire : `session_01TmewG1KrtoHLBsLMRLpV79`, branche `claude/chantier-j-connecteurs`.
- Objet : ajouts de la coordination poussés (`df4bc71` ; vérifié : 585 tests, 43 e2e, licences) : `columnValueChoices`
  (NOUVEAU-J-1), `warningDetails` codés de l'import (NOUVEAU-J-3), `parseCsv` avec texte brut (NOUVEAU-J-4), aide
  `isWithinDirectory`/`realPathOf` (NOUVEAU-J-7, EC-32) ; à faire par J : les adopter (tests), puis vérifier, pousser et
  compléter sa fiche.
- Déclencheur : `trig_01MJRKXJHEfr7xTtaMu47rJh`, tiré puis supprimé.
- Preuve : `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`, `fired_at = 2026-09-27T05:24:01.099653263Z`,
  `session_id = cse_01TmewG1KrtoHLBsLMRLpV79`.
- Résultat : **livrée**. Accusé de réception : **reçu** (fiche J : 2026-09-27T05:24:08Z ; commit `89911de`, 2026-09-27T05:29:44Z).

### LIV-20260927-0537-I-RELANCE3 — Intégration de la relance 2 de I, revue du moment C, relance 3
- Expéditeur : coordination. Destinataire : `session_01ANMFnwm1563gqy1ZdHoxgW`, branche `claude/chantier-i-extensions`.
- Objet : relance 2 intégrée (`c339c56`, documentation `50b7c08` ; vérifié : 590 tests, 43 e2e, licences) ; verdict de
  la revue indépendante du moment C (aucun chevauchement) ; relance 3 courte (NOUVEAU-R2-1 : trace exacte d'une
  création qui échoue après l'export ; NOUVEAU-R2-3 : refus à la création d'un modèle à problème bloquant, décision de
  la coordination ; NOUVEAU-R2-4 facultatif ; NOUVEAU-R2-2 : fiche) ; consigne d'horodatage réel.
- Déclencheur : `trig_01BFMbAEB1aes49XSmFUG7Yu`, tiré puis supprimé.
- Preuve : `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`, `fired_at = 2026-09-27T05:37:30.923914044Z`,
  `session_id = cse_01ANMFnwm1563gqy1ZdHoxgW`.
- Résultat : **livrée**. Accusé de réception : **reçu** (fiche I : dépôt à 05:37:30Z, lecture à 05:37:47Z ; commit `f912453`, 2026-09-27T05:39:43Z).

### LIV-20260927-0605-J-RELANCE3 — Intégration de la relance 2 de J, revue du moment C, relance 3
- Expéditeur : coordination. Destinataire : `session_01TmewG1KrtoHLBsLMRLpV79`, branche `claude/chantier-j-connecteurs`.
- Objet : relance 2 intégrée (`b53dbe7`, documentation `369be37` ; vérifié : 605 tests, 43 e2e, licences) ; verdict de
  la revue indépendante du moment C (aucun chevauchement ; CH-29 et CH-31 résolus pour la partie de J, EC-32 fermé) ;
  relance 3 courte (NOUVEAU-J2-1 et J2-2 : écritures vers le fichier annoncées, conditions de « vérifié » ; J2-3 à J2-7 ;
  adoption de `writeFileAtomic`, CH-11) ; consigne d'horodatage réel.
- Déclencheur : `trig_01RppRDZTywDkzuujGhUjASM`, tiré puis supprimé.
- Preuve : `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`, `fired_at = 2026-09-27T06:05:38.803410828Z`,
  `session_id = cse_01TmewG1KrtoHLBsLMRLpV79`.
- Résultat : **livrée**. Accusé de réception : **reçu** (fiche J : 2026-09-27T06:05:54Z ; commit `ec70404`, 2026-09-27T06:10:19Z).

### LIV-20260927-0614-I-RELANCE4 — Intégration de la relance 3 de I, revue du moment C, relance 4
- Expéditeur : coordination. Destinataire : `session_01ANMFnwm1563gqy1ZdHoxgW`, branche `claude/chantier-i-extensions`.
- Objet : relance 3 intégrée (`22b9997`, avec la version de travail 0.4.0 `a83905b` ; documentation `fe23382` ; vérifié :
  608 tests, 43 e2e) ; verdict de la revue indépendante du moment C (aucun chevauchement) ; relance 4 très courte
  (NOUVEAU-R3-1 : identifiant de contribution borné, décision de la coordination ; NOUVEAU-R3-3 : limites de l'archive
  contrôlées à la création, décision de la coordination ; NOUVEAU-R3-2 ; NOUVEAU-R3-4) ; consigne d'horodatage réel.
- Déclencheur : `trig_01SYg7hazVVr7CnSbM9zRdFY`, tiré puis supprimé.
- Preuve : `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`, `fired_at = 2026-09-27T06:14:21.672825033Z`,
  `session_id = cse_01ANMFnwm1563gqy1ZdHoxgW`.
- Résultat : **livrée**. Accusé de réception : **reçu** (fiche I : dépôt à 06:14:21Z, lecture à 06:14:35Z ; commit `d4689ca`, 2026-09-27T06:16:14Z).

### LIV-20260927-0646-J-RELANCE4 — Revue du moment C de la relance 3 de J, aide commune corrigée, relance 4
- Expéditeur : coordination. Destinataire : `session_01TmewG1KrtoHLBsLMRLpV79`, branche `claude/chantier-j-connecteurs`.
- Objet : verdict de la revue indépendante du moment C de la relance 3 (tête `bd5a589` ; NOUVEAU-J2-1 et J2-2 levés ;
  « chevauchement à résoudre » limité à CH-11, partie J : défaut de l'aide commune `writeFileAtomic`, corrigé par la
  coordination, `197289b`) ; relance 3 non intégrée seule (elle le sera avec la relance 4) ; relance 4 (CH-11 partie J :
  tests adaptés au temporaire `.project-os-tmp`, `.part` de l'utilisateur conservé, fichier protégé refusé ;
  NOUVEAU-J3-2, condition de « vérifié » ; NOUVEAU-J3-1, J3-3, J3-4 ; NOUVEAU-J3-5, décision de la coordination) ;
  consigne d'horodatage réel.
- Déclencheur : `trig_01E4MqL9hvAH3AVcxWUm9Eqk`, tiré puis supprimé.
- Preuve : `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`, `fired_at = 2026-09-27T06:47:53.425307475Z`,
  `session_id = cse_01TmewG1KrtoHLBsLMRLpV79`.
- Résultat : **livrée**. Accusé de réception : **reçu** (fiche J : 2026-09-27T06:48:08Z ; commit `c080d54`, 2026-09-27T06:50:39Z).

### LIV-20260927-0726-I-RELANCE5 — Intégration de la relance 4 de I, revue du moment C, relance 5
- Expéditeur : coordination. Destinataire : `session_01ANMFnwm1563gqy1ZdHoxgW`, branche `claude/chantier-i-extensions`.
- Objet : relance 4 intégrée (`102a63a` ; documentation `23de67d`, `781862b` ; vérifié : 625 tests, 44 e2e, licences) ;
  verdict de la revue indépendante du moment C (chevauchement à résoudre limité à CH-11 partie I, défaut antérieur à
  la relance 4 : temporaire `<destination>.part`) ; relance 5 très courte (NOUVEAU-R4-3 ; NOUVEAU-R4-1 et R4-4,
  décisions de la coordination ; NOUVEAU-R4-2, R4-5 ; EC-33, consigne du propriétaire sur le retrait des métadonnées ;
  fiche) ; consigne d'horodatage réel.
- Déclencheur : `trig_015hn1xLnqmiABKUrRMZoWQF`, tiré puis supprimé.
- Preuve : `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`, `fired_at = 2026-09-27T07:26:46.171450985Z`,
  `session_id = cse_01ANMFnwm1563gqy1ZdHoxgW`.
- Résultat : **livrée**. Accusé de réception : **reçu** (fiche I : dépôt à 07:26:46Z, lecture à 07:27:07Z ; commit `3898b85`, 2026-09-27T07:31:47Z).

### LIV-20260927-0745-J-CLOTURE — Intégration des relances 3 et 4 de J, revue du moment C, clôture
- Expéditeur : coordination. Destinataire : `session_01TmewG1KrtoHLBsLMRLpV79`, branche `claude/chantier-j-connecteurs`.
- Objet : relances 3 et 4 intégrées ensemble (`bd59c1a` ; documentation `edb7a08` ; vérifié : 648 tests, 45 e2e,
  licences) ; verdict de la revue indépendante du moment C (aucun chevauchement ; CH-11 partie J résolu ; UC-39 vérifié
  sous Linux) ; clôture du chantier pour cette vague, points restants repris par la coordination (J4-1 à J4-5, J4-7,
  EC-30, CH-31) ; accusé demandé, puis plus aucun commit sur la branche.
- Déclencheur : `trig_0188SdXa6j6bdgdsmx7iGtum`, tiré puis supprimé.
- Preuve : `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`, `fired_at = 2026-09-27T07:45:53.720617351Z`,
  `session_id = cse_01TmewG1KrtoHLBsLMRLpV79`.
- Résultat : **livrée**. Accusé de réception : **reçu** (fiche J : 2026-09-27T07:46:24Z ; commit `9b959c6`, 2026-09-27T07:46:24Z, fiche seule, intégré).

### LIV-20260927-0838-I-CLOTURE — Intégration de la relance 5 de I, revue du moment C, clôture
- Expéditeur : coordination. Destinataire : `session_01ANMFnwm1563gqy1ZdHoxgW`, branche `claude/chantier-i-extensions`.
- Objet : relance 5 intégrée (`c10a1df` ; documentation `2ea4217` ; vérifié : 669 tests, 46 e2e, licences) ; verdict
  de la revue indépendante du moment C (aucun chevauchement ; CH-11 partie I résolu ; EC-33 partie extensions faite) ;
  clôture du chantier pour cette vague, suites reprises par la coordination (NOUVEAU-R5-1 à R5-5) ; accusé demandé
  (fiche seule), puis plus aucun commit sur la branche.
- Déclencheur : `trig_01WiW5aQJPs4vez6stbsXyad`, tiré puis supprimé.
- Preuve : `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`, `fired_at = 2026-09-27T08:38:26.572500342Z`,
  `session_id = cse_01ANMFnwm1563gqy1ZdHoxgW`.
- Résultat : **livrée**. Accusé de réception : **reçu** (fiche I : notification 08:38:26Z, accusé écrit à 08:38:48Z ; commit `cff2f09`, 2026-09-27T08:38:48Z, fiche seule, intégré).

### LIV-20260928-0746-K, -L, -M, -N — Messages initiaux des chantiers K, L, M et N
- Expéditeur : coordination. Destinataires : `session_01TsxmU9TyRUTBy3aQdZaDYk` (K, branche `claude/chantier-k-collaboration`), `session_01WV9zLd5KwnconcqgEiE3gR` (L, branche
  `claude/chantier-l-formats`), `session_015EgUvDUdQDKJrC8snxCeFb` (M, branche `claude/chantier-m-fournisseurs`), `session_01PxEk2xhamsWWerisv9LeeM` (N, branche `claude/chantier-n-extensions-code`).
- Préalable : moment A de la procédure de contrôle (contrôles automatiques statique et ciblés K, L, M, N sans constat ;
  revue indépendante « chevauchement à résoudre » (NOUVEAU-KLMN-1 à 14) puis contre-revue « à corriger avant
  lancement » (CR-1 à CR-3), traitées dans `ecc747c` ; `docs/chantiers/controle/revue-2026-09-28-moment-A-KLMN.md`),
  base `ecc747c` vérifiée (`npm run verify` : 744 tests dont 4 ignorés, 50 e2e).
- Mécanisme : `create_session` avec message initial (texte complet dans l'historique de la session de coordination ;
  modèle commun : lecture de `CLAUDE.md`, des règles communes, de la fiche et du protocole ; fichiers attribués
  seulement ; demandes dans la fiche ; aucune question bloquante ; aucun compte réel, identifiant, déploiement payant
  ni donnée réelle ; RC-01 à RC-04 ; réutilisation ; `npm run verify` ; journal commençant par « LIV-20260928-0746-<X>
  reçu » ; compte rendu final ; puis la mission propre à chaque chantier, reprise de sa fiche) ; révision source
  `ecc747c79e0dc53c57e644176f6fd66bfd0c7459`, branche de sortie imposée.
- Premier essai (07:46:39Z à 07:47:12Z, sessions `session_01FgQ8dntD3VzkMduR9JSnMg`, `session_01NcGN1AzK2eiPYoEWsKVbYz`,
  `session_01LnEi35eAev5mrzBP4Xx8DX`, `session_01Ez951Rm63YNRwEfPA7VTxk`) : **échec d'initialisation**
  (`last_init_error` : `ref_not_found`, non récupérable) — la révision source avait été donnée sous forme courte
  (`ecc747c`) ; aucun message reçu, aucune branche créée. Relancées aussitôt avec le SHA complet.
- Preuve (`get_session`, 07:48Z) : K `SESSION_STATUS_RUNNING`, branche courante `claude/chantier-k-collaboration` (tâche « Running find
  src/backend/modules/access … ») ; L `SESSION_STATUS_RUNNING`, branche courante `claude/chantier-l-formats` (« Log receipt, push, list
  documents module files ») ; M `SESSION_STATUS_RUNNING`, branche courante `claude/chantier-m-fournisseurs` (« Fetching branches and showing
  status ») ; N `SESSION_STATUS_RUNNING`, branche courante `claude/chantier-n-extensions-code` (« Checking git state and fetching base
  branch »).
- Résultat : **livrées** (K, L, M, N). Accusé de réception : **reçu** pour les quatre, fiche seule, base `ecc747c`
  vérifiée par chaque chantier — L `ebd9df1` (2026-09-28T07:48:26Z), M `3f69b6b` (07:48:42Z), N `446ea56`
  (07:48:48Z), K `de7cb2a` (07:49:33Z).

### LIV-20260928-0915-K, -L, -M, -N — Moment C de la mission 1, réponses K-1 à N-4, relance 1
- Expéditeur : coordination. Destinataires : `session_01TsxmU9TyRUTBy3aQdZaDYk` (K), `session_01WV9zLd5KwnconcqgEiE3gR`
  (L), `session_015EgUvDUdQDKJrC8snxCeFb` (M), `session_01PxEk2xhamsWWerisv9LeeM` (N), branches des chantiers.
- Objet : compte rendu du moment C (`docs/chantiers/controle/revue-2026-09-28-moment-C-KLMN.md`, commit `1bf81ba`) ;
  K et L intégrés (`3af58a1`, `20772a3`), M et N non intégrés ; réponses `reponses/REP-20260928-0900-*` ; relance 1
  propre à chaque chantier — K : élévation de privilèges, usage des crochets K-3 et K-4, limite K-5 ; L : contenu actif
  ODF, contrôle des preuves, CH-37, option `store`, `resolveAccessTarget` des documents, attribution des lignes
  d'inventaire ; M : B1, C1 à C3, mineurs, déclarations des formats ; N : modèle de portée de K avant de figer
  `extensions.0002_code` (CH-35), sonde durcie, politique réappliquée, mineurs, L-1 ; accusé de réception demandé dans
  la fiche, fusion de `1bf81ba`, `npm run verify` avant chaque poussée.
- Mécanisme : un déclencheur par session (`create_trigger` sur la session du chantier), tiré (`fire_trigger`), vérifié
  (`get_trigger`) puis supprimé (`delete_trigger`). Textes complets dans l'historique de la session de coordination.
- Preuves (`last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED` pour les quatre) :
  - K : `trig_01C2E8AgSG2jVvkFht9iTRm7`, `fired_at = 2026-09-28T09:32:24.022Z`, `session_id = cse_01TsxmU9TyRUTBy3aQdZaDYk` ;
  - L : `trig_01HXRCb1ye8YZiatvK5p2v3C`, `fired_at = 2026-09-28T09:32:26.069Z`, `session_id = cse_01WV9zLd5KwnconcqgEiE3gR` ;
  - M : `trig_01HGBVyffGyrqZNUHADXGM1E`, `fired_at = 2026-09-28T09:32:27.941Z`, `session_id = cse_015EgUvDUdQDKJrC8snxCeFb` ;
  - N : `trig_014cREdnfny95R4pLUvfqwDt`, `fired_at = 2026-09-28T09:32:29.740Z`, `session_id = cse_01PxEk2xhamsWWerisv9LeeM`.
- Résultat : **livrées** (K, L, M, N). Accusés de réception : N **reçu** (`3f0290f`, 2026-09-28T09:32:59Z, fiche et
  fusion de `1bf81ba`) ; L **reçu** (`64e67ad`, 09:33:02Z) ; K **reçu** (`2198cd0`, 09:33:51Z) ; M **non encore
  reçu** à 09:45Z (session active sur la relance d'après `get_session` : « implementing transport injector + secret
  masking; npm verify in progress » ; aucun commit depuis `3417022`). Poussées de relance déjà visibles : L jusqu'à
  `6973360`, N `6912676` (moment C à faire).

### LIV-20260928-0950-K et LIV-20260928-0950-M — Impacts des réponses R-22 et R-31
- Expéditeur : coordination. Destinataires : `session_01TsxmU9TyRUTBy3aQdZaDYk` (K, branche
  `claude/chantier-k-collaboration`) et `session_015EgUvDUdQDKJrC8snxCeFb` (M, branche `claude/chantier-m-fournisseurs`).
- Objet : réponses du propriétaire consignées au commit `2241540` (`reponses/REP-20260928-0934-*`), impacts
  nécessaires seulement, sans changement des relances 1 en cours — K : R-22 (hébergement et exploitant au choix de
  l'équipe, conséquences expliquées, aucune compatibilité promise sans test ; ADR-K3, C3 à C5, fiche à corriger) et
  R-31 (capacité de réglage et d'application de la conservation, à préciser dans `src/core/access/**` quand les
  méthodes de M existeront) ; M : R-31 (accords distincts, traçabilité, notice, conservation de l'audio et de la
  transcription réglée séparément, rien par défaut, aucun minimum légal codé ; lots P3, P4 ; signaler toute
  contradiction dans la mission 1). Accusé demandé dans la fiche au prochain commit de la relance.
- Sans envoi : L et N — aucune des quatre réponses ne change leurs missions (R-24 et R-25 : préalables de diffusion
  tenus par le propriétaire et la coordination ; la signature des extensions de N reste régie par R-29 ; la règle de
  revue des licences des dépendances est inchangée).
- Mécanisme : un déclencheur par session (`create_trigger`), tiré (`fire_trigger`), vérifié (`get_trigger`) puis
  supprimé (`delete_trigger`). Textes complets dans l'historique de la session de coordination.
- Preuves (`last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`) :
  - K : `trig_011aJspVoomC3K8sRaNqWMnK`, `fired_at = 2026-09-28T09:48:56.211441506Z`, `session_id = cse_01TsxmU9TyRUTBy3aQdZaDYk` ;
  - M : `trig_012Q4uGJdTC649qo6N9n3yZ9`, `fired_at = 2026-09-28T09:48:56.827465661Z`, `session_id = cse_015EgUvDUdQDKJrC8snxCeFb`.
- Résultat : **livrées** (K, M). Accusés de réception : attendus au prochain commit de chaque relance.

### LIV-20260928-1025-K, LIV-20260928-1030-M, LIV-20260928-1035-N — Moment C des relances 1, relances 2
- Expéditeur : coordination. Destinataires : `session_01TsxmU9TyRUTBy3aQdZaDYk` (K), `session_015EgUvDUdQDKJrC8snxCeFb`
  (M), `session_01PxEk2xhamsWWerisv9LeeM` (N), branches des chantiers. Identifiants choisis avant l'envoi : les heures
  réelles sont celles des preuves.
- Objet : verdict du moment C des relances 1 (`docs/chantiers/controle/revue-2026-09-28-moment-C-relance1-KLMN.md`,
  rapports complets dans `docs/chantiers/controle/revues/`) ; aucun des trois chantiers intégré ; relance 2 — K :
  R1-K-1 bloquant (perte définitive de l'administration), R1-K-2 à R1-K-6, mineurs ; M : R1-M-1 (secret et
  changement d'hôte fait sur un autre poste), R1-M-2 (jeton WebDAV non testé), mineurs ; N : R1-N-1 à R1-N-3, mineurs,
  décision R-29 de la coordination sur les accords, écart N-5 accepté ; missions 2 annoncées après l'intégration.
- Mécanisme : un déclencheur par session (`create_trigger`), tiré, vérifié (`get_trigger`), supprimé. Textes complets
  dans l'historique de la session de coordination.
- Preuves (`last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`) :
  - K : `trig_01NXAKBfaTuHRWw37a2rPRUr`, `fired_at = 2026-09-28T10:22:25.017368062Z`, `session_id = cse_01TsxmU9TyRUTBy3aQdZaDYk` ;
  - M : `trig_019BtMR7r7okZHiNmHEta1RL`, `fired_at = 2026-09-28T10:23:16.559912692Z`, `session_id = cse_015EgUvDUdQDKJrC8snxCeFb` ;
  - N : `trig_01G3AHZUWtAF2RSFmE9jfvrM`, `fired_at = 2026-09-28T10:24:43.105048121Z`, `session_id = cse_01PxEk2xhamsWWerisv9LeeM`.
- Résultat : **livrées** (K, M, N). Accusés de réception : attendus dans les fiches.

### LIV-20260928-1040-L — Moment C de la relance 1 de L, relance 2
- Expéditeur : coordination. Destinataire : `session_01WV9zLd5KwnconcqgEiE3gR`, branche `claude/chantier-l-formats`.
- Objet : verdict du moment C de la relance 1 (`docs/chantiers/controle/revues/2026-09-28-moment-C-relance1-L.md`) :
  non intégré ; R1-L-1 bloquant (parties Basic de LibreOffice déclarées illisibles), R1-L-2, R1-L-3, mineurs ;
  branchement de `IMPORTS_FORMATS` et `AUDIT_FORMATS` (EC-45, `522491b`) ; réponse L-4 (REP-20260928-1040-L-4) ;
  attribution `.mpp` (R1-L-13) ; mission 2 annoncée après l'intégration.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`get_trigger`), supprimé.
- Preuve : `trig_01USkXXhcnyQLC54PmSpqXEN`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`,
  `fired_at = 2026-09-28T10:34:24.050875497Z`, `session_id = cse_01WV9zLd5KwnconcqgEiE3gR`.
- Résultat : **livrée**. Accusé de réception : reçu (commit `34fb952`, 10:35Z ; déclarations branchées `7af3f22`).

### LIV-20260928-1055-K — Moment C de la relance 2 de K, relance 3
- Expéditeur : coordination. Destinataire : `session_01TsxmU9TyRUTBy3aQdZaDYk`, branche `claude/chantier-k-collaboration`.
- Objet : verdict du moment C de la relance 2 (`docs/chantiers/controle/revues/2026-09-28-moment-C-relance2-K.md`) :
  non intégré ; R2-K-1 bloquant (seconde implémentation du chemin réel dans un dossier, règle P-4 : utiliser
  `relativeWithin`, ajoutée par la coordination en `58eb7e5`) ; R2-K-2 (régression de l'historique d'un objet
  lisible), R2-K-4 (décision (a) du renommage), R2-K-5 (chemin source des méthodes qui copient un fichier) ; mineurs
  R2-K-6, R2-K-7 ; mission 2 annoncée après l'intégration.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`get_trigger`), supprimé.
- Preuve : `trig_017cj46xNiw5UzugUBugPiyY`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`,
  `fired_at = 2026-09-28T10:54:13.279434983Z`, `session_id = cse_01TsxmU9TyRUTBy3aQdZaDYk`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### LIV-20260928-1100-N — Moment C de la relance 2 de N, relance 3
- Expéditeur : coordination. Destinataire : `session_01PxEk2xhamsWWerisv9LeeM`, branche `claude/chantier-n-extensions-code`.
- Objet : verdict du moment C de la relance 2 (`docs/chantiers/controle/revues/2026-09-28-moment-C-relance2-N.md`) :
  non intégré ; R2-N-1 à corriger (une première signature ne donne aucune identité à comparer : reconfirmation ;
  interprétation de R-29, décision déléguée) ; décision R2-N-3 (réinstallation d'un paquet identique : accords
  gardés) ; mineurs R2-N-2, R2-N-4 à R2-N-7 ; travaux de la coordination annoncés à l'intégration (N-1, figement de
  `extensions.0002_code`, contrat N-4, ADR N-2, écart N-5, transmission à K).
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`get_trigger`), supprimé.
- Preuve : `trig_01X1rk85CtT3qWAi5FEoRjCT`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`,
  `fired_at = 2026-09-28T10:55:23.385567288Z`, `session_id = cse_01PxEk2xhamsWWerisv9LeeM`.
- Résultat : **livrée**. Accusé de réception : reçu (commit `5f95998`, 10:55Z).

### LIV-20260928-1145-M, LIV-20260928-1145-K — Intégrations, lancement des missions 2
- Expéditeur : coordination. Destinataires : M (`session_015EgUvDUdQDKJrC8snxCeFb`, `claude/chantier-m-fournisseurs`) ;
  K (`session_01TsxmU9TyRUTBy3aQdZaDYk`, `claude/chantier-k-collaboration`).
- Objet : M intégré (`e716b89`, `d705e04`) et K intégré (`4c7b629`) ; **missions 2** lancées après le moment A et sa
  vérification de levée (`docs/chantiers/controle/revue-2026-09-28-moment-A-missions2-KLMN.md`, décisions D2-1 à
  D2-10 ; sections « Mission 2 » des fiches) : M — UC-30, UC-31 (audio et transcription selon R-31), plus le correctif
  court de `connectors.create` ; K — UC-42 (point de synchronisation), UC-36 (précisions des capacités), plus R3-K-1 et
  les mineurs R3-K-3 à R3-K-6. Base : `55974b3`.
- Mécanisme : déclencheurs (`create_trigger`), tirés, vérifiés (`get_trigger`), supprimés.
- Preuve : M `trig_019DyyUZPy2XhZSWM5jH8Bqo`, `ROUTINE_RUN_STATUS_SUCCEEDED`, `fired_at = 2026-09-28T11:36:51.784450310Z`,
  `session_id = cse_015EgUvDUdQDKJrC8snxCeFb` ; K `trig_019Bm9qsuNSdbmjT4chLnPUK`, `ROUTINE_RUN_STATUS_SUCCEEDED`,
  `fired_at = 2026-09-28T11:36:52.421860610Z`, `session_id = cse_01TsxmU9TyRUTBy3aQdZaDYk`.
- Résultat : **livrées**. Accusés de réception : attendus dans les fiches.

### LIV-20260928-1145-L, LIV-20260928-1145-N — Relance 3 de L, relance 4 de N
- Expéditeur : coordination. Destinataires : L (`session_01WV9zLd5KwnconcqgEiE3gR`, `claude/chantier-l-formats`) ;
  N (`session_01PxEk2xhamsWWerisv9LeeM`, `claude/chantier-n-extensions-code`).
- Objet : L — verdict de la relance 2 (`revues/2026-09-28-moment-C-relance2-L.md`) : R2-L-1 à corriger (refus du retrait
  pour toute partie illisible que le retrait lit), mineurs, `CONNECTORS_FORMATS`, destination de
  `documents.exportTemplateFile` refusée dans l'espace ; N — verdict de la relance 3 (`revues/2026-09-28-moment-C-relance3-N.md`) :
  R3-N-1 à corriger (accords repris par une version sans code signée par une clé neuve), mineurs, destination de
  l'archive d'une extension créée refusée dans l'espace. Missions 2 annoncées à l'intégration. Base : `55974b3`.
- Mécanisme : déclencheurs (`create_trigger`), tirés, vérifiés (`get_trigger`), supprimés.
- Preuve : L `trig_01VgfGKVetngXeEEZCwjFxcD`, `ROUTINE_RUN_STATUS_SUCCEEDED`, `fired_at = 2026-09-28T11:36:53.076167579Z`,
  `session_id = cse_01WV9zLd5KwnconcqgEiE3gR` ; N `trig_0132zy3Ush5tVePMwK3MQkXH`, `ROUTINE_RUN_STATUS_SUCCEEDED`,
  `fired_at = 2026-09-28T11:36:53.707894652Z`, `session_id = cse_01PxEk2xhamsWWerisv9LeeM`.
- Résultat : **livrées**. Accusés de réception : attendus dans les fiches.

### LIV-20260928-1215-L — Moment C de la relance 3 de L, relance 4
- Expéditeur : coordination. Destinataire : `session_01WV9zLd5KwnconcqgEiE3gR`, branche `claude/chantier-l-formats`.
- Objet : verdict de la relance 3 (`docs/chantiers/controle/revues/2026-09-28-moment-C-relance3-L.md`) : non intégré ;
  R3-L-1 à corriger (l'exemption des parties `Basic/`, `Scripts/`… filtrait aussi la détection et le retrait des
  métadonnées de parties lisibles : régression de la relance 3) ; mineurs R3-L-2 à R3-L-5. Base : `affc8ba`.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`get_trigger`), supprimé.
- Preuve : `trig_019DneXd1rijtKn7zQeX2Qtq`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`,
  `fired_at = 2026-09-28T12:03:43.782149306Z`, `session_id = cse_01WV9zLd5KwnconcqgEiE3gR`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### LIV-20260928-1220-N — Intégration de N, lancement de sa mission 2
- Expéditeur : coordination. Destinataire : `session_01PxEk2xhamsWWerisv9LeeM`, branche `claude/chantier-n-extensions-code`.
- Objet : N intégré (fusion `ecedcf3`, `ce4dced` ; revue de la relance 4 « N peut être intégré en l'état ») ; hôte isolé
  branché (N-1), migration `extensions.0002_code` figée, ADR-0017, CH-35 résolu, parcours non root rejoué (2/2) ;
  **mission 2** (X3 partie 1) lancée : `data.write` en propositions de création, `files.choose`, `network.hosts`, plafond
  par `scopeContains`, L-5 transmise, mode équipe selon D2-9 ; suites R4-N-1 à R4-N-3. Base : `5ffd27f`.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`get_trigger`), supprimé.
- Preuve : `trig_01FYk12gBvepzUR8atsCV1dY`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`,
  `fired_at = 2026-09-28T12:14:52.537388005Z`, `session_id = cse_01PxEk2xhamsWWerisv9LeeM`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### LIV-20260928-1245-M, LIV-20260928-1245-K — Moment C des missions 2 de M et K, relances 1
- Expéditeur : coordination. Destinataires : M (`session_015EgUvDUdQDKJrC8snxCeFb`) ; K (`session_01TsxmU9TyRUTBy3aQdZaDYk`).
- Objet : M — verdict de la mission 2 (`revues/2026-09-28-moment-C-mission2-M.md`) : M2-M-1 à M2-M-4 à corriger
  (effacement sécurisé activé par la coordination), décision M2-M-5 (suite de R-31), mineurs, réponse M-5 ;
  K — verdict de la mission 2 (`revues/2026-09-28-moment-C-mission2-K.md`) : bloquant M2-K-1 (régression de sécurité),
  M2-K-2 (HTTPS toujours exigé, décision de la coordination), M2-K-3, précisions de N maintenant et de M après
  l'intégration de M (D2-10 révisée), réponses K-8 à K-10, mineurs. Base : `a3da923`.
- Mécanisme : déclencheurs (`create_trigger`), tirés, vérifiés (`list_triggers`), supprimés.
- Preuve : M `trig_016ntu3k2h2mG3FZ6Dx3NEhw`, `ROUTINE_RUN_STATUS_SUCCEEDED`, `fired_at = 2026-09-28T12:29:18.438276015Z`,
  `session_id = cse_015EgUvDUdQDKJrC8snxCeFb` ; K `trig_01JhWMAb61tUBDDkxtLJfxdn`, `ROUTINE_RUN_STATUS_SUCCEEDED`,
  `fired_at = 2026-09-28T12:29:19.100463696Z`, `session_id = cse_01TsxmU9TyRUTBy3aQdZaDYk`.
- Résultat : **livrées**. Accusés de réception : attendus dans les fiches.

### LIV-20260928-1305-L — Intégration de L, lancement de sa mission 2
- Expéditeur : coordination. Destinataire : `session_01WV9zLd5KwnconcqgEiE3gR`, branche `claude/chantier-l-formats`.
- Objet : L intégré (fusion `04c80c2` ; revue de la relance 4 « L peut être intégré en l'état ») ; CH-37 résolu ; L-4
  reportée ; L-5 répondue (REP-20260928-1300-L-5) ; **mission 2** lancée (FMT-3 présentations, classeurs modèles,
  contenu actif des classeurs, formules écrites comme texte ; lecture XLSX par `imports/xlsx.ts`, écriture par
  `xlsx-sheet.ts`) ; suite R4-L-1. Base : `bf6d8f6`.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`get_trigger`), supprimé.
- Preuve : `trig_01HNza9rPqCxwqQefyn9T6F3`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`,
  `fired_at = 2026-09-28T12:47:21.334906993Z`, `session_id = cse_01WV9zLd5KwnconcqgEiE3gR`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### LIV-20260928-1320-M — Relance 2 de la mission 2 de M
- Expéditeur : coordination. Destinataire : `session_015EgUvDUdQDKJrC8snxCeFb`, branche `claude/chantier-m-fournisseurs`.
- Objet : moment C de la relance 1 de la mission 2 (tête `1072359`) ; M2R1-M-1 à corriger (contrôle de l'accord
  d'enregistrement avant chaque partie d'une extraction) ; décision M2R1-M-2 (résultat reçu après le retrait non
  conservé, suite de R-31) ; M2R1-M-3 à M2R1-M-5 ; demande M-5 corrigée avec les décisions de la coordination (règles
  d'accès des 13 méthodes `recordings.*` et des deux méthodes « toujours permises »). Base : `a352103`.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`get_trigger`), supprimé.
- Preuve : `trig_01MEdJtmMSUCQ2QyZinG5ZrN`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`,
  `fired_at = 2026-09-28T13:00:38.699698779Z`, `session_id = cse_015EgUvDUdQDKJrC8snxCeFb`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### LIV-20260928-1335-N — Relance 1 de la mission 2 de N
- Expéditeur : coordination. Destinataire : `session_01PxEk2xhamsWWerisv9LeeM`, branche `claude/chantier-n-extensions-code`.
- Objet : moment C de la mission 2 (tête `b7dc725`, revue `revues/2026-09-28-moment-C-mission2-N.md`) ; à corriger :
  M2-N-1 (accord « local » enregistré par origine, nouvel accord exigé quand une origine accordée passe à `local` :
  décision de la coordination), M2-N-2 (e2e instable), M2-N-3 (modèle à partie illisible porteuse de métadonnées :
  constat bloquant), M2-N-4 (durée d'exécution suspendue pendant le choix de fichier) ; mineurs M2-N-5 à M2-N-12 ;
  N-5 répondue (REP-20260928-1330-N-5). Base : `1d9d72a`.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`get_trigger`), supprimé.
- Preuve : `trig_01HiZS1owWAEbFoD2oQ7NkM8`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`,
  `fired_at = 2026-09-28T13:30:45.065485966Z`, `session_id = cse_01PxEk2xhamsWWerisv9LeeM`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### LIV-20260928-1335-K — Mission 2 de K intégrée ; relance 2 de la mission 2
- Expéditeur : coordination. Destinataire : `session_01TsxmU9TyRUTBy3aQdZaDYk`, branche `claude/chantier-k-collaboration`.
- Objet : mission 2 intégrée (fusion `367ac74`, revue `revues/2026-09-28-moment-C-mission2r1-K.md` ; migration
  `sync.0001_point` figée) ; M2R1-K-1 (décision : « visible » = même règle que la liste des projets), M2R1-K-2 (http
  seulement vers les littéraux de la boucle locale), M2R1-K-3, M2R1-K-4 ; confirmation « Lire un objet » pour copier le
  fichier d'un document ou d'une réunion ; précisions de M après l'intégration de M. Base : `1d9d72a`.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`get_trigger`), supprimé.
- Preuve : `trig_01RfGcjpPLRrBdWRMiGrmGj8`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`,
  `fired_at = 2026-09-28T13:30:45.800781754Z`, `session_id = cse_01TsxmU9TyRUTBy3aQdZaDYk`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### LIV-20260928-1355-M — Mission 2 de M intégrée ; relance 3 de la mission 2
- Expéditeur : coordination. Destinataire : `session_015EgUvDUdQDKJrC8snxCeFb`, branche `claude/chantier-m-fournisseurs`.
- Objet : mission 2 intégrée (fusion `f523345`, revue `revues/2026-09-28-moment-C-mission2r2-M.md` ; migration
  `recordings.0001_init` figée) ; M2R2-M-2 (décision : retrait puis nouvel accord pendant un envoi, résultat non
  conservé), M2R2-M-3, M2R2-M-4 ; M2R2-M-1 (décision : `recordings.sendAllowed` en lecture, portée projet) ; règle
  commune `isLoopbackHost` : `*.localhost` hors du poste (signalé par la revue de K). Base : `be4694a`.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`get_trigger`), supprimé.
- Preuve : `trig_01W3yxiv5Se4Rg7JQYhy7ABe`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`,
  `fired_at = 2026-09-28T14:01:44.111135310Z`, `session_id = cse_015EgUvDUdQDKJrC8snxCeFb`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### LIV-20260928-1355-K — Précisions d'accès des méthodes de M (complément de la relance 2)
- Expéditeur : coordination. Destinataire : `session_01TsxmU9TyRUTBy3aQdZaDYk`, branche `claude/chantier-k-collaboration`.
- Objet : M intégré ; liste exacte des précisions (17 méthodes : 16 `recordings.*` dont `sendAllowed`, plus
  `providers.transcribe`) ; tests (liste nommée, recensement sans règle par défaut, essai E25 en mode équipe) ;
  `isLiteralLoopback` à remplacer plus tard par la règle commune de M. Base : `be4694a`.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`get_trigger`), supprimé.
- Preuve : `trig_01B1mCxtHF4b51XrNrqUNTZB`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`,
  `fired_at = 2026-09-28T14:01:44.996329680Z`, `session_id = cse_01TsxmU9TyRUTBy3aQdZaDYk`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### LIV-20260928-1410-L — Relance 1 de la mission 2 de L
- Expéditeur : coordination. Destinataire : `session_01WV9zLd5KwnconcqgEiE3gR`, branche `claude/chantier-l-formats`.
- Objet : moment C de la mission 2 (tête `b0fc457`, revue `revues/2026-09-28-moment-C-mission2-L.md`) ; à corriger :
  M2-L-1 à M2-L-8 (noms `_pos.` du modèle, mémoire non bornée, actions PowerPoint, contenu actif Excel sur le contenu,
  ligne de liste, métadonnées restantes, test de N transmis à N, mutations non détectées) ; recommandés M2-L-9 à
  M2-L-11 ; borne de `readSheet` posée par la coordination ; L-6 répondue (REP-20260928-1410-L-6). Base : `fe12dcf`.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`get_trigger`), supprimé.
- Preuve : `trig_01HS1iB7fJwhc65iBXnyvd6B`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`,
  `fired_at = 2026-09-28T14:12:10.872662158Z`, `session_id = cse_01WV9zLd5KwnconcqgEiE3gR`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### LIV-20260928-1410-N — Complément de la relance 1 de la mission 2 de N (P-9 avec L)
- Expéditeur : coordination. Destinataire : `session_01PxEk2xhamsWWerisv9LeeM`, branche `claude/chantier-n-extensions-code`.
- Objet : test `tests/integration/extensions-formats.test.ts:96` à rendre indépendant de la liste des suffixes
  (13 suffixes avec la mission 2 de L) ; commentaire de `manifest.ts` ; plan bloquant sur tout contenu actif signalé
  par L (classeurs et présentations). Base : `fe12dcf`.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`get_trigger`), supprimé.
- Preuve : `trig_01Sz4tv89Kg61xAJ46btBLde`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`,
  `fired_at = 2026-09-28T14:12:11.613560364Z`, `session_id = cse_01PxEk2xhamsWWerisv9LeeM`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### LIV-20260928-1450-K — Relance 2 de K intégrée ; relance 3 de la mission 2
- Expéditeur : coordination. Destinataire : `session_01TsxmU9TyRUTBy3aQdZaDYk`, branche `claude/chantier-k-collaboration`.
- Objet : relance 2 et complément intégrés (fusion `8c384fe`, revue `revues/2026-09-28-moment-C-mission2r2-K.md`) ;
  décisions M2R2-K-2 (`localhost` contacté par `127.0.0.1`), M2R2-K-5 (règles uniques de boucle locale), M2R2-K-3
  (cible des identifiants `recordings.*` demandée d'abord au module) ; M2R2-K-1 (tests). Base : `66f22b3`.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`get_trigger`), supprimé.
- Preuve : `trig_01FWSyTbRUySQSeysnRaX4MD`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`,
  `fired_at = 2026-09-28T15:37:29.555577488Z`, `session_id = cse_01TsxmU9TyRUTBy3aQdZaDYk`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### LIV-20260928-1450-M — Relance 3 de M intégrée ; relance 4 de la mission 2
- Expéditeur : coordination. Destinataire : `session_015EgUvDUdQDKJrC8snxCeFb`, branche `claude/chantier-m-fournisseurs`.
- Objet : relance 3 intégrée (fusion `720cbd9`, revue `revues/2026-09-28-moment-C-mission2r3-M.md`) ; décision
  M2R3-M-4 (donnée supprimée pendant son envoi : résultat non conservé) ; M2R3-M-1, -2, -3, -5 ; jeton d'accord lié au
  compte émetteur (M2R2-K-4). Base : `66f22b3`.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`get_trigger`), supprimé.
- Preuve : `trig_01CvLxSWvds5SfTVZG2gWS8W`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`,
  `fired_at = 2026-09-28T15:37:30.234276155Z`, `session_id = cse_015EgUvDUdQDKJrC8snxCeFb`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### LIV-20260928-1545-L — Relance 2 de la mission 2 de L
- Expéditeur : coordination. Destinataire : `session_01WV9zLd5KwnconcqgEiE3gR`, branche `claude/chantier-l-formats`.
- Objet : moment C de la relance 1 (tête `609ac13`, revue `revues/2026-09-28-moment-C-mission2r1-L.md`) ; à corriger :
  M2R1-L-1 (borne en caractères), M2R1-L-2 (motif quadratique), M2R1-L-3 (`a:hlinkMouseOver`), M2R1-L-4 (parties non
  nommées `*.xml`) ; recommandés M2R1-L-5 à M2R1-L-8. Base : `105bd29`.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`get_trigger`), supprimé.
- Preuve : `trig_01BywwKNLoaaoArYJ6sK3sSM`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`,
  `fired_at = 2026-09-28T15:38:37.999846551Z`, `session_id = cse_01WV9zLd5KwnconcqgEiE3gR`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### LIV-20260928-1605-N — Mission 2 de N intégrée ; relance 2 de la mission 2
- Expéditeur : coordination. Destinataire : `session_01PxEk2xhamsWWerisv9LeeM`, branche `claude/chantier-n-extensions-code`.
- Objet : mission 2 intégrée (fusion `27098fa`, revue `revues/2026-09-28-moment-C-mission2r1-N.md` ; migration
  `extensions.0003_x3` figée) ; décision M2R1-N-1 (élargissement jugé sur la version en service) ; M2R1-N-2 à
  M2R1-N-5 ; date fixe des paquets de test (test instable E6). Base : `8b5107d`.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`get_trigger`), supprimé.
- Preuve : `trig_01QSUmMbGqaEt95UAWuNetAT`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`,
  `fired_at = 2026-09-28T16:00:24.346757172Z`, `session_id = cse_01PxEk2xhamsWWerisv9LeeM`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### LIV-20260928-1705-K — Relance 3 de K intégrée ; relance 4 de la mission 2
- Expéditeur : coordination. Destinataire : `session_01TsxmU9TyRUTBy3aQdZaDYk`, branche `claude/chantier-k-collaboration`.
- Objet : relance 3 intégrée (fusion `5d13d02`, revue `revues/2026-09-28-moment-C-mission2r3-K.md`) ; décisions
  M2R3-K-1 (assistant = permission du projet, limite écrite), M2R3-K-3 (point sur `127.0.0.1` pour `localhost`),
  M2R3-K-2 (cible prudente) ; `checkBoundAddress` sur `addresses.ts` ; M2R3-K-4, M2R3-K-5. Base : `63a330c`.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`get_trigger`), supprimé.
- Preuve : `trig_01CkaLTGtKF4QDfjUaXxEVxP`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`,
  `fired_at = 2026-09-28T17:05:56.206149526Z`, `session_id = cse_01TsxmU9TyRUTBy3aQdZaDYk`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### LIV-20260928-1725-L — Relance 3 de la mission 2 de L
- Expéditeur : coordination. Destinataire : `session_01WV9zLd5KwnconcqgEiE3gR`, branche `claude/chantier-l-formats`.
- Objet : moment C de la relance 2 (tête `fdc2863`, revue `revues/2026-09-28-moment-C-mission2r2-L.md`) ; à corriger :
  M2R2-L-1 (casse des noms de parties, `.rels` hors `_rels/`), M2R2-L-2 (quatre motifs quadratiques), M2R2-L-3 (budget
  de caractères ODF par partie), M2R2-L-4 (plages calculées indexées) ; recommandés M2R2-L-5 à M2R2-L-10 ; parcours
  itératif du lecteur XLSX commun fait par la coordination. Base : `de868f7`.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`get_trigger`), supprimé.
- Preuve : `trig_01UjrN8QaoX86AYnQvAXbvLU`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`,
  `fired_at = 2026-09-28T17:27:49.213062120Z`, `session_id = cse_01WV9zLd5KwnconcqgEiE3gR`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### LIV-20260928-1745-N — Relance 2 de N intégrée ; relance 3 de la mission 2
- Expéditeur : coordination. Destinataire : `session_01PxEk2xhamsWWerisv9LeeM`, branche `claude/chantier-n-extensions-code`.
- Objet : relance 2 intégrée (fusion `360c1af`, revue `revues/2026-09-28-moment-C-mission2r2-N.md`) ; réserves mineures
  M2R2-N-1 à M2R2-N-3 ; dossiers temporaires du parcours de l'hôte (EC-48). Base : `f9a552f`.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`get_trigger`), supprimé.
- Preuve : `trig_01H4KEeDBQHnys2B5zE5JqBn`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`,
  `fired_at = 2026-09-28T17:41:49.360472461Z`, `session_id = cse_01PxEk2xhamsWWerisv9LeeM`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### LIV-20260928-1800-M — Relance 4 de M intégrée ; relance 5 de la mission 2
- Expéditeur : coordination. Destinataire : `session_015EgUvDUdQDKJrC8snxCeFb`, branche `claude/chantier-m-fournisseurs`.
- Objet : relance 4 intégrée (fusion `ac3b764`, revue `revues/2026-09-28-moment-C-mission2r4-M.md`) ; réserves mineures
  M2R4-M-1 (message d'audio supprimé entre émission et remise du jeton) et M2R4-M-2 (tests des libellés PF et PM). Base : `77a86ae`.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`get_trigger`), supprimé.
- Preuve : `trig_01Pg1DtJJyZMxkfSM3mkWzwJ`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`,
  `fired_at = 2026-09-28T17:48:18.245258210Z`, `session_id = cse_015EgUvDUdQDKJrC8snxCeFb`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### LIV-20260928-1845-K — Relance 4 de K intégrée ; relance 5 de la mission 2
- Expéditeur : coordination. Destinataire : `session_01TsxmU9TyRUTBy3aQdZaDYk`, branche `claude/chantier-k-collaboration`.
- Objet : relance 4 intégrée (fusion `6b5b23c`, revue `revues/2026-09-28-moment-C-mission2r4-K.md`) ; réserves mineures
  M2R4-K-1 (tests de `checkBoundAddress`), M2R4-K-2 (hôte « ce poste » non IP, arrêt non géré), M2R4-K-4 (textes,
  facultatif) ; décision M2R4-K-3 (laissé tel quel). Base : `1d555e6`.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`get_trigger`), supprimé.
- Preuve : `trig_01P4u75gkWJLRAmzfjnH8mWo`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`,
  `fired_at = 2026-09-28T18:45:28.768278028Z`, `session_id = cse_01TsxmU9TyRUTBy3aQdZaDYk`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### LIV-20260928-1905-N — Relance 3 de N intégrée ; relance 4 de la mission 2
- Expéditeur : coordination. Destinataire : `session_01PxEk2xhamsWWerisv9LeeM`, branche `claude/chantier-n-extensions-code`.
- Objet : relance 3 intégrée (fusion `dbe2755`, revue `revues/2026-09-28-moment-C-mission2r3-N.md`) ; réserves mineures
  M2R3-N-1 (borne des paramètres : enveloppe comptée) et M2R3-N-4 (tests R5, R6, R9, R10, R12, R14) ; M2R3-N-2, -3, -5
  au choix de N. Base : `a821afa`.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`get_trigger`), supprimé.
- Preuve : `trig_01UnWoJYLSTHgx6CiYivXSaP`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`,
  `fired_at = 2026-09-28T19:06:36.936578670Z`, `session_id = cse_01PxEk2xhamsWWerisv9LeeM`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### LIV-20260928-1920-M — Relance 5 de M intégrée ; relance 6 (dernière) de la mission 2
- Expéditeur : coordination. Destinataire : `session_015EgUvDUdQDKJrC8snxCeFb`, branche `claude/chantier-m-fournisseurs`.
- Objet : relance 5 intégrée (fusion `50845c8`, revue `revues/2026-09-28-moment-C-mission2r5-M.md`, aucune réserve) ;
  suites facultatives M2R5-M-1, M2R5-M-2, M2R5-M-4, M2R5-M-5 ; bilan de la mission 2 pour la clôture. Base : `2547e48`.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`get_trigger`), supprimé.
- Preuve : `trig_0147Wu1uzM3pMRfpSZf7rE1s`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`,
  `fired_at = 2026-09-28T19:18:50.267968403Z`, `session_id = cse_015EgUvDUdQDKJrC8snxCeFb`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### LIV-20260928-1930-L — Relance 4 de la mission 2 de L
- Expéditeur : coordination. Destinataire : `session_01WV9zLd5KwnconcqgEiE3gR`, branche `claude/chantier-l-formats`.
- Objet : revue de la relance 3 (`revues/2026-09-28-moment-C-mission2r3-L.md`, « à corriger ») ; préalables M2R3-L-1
  (parties binaires lues comme XML), M2R3-L-2 (exclusion des images, casse Unicode), M2R3-L-3 (contenu actif repéré
  par relation et type) ; recommandés M2R3-L-5 à M2R3-L-7, M2R3-L-9, EC-49. Base : `a5ba245`.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`get_trigger`), supprimé.
- Preuve : `trig_018eWZtfVH18HQPaZ95bBCTy`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`,
  `fired_at = 2026-09-28T19:28:20.747486831Z`, `session_id = cse_01WV9zLd5KwnconcqgEiE3gR`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### LIV-20260928-1945-K — Relance 5 de K intégrée ; relance 6 (dernière) de la mission 2
- Expéditeur : coordination. Destinataire : `session_01TsxmU9TyRUTBy3aQdZaDYk`, branche `claude/chantier-k-collaboration`.
- Objet : relance 5 intégrée (fusion `1b36e99`, revue `revues/2026-09-28-moment-C-mission2r5-K.md`) ; réserve mineure
  M2R5-K-1 (test du gestionnaire d'erreur indépendant du poste) ; M2R5-K-2 facultatif ; bilan de la mission 2 pour la
  clôture. Base : `108b637`.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`get_trigger`), supprimé.
- Preuve : `trig_01Eo1A9NeKxvHa4sGVyuQRVs`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`,
  `fired_at = 2026-09-28T19:46:04.728247800Z`, `session_id = cse_01TsxmU9TyRUTBy3aQdZaDYk`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### LIV-20260928-2015-N — Relance 4 de N intégrée ; relance 5 (dernière) de la mission 2
- Expéditeur : coordination. Destinataire : `session_01PxEk2xhamsWWerisv9LeeM`, branche `claude/chantier-n-extensions-code`.
- Objet : relance 4 intégrée (fusion `dd14b9d`, revue `revues/2026-09-28-moment-C-mission2r4-N.md`) ; réserves mineures
  M2R4-N-1 (motif contournable par `RegExp.prototype.exec`, fiche inexacte) et M2R4-N-2 (tests) ; M2R4-N-3 au choix ;
  bilan de la mission 2 pour la clôture. Base : `cdc59c5`.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`get_trigger`), supprimé.
- Preuve : `trig_011vtd4QF4hgeWxzMmWaukuB`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`,
  `fired_at = 2026-09-28T20:14:16.480889676Z`, `session_id = cse_01PxEk2xhamsWWerisv9LeeM`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### LIV-20260928-2030-M — Relance 6 de M intégrée ; complément de clôture de la mission 2
- Expéditeur : coordination. Destinataire : `session_015EgUvDUdQDKJrC8snxCeFb`, branche `claude/chantier-m-fournisseurs`.
- Objet : relance 6 intégrée (fusion `615d1a2`, revue `revues/2026-09-28-moment-C-mission2r6-M.md`) ; mission 2 proposée
  à la clôture ; réserves de rédaction M2R6-M-1 (bilan, essai E45a en test), M2R6-M-2 (bilan), M2R6-M-3 (cause de
  « fichier audio introuvable » ou commentaire du contrat). Base : `b4aaa31`.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`get_trigger`), supprimé.
- Preuve : `trig_019fQdU9eeeeMXXtXtH7UN2o`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`,
  `fired_at = 2026-09-28T20:27:07.639101483Z`, `session_id = cse_015EgUvDUdQDKJrC8snxCeFb`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### LIV-20260928-2035-L — Relance 5 de la mission 2 de L
- Expéditeur : coordination. Destinataire : `session_01WV9zLd5KwnconcqgEiE3gR`, branche `claude/chantier-l-formats`.
- Objet : revue de la relance 4 (`revues/2026-09-28-moment-C-mission2r4-L.md`, « à corriger ») ; préalables M2R4-L-1
  (`_RELS/` : drapeau `i`), M2R4-L-2 (b) (borne avant `[Content_Types].xml` et les dessins), M2R4-L-3 (N20), en un
  commit poussé d'abord ; suite d'EC-49 ensuite. Base : `eb4d777`.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`get_trigger`), supprimé.
- Preuve : `trig_01GdviCsRNvd3mhTBWw8zWH5`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`,
  `fired_at = 2026-09-28T20:35:28.675372191Z`, `session_id = cse_01WV9zLd5KwnconcqgEiE3gR`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### LIV-20260928-2045-K — Relance 6 de K intégrée ; complément de clôture de la mission 2
- Expéditeur : coordination. Destinataire : `session_01TsxmU9TyRUTBy3aQdZaDYk`, branche `claude/chantier-k-collaboration`.
- Objet : relance 6 intégrée (fusion `b556182`, revue `revues/2026-09-28-moment-C-mission2r6-K.md`) ; mission 2 proposée
  à la clôture ; M2R6-K-1 (`[]` sous TLS), M2R6-K-2 (cinq textes du bilan), M2R6-K-3 facultatif. Base : `a689ae5`.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`get_trigger`), supprimé.
- Preuve : `trig_01EVCqMG5P8EzkQkYmEYm6QM`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`,
  `fired_at = 2026-09-28T20:45:01.698959967Z`, `session_id = cse_01TsxmU9TyRUTBy3aQdZaDYk`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### LIV-20260928-2140-N — Relance 5 de N intégrée ; complément de clôture de la mission 2
- Expéditeur : coordination. Destinataire : `session_01PxEk2xhamsWWerisv9LeeM`, branche `claude/chantier-n-extensions-code`.
- Objet : relance 5 intégrée (fusion `c733179`, revue `revues/2026-09-28-moment-C-mission2r5-N.md`) ; mission 2 (X3
  partie 1) achevée, clôture proposée au propriétaire ; réserves M2R5-N-1 (`Object.prototype.toJSON`, message de fin
  réécrit) et M2R5-N-2 (règle du nom écrite deux fois). Base : `e70c6a8`.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`get_trigger`), supprimé.
- Preuve : `trig_01Q6mDSXybbxGKgoiSRBZdTH`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`,
  `fired_at = 2026-09-28T21:41:37.724476966Z`, `session_id = cse_01PxEk2xhamsWWerisv9LeeM`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### LIV-20260928-2140-M — Complément de clôture de M intégré ; mission 2 achevée
- Expéditeur : coordination. Destinataire : `session_015EgUvDUdQDKJrC8snxCeFb`, branche `claude/chantier-m-fournisseurs`.
- Objet : complément intégré (fusion `7853827`, revue `revues/2026-09-28-moment-C-mission2r7-M.md`) ; mission 2 achevée,
  clôture proposée au propriétaire ; seule correction de rédaction M2R7-M-1. Base : `e70c6a8`.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`get_trigger`), supprimé.
- Preuve : `trig_018gvnGWQJ2vc3tTKbwvhC1z`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`,
  `fired_at = 2026-09-28T21:41:38.343909453Z`, `session_id = cse_015EgUvDUdQDKJrC8snxCeFb`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### LIV-20260928-2140-K — Complément de clôture de K intégré ; mission 2 achevée
- Expéditeur : coordination. Destinataire : `session_01TsxmU9TyRUTBy3aQdZaDYk`, branche `claude/chantier-k-collaboration`.
- Objet : complément intégré (fusion `6b24e9e`, revue `revues/2026-09-28-moment-C-mission2r7-K.md`) ; mission 2 achevée,
  clôture proposée au propriétaire ; aucune demande de code ; informations pour une mission 3. Base : `e70c6a8`.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`get_trigger`), supprimé.
- Preuve : `trig_01Ladfi1xYXfhaxb4n3M2MQi`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`,
  `fired_at = 2026-09-28T21:41:39.002217764Z`, `session_id = cse_01TsxmU9TyRUTBy3aQdZaDYk`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### LIV-20260928-2150-L — Relance 6 de la mission 2 de L
- Expéditeur : coordination. Destinataire : `session_01WV9zLd5KwnconcqgEiE3gR`, branche `claude/chantier-l-formats`.
- Objet : revue de la relance 5 (`revues/2026-09-28-moment-C-mission2r5-L.md`, « à corriger ») ; préalable M2R5-L-1
  (`_rels/.rels` de la racine, régression) et M2R5-L-5 ; EC-49 : M2R5-L-2 (blancs avant la racine), M2R5-L-3 (refus de
  modèles plausibles ; borne du texte produit), M2R5-L-6 (tests par adaptateur). Base : `4573171`.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`get_trigger`), supprimé.
- Preuve : `trig_01LqCMF1pRMQuAcPdF4nQj6J`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`,
  `fired_at = 2026-09-28T21:43:09.817835377Z`, `session_id = cse_01WV9zLd5KwnconcqgEiE3gR`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### LIV-20260928-2300-N — Complément de clôture de N intégré ; mission 2 achevée
- Expéditeur : coordination. Destinataire : `session_01PxEk2xhamsWWerisv9LeeM`, branche `claude/chantier-n-extensions-code`.
- Objet : complément intégré (fusion `34d66b4`, revue `revues/2026-09-28-moment-C-mission2r6-N.md`) ; mission 2 (X3 partie
  1) achevée, clôture proposée au propriétaire ; correction de rédaction M2R6-N-1 ; M2R6-N-2 pour la prochaine mission.
  Base : `4b9b269`.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`get_trigger`), supprimé.
- Preuve : `trig_018bTnP3V1MnN3FA44VULh42`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`,
  `fired_at = 2026-09-28T23:00:46.572791081Z`, `session_id = cse_01PxEk2xhamsWWerisv9LeeM`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### LIV-20260929-0010-L — Mission 2 de L intégrée ; mission 2 achevée
- Expéditeur : coordination. Destinataire : `session_01WV9zLd5KwnconcqgEiE3gR`, branche `claude/chantier-l-formats`.
- Objet : relance 6 intégrée (fusion `da2e6d4`, revue `revues/2026-09-28-moment-C-mission2r6-L.md`) avec les textes L-6 ;
  mission 2 achevée, clôture proposée au propriétaire ; M2R6-L-5 et M2R6-L-7 pour la prochaine mission. Base : `a215458`.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`get_trigger`), supprimé.
- Preuve : `trig_01W8gngUEEpCPGWch5xeSAtm`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`,
  `fired_at = 2026-09-29T00:07:44.986942278Z`, `session_id = cse_01WV9zLd5KwnconcqgEiE3gR`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### R-32 (clôture des missions 2 de K, L, M, N) — sans envoi pour l'instant
- Expéditeur : coordination. Destinataires prévus : sessions K (`session_01TsxmU9TyRUTBy3aQdZaDYk`), L
  (`session_01WV9zLd5KwnconcqgEiE3gR`), M (`session_015EgUvDUdQDKJrC8snxCeFb`), N (`session_01PxEk2xhamsWWerisv9LeeM`).
- Objet : décision du propriétaire R-32 du 2026-09-29 (`reponses/REP-20260929-0725-R-32.md`) : missions 2 closes,
  périmètre des missions seulement ; missions 3 préparées au moment A (non lancées).
- Résultat : **sans envoi** (2026-09-29, revue A3-G-6) : aucune action n'est attendue des sessions avant le lancement ;
  l'avis de clôture sera joint à la livraison de lancement de chaque mission, ou envoyé seul si le propriétaire ne lance
  pas les missions. Les fiches K, L, M, N portent déjà la section « Mission 3 — prévue, non lancée » et une ligne de
  journal de la coordination (P-6).

### LIV-20260929-0830-L — Lancement de la mission 3
- Expéditeur : coordination. Destinataire : `session_01WV9zLd5KwnconcqgEiE3gR`, branche `claude/chantier-l-formats`.
- Objet : Lancement de la mission 3 (points 1, 2, 3, 5, 6 ; point 4 après P3-4). Décisions R-32, R-33 ; plan du moment A version 2.1 (`docs/chantiers/controle/revue-2026-09-29-moment-A-missions3.md`) ; vérification de levée « aucun chevauchement trouvé ». Base : `a68f84d`. Texte exact : `scratchpad/gen/m3/L.txt` de la session de coordination, reproduit dans le déclencheur.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`get_trigger`), supprimé.
- Preuve : `trig_01LSDxkfMWavrMdZ5b5PusPg`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`, `fired_at = 2026-09-29T08:26:26.595775879Z`, `session_id = cse_01WV9zLd5KwnconcqgEiE3gR`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### LIV-20260929-0830-M — Lancement de la mission 3
- Expéditeur : coordination. Destinataire : `session_015EgUvDUdQDKJrC8snxCeFb`, branche `claude/chantier-m-fournisseurs`.
- Objet : Lancement de la mission 3 (points 3 évaluation des moteurs locaux selon R-34, 4, 5, 6 ; points 1, 2 après P3-3 ; point 7 après P3-2) ; décision R-34 transmise mot pour mot. Décisions R-32, R-33, R-34 ; plan du moment A version 2.1 (`docs/chantiers/controle/revue-2026-09-29-moment-A-missions3.md`) ; vérification de levée « aucun chevauchement trouvé ». Base : `a68f84d`. Texte exact : `scratchpad/gen/m3/M.txt` de la session de coordination, reproduit dans le déclencheur.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`get_trigger`), supprimé.
- Preuve : `trig_01E1b1aZ5reVZLw8Sqcd8w7W`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`, `fired_at = 2026-09-29T08:26:27.335956743Z`, `session_id = cse_015EgUvDUdQDKJrC8snxCeFb`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### LIV-20260929-0830-N — Lancement de la mission 3, lot X3 partie 2
- Expéditeur : coordination. Destinataire : `session_01PxEk2xhamsWWerisv9LeeM`, branche `claude/chantier-n-extensions-code`.
- Objet : Lancement de la mission 3, lot X3 partie 2 (points 1, 3 et ADR de `ui.panel` ; point 4 après P3-6 et l'adoption par M de la liste commune ; point 5 après l'inscription d'un poste par K). Décisions R-32, R-33 ; plan du moment A version 2.1 (`docs/chantiers/controle/revue-2026-09-29-moment-A-missions3.md`) ; vérification de levée « aucun chevauchement trouvé ». Base : `a68f84d`. Texte exact : `scratchpad/gen/m3/N.txt` de la session de coordination, reproduit dans le déclencheur.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`get_trigger`), supprimé.
- Preuve : `trig_01GuvXjUb6DbrzsqzuoMMwUJ`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`, `fired_at = 2026-09-29T08:26:28.036003349Z`, `session_id = cse_01PxEk2xhamsWWerisv9LeeM`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### LIV-20260929-0830-G — Relance du chantier G : mission 2, packs autonomes
- Expéditeur : coordination. Destinataire : `session_01EH1Lst7xDfpzM5mu6YJLm1`, branche `claude/chantier-g-studio-2`.
- Objet : Relance du chantier G : mission 2, packs autonomes (EC-39), après le pré-câblage P3-8 (`1e885a9`). Décisions R-32, R-33 ; plan du moment A version 2.1 (`docs/chantiers/controle/revue-2026-09-29-moment-A-missions3.md`) ; vérification de levée « aucun chevauchement trouvé ». Base : `a68f84d`. Texte exact : `scratchpad/gen/m3/G.txt` de la session de coordination, reproduit dans le déclencheur.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`get_trigger`), supprimé.
- Preuve : `trig_015KNtMzd8ypJ14nHRNTeP7D`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`, `fired_at = 2026-09-29T08:26:28.809027067Z`, `session_id = cse_01EH1Lst7xDfpzM5mu6YJLm1`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### LIV-20260929-0840-L — P3-4 intégré : export des vues débloqué
- Expéditeur : coordination. Destinataire : `session_01WV9zLd5KwnconcqgEiE3gR`, branche `claude/chantier-l-formats`.
- Objet : pré-câblage P3-4 intégré (`f06c566` : table d'une vue `src/core/domain/view-table.ts`, `ListView` qui la consomme, point d'extension `FeatureModule.viewActions`) ; point 4 de la mission 3 débloqué (`documents.exportView`, action « Exporter » de L). Base : `7fc71f9`. Texte exact reproduit dans le déclencheur.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`get_trigger`), supprimé.
- Preuve : `trig_01DJyGe7DwRz4iUSHGw1dqre`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`, `fired_at = 2026-09-29T08:36:35.139891631Z`, `session_id = cse_01WV9zLd5KwnconcqgEiE3gR`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### LIV-20260929-0850-M — P3-3 intégré : capture du micro et panneau de réunion débloqués
- Expéditeur : coordination. Destinataire : `session_015EgUvDUdQDKJrC8snxCeFb`, branche `claude/chantier-m-fournisseurs`.
- Objet : pré-câblage P3-3 intégré (`0f013bd` : micro armé par le module `recordings` via `ctx.media`, écriture en flux `createAppendWriter`/`publishPartialFile`, transport des `Uint8Array`, point d'extension `FeatureModule.meetingPanels`, source audio simulée de l'e2e) ; points 1 et 2 de la mission 3 débloqués ; révision de D3-6 c (propositions d'IA de la réunion affichées dans le panneau de M) ; l'évaluation R-34 reste prioritaire. Base : `adc8c5c`. Texte exact : `scratchpad/gen/m3/M_p33.final.txt` de la session de coordination, reproduit dans le déclencheur.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`get_trigger`), supprimé.
- Preuve : `trig_015j4FvwttynWgw6tv5cGAay`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`, `fired_at = 2026-09-29T08:45:51.352549184Z`, `session_id = cse_015EgUvDUdQDKJrC8snxCeFb`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### LIV-20260929-0850-K — Lancement partiel de la mission 3 (parties sans pré-câblage)
- Expéditeur : coordination. Destinataire : `session_01TsxmU9TyRUTBy3aQdZaDYk`, branche `claude/chantier-k-collaboration`.
- Objet : lancement de la mission 3 sur les parties qui ne dépendent pas de P3-1 ni de P3-2 (D3-9 révisé, périmètre inchangé) : point 5 (suites de la mission 2), point 6 (précisions d'accès des méthodes neuves, à mesure des demandes transmises), ADR préparatoire (état initial de l'espace d'équipe, coffre illisible A3L-4, méthode de lecture `sync.*` A3L-3, compte d'une exécution planifiée, **demandes précises pour P3-1 et P3-2**). Points 1 à 4 : après P3-1, P3-2 et leur revue indépendante. Avis de clôture R-32 joint. Décisions R-32, R-33 ; plan du moment A version 2.1 ; vérification de levée « aucun chevauchement trouvé ». Base : `adc8c5c`. Texte exact : `scratchpad/gen/m3/K.final.txt` de la session de coordination, reproduit dans le déclencheur.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`get_trigger`), supprimé.
- Preuve : `trig_018MK5XePJ7HaxDhGcvMjm9i`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`, `fired_at = 2026-09-29T08:45:52.149912600Z`, `session_id = cse_01TsxmU9TyRUTBy3aQdZaDYk`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### LIV-20260929-0935-N — Réponses N-6 et N-7 ; pré-câblage P3-7 ; demande des besoins pour P3-6
- Expéditeur : coordination. Destinataire : `session_01PxEk2xhamsWWerisv9LeeM`, branche `claude/chantier-n-extensions-code`.
- Objet : REP-20260929-0925-N-6 (revue de l'ADR-N8 : « à corriger avant implémentation », bloquants ADRN8-1 et ADRN8-2 ; option B écartée, C refusée ; P3-7 pré-câblé `0f03521` ; choix réversibles : déclenchement sur demande, liens limités au projet, `ui.render` seulement depuis le panneau) ; REP-20260929-0905-N-7 et REP-20260929-0945-K-11 (d) (règle du compte retenue ; arrêt d'office non exigé ; inscriptions à l'intégration ; `files.choose` refusé en exécution planifiée) ; demande d'une ADR courte du point 4 avec les besoins précis pour P3-6. Base : `2f919e8`. Texte exact : `scratchpad/gen/m3/N_n6n7.txt` de la session de coordination, reproduit dans le déclencheur.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`get_trigger`), supprimé.
- Preuve : `trig_01EF3Sb62ysB541jg4xCcDvy`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`, `fired_at = 2026-09-29T09:15:47.760925866Z`, `session_id = cse_01PxEk2xhamsWWerisv9LeeM`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### LIV-20260929-0955-K — Réponse K-11 ; précisions d'accès reçues
- Expéditeur : coordination. Destinataire : `session_01TsxmU9TyRUTBy3aQdZaDYk`, branche `claude/chantier-k-collaboration`.
- Objet : REP-20260929-0945-K-11 ((a), (b), (c) retenues ; (d) non retenue telle quelle, règle de N ; (e) base du pré-câblage, écart connu : plusieurs transactions par appel de premier niveau) ; précisions d'accès du point 6 à traiter à mesure (L `documents.exportView` ; G `packs.*` ; N panneaux à venir ; M capture à venir). Base : `2f919e8`. Texte exact : `scratchpad/gen/m3/K_k11.txt` de la session de coordination, reproduit dans le déclencheur.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`get_trigger`), supprimé.
- Preuve : `trig_01PFbZPUJHGRDPn1Aa2TvGif`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`, `fired_at = 2026-09-29T09:15:48.421876595Z`, `session_id = cse_01TsxmU9TyRUTBy3aQdZaDYk`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### LIV-20260929-1030-G — Mission 2 intégrée ; relance 1 de la mission 2
- Expéditeur : coordination. Destinataire : `session_01EH1Lst7xDfpzM5mu6YJLm1`, branche `claude/chantier-g-studio-2`.
- Objet : mission 2 intégrée `66c9be8` (moment C ; revue `revues/2026-09-29-moment-C-mission2-G.md`, intégrable sous réserves) ; relance 1 : M2-G-1 à M2-G-3 (réserves), M2-G-4 à M2-G-11 (mineurs ; M2-G-6 : empreinte sur toute l'enveloppe sauf `checksum`, choix réversible de la coordination), M2-G-12 écrit comme limite. Base : `9e3aba1`. Texte exact : `scratchpad/gen/m3/G_r1.txt` de la session de coordination, reproduit dans le déclencheur.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`get_trigger`), supprimé.
- Preuve : `trig_0138oLyaGkcJypEkBasKx1Rc`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`, `fired_at = 2026-09-29T09:42:10.047430896Z`, `session_id = cse_01EH1Lst7xDfpzM5mu6YJLm1`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### LIV-20260929-1031-M — P3-2 revu et corrigé : point 7 débloqué
- Expéditeur : coordination. Destinataire : `session_015EgUvDUdQDKJrC8snxCeFb`, branche `claude/chantier-m-fournisseurs`.
- Objet : pré-câblage P3-2 revu (`revues/2026-09-29-precablage-P3-1-P3-2.md`, P3-2 utilisable par M sous les réserves P31-13 à P31-15) et corrigé `f9121cb` ; point 7 (écritures des connecteurs et de l'assistant dans `runServiceOperation`, compte qui a configuré ou lancé l'opération) ; P31-15 (simulation dans l'opération de service, ligne par ligne, `FORBIDDEN` gardé) ; capture sur déclaration explicite (information : secrets couverts par la règle commune, `externalMethods` à déclarer, `newEntityId`). R-34 reste prioritaire. Base : `f9121cb`. Texte exact : `scratchpad/gen/m3/M_p7.final.txt` de la session de coordination, reproduit dans le déclencheur.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`get_trigger`), supprimé.
- Preuve : `trig_017SbjuWm6LcTheErZxZDAPU`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`, `fired_at = 2026-09-29T10:31:28.595663403Z`, `session_id = cse_015EgUvDUdQDKJrC8snxCeFb`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### LIV-20260929-1120-K — P3-1 et P3-2 revus, corrigés et vérifiés : points 1 à 4 débloqués
- Expéditeur : coordination. Destinataire : `session_01TsxmU9TyRUTBy3aQdZaDYk`, branche `claude/chantier-k-collaboration`.
- Objet : pré-câblages P3-1 et P3-2 revus (`revues/2026-09-29-precablage-P3-1-P3-2.md`), corrigés (`f9121cb`), vérifiés (levée sous réserves, `revues/2026-09-29-precablage-P3-1-P3-2-levee.md`) et réserves traitées (`6d7cbc0`) : points 1 à 4 débloqués avec les obligations P31-4, P31-5, P31-6, P31-10 et les consignes de la levée ; décision des écritures de service sur toutes les écritures du noyau ; précisions d'accès N-8, M-6 (1), rappels L-7 et G (demande 5) ; P36-1, P36-2 (point ouvert pour K), P36-13, LP36-4, M2-G-12 (information). Base : `6d7cbc0`. Texte exact : `scratchpad/gen/m3/K_p31.final.txt` de la session de coordination, reproduit dans le déclencheur.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`get_trigger`), supprimé.
- Preuve : `trig_01M181km1RepXR9Rhw2KtpjG`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`, `fired_at = 2026-09-29T11:19:53.624022198Z`, `session_id = cse_01TsxmU9TyRUTBy3aQdZaDYk`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### LIV-20260929-1135-N — P3-6 revu, corrigé et vérifié : point 4 débloqué
- Expéditeur : coordination. Destinataire : `session_01PxEk2xhamsWWerisv9LeeM`, branche `claude/chantier-n-extensions-code`.
- Objet : pré-câblage P3-6 revu (`revues/2026-09-29-precablage-P3-6.md`), corrigé (`9efd5d0`) et vérifié (levée sous réserves, `revues/2026-09-29-precablage-P3-6-levee.md`, réserves traitées `1637dce`) : point 4 débloqué (forme des appels, `baseRev` lue par l'extension, `ServiceOperation.label`, `applyByPolicy` et ses refus, `accept`/`reject` interdits dans une opération de service) ; `templateExtensions()` élargi (mission 3 de L) ; N-8 transmis à K. Base : `1637dce`. Texte exact : `scratchpad/gen/m3/N_p36.final.txt` de la session de coordination, reproduit dans le déclencheur.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`get_trigger`), supprimé.
- Preuve : `trig_01MjvXucFMteuVBSgeDTGxkS`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`, `fired_at = 2026-09-29T11:34:08.348735915Z`, `session_id = cse_01PxEk2xhamsWWerisv9LeeM`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### LIV-20260929-1135-M — Réponse M-6 ; complément au point 7
- Expéditeur : coordination. Destinataire : `session_015EgUvDUdQDKJrC8snxCeFb`, branche `claude/chantier-m-fournisseurs`.
- Objet : REP-20260929-1050-M-6 (précision d'accès transmise à K ; libellés du journal ; rapport R-34 présenté au propriétaire, choix du modèle et ouverture des hôtes réservés au propriétaire, aucune intégration avant son choix) ; complément P31-15 (ligne isolée, compte de la politique stocké), `outsideOperation`, règle de nommage des secrets, `methods.*` hors décision ; P3-6 : `accept`/`reject` interdits dans une opération de service. Base : `1637dce`. Texte exact : `scratchpad/gen/m3/M_m6.final.txt` de la session de coordination, reproduit dans le déclencheur.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`get_trigger`), supprimé.
- Preuve : `trig_0193zTH81fq2ZSttuHHhFBvF`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`, `fired_at = 2026-09-29T11:34:13.771902223Z`, `session_id = cse_015EgUvDUdQDKJrC8snxCeFb`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### LIV-20260929-1135-L — Mission 3 intégrée ; relance 1 de la mission 3
- Expéditeur : coordination. Destinataire : `session_01WV9zLd5KwnconcqgEiE3gR`, branche `claude/chantier-l-formats`.
- Objet : mission 3 intégrée `65bb0df` (moment C ; revue `revues/2026-09-29-moment-C-mission3-L.md`, intégrable sous réserves) ; L-8 fait ; L-7 transmis à K ; ADR-L3-1 (a) retenue, ADR-L3-2 reçue ; relance 1 : M3-L-1 à M3-L-10 et test sous charge `formats-robustesse-7` ; M3-L-11 à la coordination (EC-51). Base : `1637dce`. Texte exact : `scratchpad/gen/m3/L_r1.final.txt` de la session de coordination, reproduit dans le déclencheur.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`get_trigger`), supprimé.
- Preuve : `trig_012vMLk9QX6n4SNppzTAY4Y2`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`, `fired_at = 2026-09-29T11:34:14.487854061Z`, `session_id = cse_01WV9zLd5KwnconcqgEiE3gR`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### LIV-20260929-1145-G — Relance 1 intégrée ; relance 2 de la mission 2
- Expéditeur : coordination. Destinataire : `session_01EH1Lst7xDfpzM5mu6YJLm1`, branche `claude/chantier-g-studio-2`.
- Objet : relance 1 intégrée `eef6c43` (moment C ; revue `revues/2026-09-29-moment-C-relance1-mission2-G.md`, intégrable sous réserves) ; demande 9 faite (`CATEGORY_LABELS` exporté) ; relance 2 : R1-G-1 et R1-G-2 (réserves), R1-G-3 à R1-G-6 (mineurs), retrait de la copie de `CATEGORY_LABELS`. Base : `eef6c43`. Texte exact : `scratchpad/gen/m3/G_r2.final.txt` de la session de coordination, reproduit dans le déclencheur.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`get_trigger`), supprimé.
- Preuve : `trig_015Wxx82LnnY4mjn5on6FrCx`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`, `fired_at = 2026-09-29T11:42:42.035649987Z`, `session_id = cse_01EH1Lst7xDfpzM5mu6YJLm1`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### LIV-20260929-1205-M — Précision R-34 : évaluation de la transcription locale sur un poste Windows représentatif
- Expéditeur : coordination. Destinataire : `session_015EgUvDUdQDKJrC8snxCeFb`, branche `claude/chantier-m-fournisseurs`.
- Objet : REP-20260929-1200-R-34 (modèle utilisable hors ligne sur un poste Windows bureautique courant sans GPU dédié ; aucun choix sur les seules mesures Linux) ; mission : licences et intégration de whisper.cpp et Vosk, protocole unique (même corpus, même méthode ; vrais enregistrements de réunions en français ; qualité, durée, mémoire maximale, charge du processeur, effet sur les applications bureautiques, taille de l'installateur, fonctionnement sans téléchargement ; 8 Go sans AVX-512), trousse de mesure Windows exécutée par le propriétaire (sessions Cloud Linux ; R-31 : enregistrements et textes gardés sur le poste), préliminaire Linux étiqueté, demande M-8, puis rapport avec recommandation argumentée ; aucune intégration avant le choix du propriétaire. Base : commit de ce suivi. Texte exact : `scratchpad/gen/m3/M_r34w.final.txt` de la session de coordination, reproduit dans le déclencheur (base indiquée : `903d295`).
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`get_trigger`), supprimé.
- Preuve : `trig_019nNrJBe335n4XfWwnbSyPE`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`, `fired_at = 2026-09-29T12:07:48.759798893Z`, `session_id = cse_015EgUvDUdQDKJrC8snxCeFb`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### LIV-20260929-1305-K — Mission 3 intégrée ; relance de la mission 3
- Expéditeur : coordination. Destinataire : `session_01TsxmU9TyRUTBy3aQdZaDYk`, branche `claude/chantier-k-collaboration`.
- Objet : mission 3 intégrée `d1f6784` (moment C ; revue `revues/2026-09-29-moment-C-mission3-K.md`, intégrable sous réserves) ; relance : M3-K-3, M3-K-4 (sécurité), M3-K-1, M3-K-2, M3-K-5, M3-K-6, M3-K-8, mineurs ; EC-52 (ADR audio, transcriptions et conservation en mode équipe) ; précisions d'accès M-6 (1) et M-7 (2) à coder. Base : `d1f6784`. Texte exact : `scratchpad/gen/mc2/liv-K.txt` de la session de coordination, reproduit dans le déclencheur.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`list_triggers`), supprimé.
- Preuve : `trig_012oGvN4RY6pkUwdLU8HRqPK`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`, `fired_at = 2026-09-29T12:56:58.313335256Z`, `session_id = cse_01TsxmU9TyRUTBy3aQdZaDYk`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### LIV-20260929-1305-M — Mission 3 intégrée jusqu'à `aef8c42` ; réponse M-7 ; relance
- Expéditeur : coordination. Destinataire : `session_015EgUvDUdQDKJrC8snxCeFb`, branche `claude/chantier-m-fournisseurs`.
- Objet : mission 3 intégrée `d1f6784` (revue `revues/2026-09-29-moment-C-mission3-M.md`, intégrable sous réserves) ; REP-20260929-1255-M-7 ; relance : M3-M-1 (R-31, prioritaire), M3-M-2, M3-M-3, M3-M-4, mineurs ; test réel du point 7 avec la décision de K ; trousse R-34 inchangée (M-8). Base : `d1f6784`. Texte exact : `scratchpad/gen/mc2/liv-M.txt` de la session de coordination, reproduit dans le déclencheur.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`list_triggers`), supprimé.
- Preuve : `trig_01LQNXmjHCiMQgSTg5tdcYH7`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`, `fired_at = 2026-09-29T12:56:59.076732627Z`, `session_id = cse_015EgUvDUdQDKJrC8snxCeFb`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### LIV-20260929-1305-L — Relance 1 de la mission 3 intégrée ; relance 2
- Expéditeur : coordination. Destinataire : `session_01WV9zLd5KwnconcqgEiE3gR`, branche `claude/chantier-l-formats`.
- Objet : relance 1 intégrée `d1f6784` (revue `revues/2026-09-29-moment-C-relance1-mission3-L.md`, intégrable sous réserves) ; relance 2 : R1-L-1, R1-L-2 (réserves), R1-L-3 à R1-L-10. Base : `d1f6784`. Texte exact : `scratchpad/gen/mc2/liv-L.txt` de la session de coordination, reproduit dans le déclencheur.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`list_triggers`), supprimé.
- Preuve : `trig_01XZ2XmqDj9aZHJhBZbZbGHr`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`, `fired_at = 2026-09-29T12:56:59.810859766Z`, `session_id = cse_01WV9zLd5KwnconcqgEiE3gR`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### LIV-20260929-1305-G — Relance 2 intégrée ; relance 3 de la mission 2
- Expéditeur : coordination. Destinataire : `session_01EH1Lst7xDfpzM5mu6YJLm1`, branche `claude/chantier-g-studio-2`.
- Objet : relance 2 intégrée `d1f6784` (revue `revues/2026-09-29-moment-C-relance2-mission2-G.md`, intégrable sous réserves) ; relance 3 : R2-G-1 (réserve), R2-G-2 à R2-G-5. Base : `d1f6784`. Texte exact : `scratchpad/gen/mc2/liv-G.txt` de la session de coordination, reproduit dans le déclencheur.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`list_triggers`), supprimé.
- Preuve : `trig_01FghyWaJ9DFPpfAE9FZg3BZ`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`, `fired_at = 2026-09-29T12:57:00.558467674Z`, `session_id = cse_01EH1Lst7xDfpzM5mu6YJLm1`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### LIV-20260929-1305-N — Mission 3 à corriger avant intégration ; relance 1 de la mission 3
- Expéditeur : coordination. Destinataire : `session_01PxEk2xhamsWWerisv9LeeM`, branche `claude/chantier-n-extensions-code`.
- Objet : mission 3 non intégrée (revue `revues/2026-09-29-moment-C-mission3-N.md`, bloquant M3-N-1) ; relance 1 : M3-N-1, M3-N-2, M3-N-3, mineurs ; EC-53 (choix réversible de la coordination) ; vérification ciblée de levée avant intégration. Base : `d1f6784`. Texte exact : `scratchpad/gen/mc2/liv-N.txt` de la session de coordination, reproduit dans le déclencheur.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`list_triggers`), supprimé.
- Preuve : `trig_01RWwsgnnhV2MpDdr9cCwaa2`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`, `fired_at = 2026-09-29T12:57:01.307333331Z`, `session_id = cse_01PxEk2xhamsWWerisv9LeeM`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### LIV-20260929-1615-K — Relance de la mission 3 intégrée ; K-12 ; relance suivante
- Expéditeur : coordination. Destinataire : `session_01TsxmU9TyRUTBy3aQdZaDYk`, branche `claude/chantier-k-collaboration`.
- Objet : relance intégrée `09e08ea` (`revues/2026-09-29-levee-relance-mission3-K.md`, levée sous réserves) ; K-12 répondue (REP-20260929-1545-K-12 : audio et transcriptions propres au poste, contrat `stationFileDirs`, retrait générique à coder) ; relance : LK3-1, LK3-2 (réserves), LK3-3 à LK3-10 ; précisions N-8. Base : `09e08ea`. Texte exact : `scratchpad/gen/mc3/liv-K.txt` de la session de coordination, reproduit dans le déclencheur.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`list_triggers`), supprimé.
- Preuve : `trig_0139ETWuy9Pp98tpwJiUn5ij`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`, `fired_at = 2026-09-29T16:10:58.452811657Z`, `session_id = cse_01TsxmU9TyRUTBy3aQdZaDYk`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### LIV-20260929-1615-M — Relance intégrée ; trousse Windows à corriger avant remise ; K-12
- Expéditeur : coordination. Destinataire : `session_015EgUvDUdQDKJrC8snxCeFb`, branche `claude/chantier-m-fournisseurs`.
- Objet : relance intégrée `09e08ea` (`revues/2026-09-29-levee-relance-mission3-M.md`, levée sous réserves) ; trousse Windows revue (`revues/2026-09-29-trousse-windows-M8.md` : à corriger avant remise, TW-1 à TW-19) ; relance produit : LM3-1 (réserve R-31), LM3-2 à LM3-7 ; K-12 : déclaration des données propres au poste. Base : `09e08ea`. Texte exact : `scratchpad/gen/mc3/liv-M.txt` de la session de coordination, reproduit dans le déclencheur.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`list_triggers`), supprimé.
- Preuve : `trig_01Jxsm8CBhEPqjD2UjSh7f2u`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`, `fired_at = 2026-09-29T16:10:59.204311106Z`, `session_id = cse_015EgUvDUdQDKJrC8snxCeFb`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### LIV-20260929-1615-N — Mission 3 intégrée ; relance 2 de la mission 3
- Expéditeur : coordination. Destinataire : `session_01PxEk2xhamsWWerisv9LeeM`, branche `claude/chantier-n-extensions-code`.
- Objet : mission 3 intégrée `09e08ea` (`revues/2026-09-29-levee-relance1-mission3-N.md`, levée sous réserves) ; points signalés pour le propriétaire traités (M3-N-3 : non retenu ; EC-53 plus strict : au propriétaire) ; relance 2 : LN3-1 (réserve), LN3-2 à LN3-4. Base : `09e08ea`. Texte exact : `scratchpad/gen/mc3/liv-N.txt` de la session de coordination, reproduit dans le déclencheur.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`list_triggers`), supprimé.
- Preuve : `trig_01GBFabHcJHr9iTZQ784MRgB`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`, `fired_at = 2026-09-29T16:10:59.958621031Z`, `session_id = cse_01PxEk2xhamsWWerisv9LeeM`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### LIV-20260929-1615-L — Relance 2 de la mission 3 intégrée ; suites mineures
- Expéditeur : coordination. Destinataire : `session_01WV9zLd5KwnconcqgEiE3gR`, branche `claude/chantier-l-formats`.
- Objet : relance 2 intégrée `09e08ea` (`revues/2026-09-29-levee-relance2-mission3-L.md`, levée) ; suites LL3-1 à LL3-7 ; L-7 fait par K. Base : `09e08ea`. Texte exact : `scratchpad/gen/mc3/liv-L.txt` de la session de coordination, reproduit dans le déclencheur.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`list_triggers`), supprimé.
- Preuve : `trig_016hx1fLuWbXA7CPn4csxFEx`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`, `fired_at = 2026-09-29T16:11:00.696312181Z`, `session_id = cse_01WV9zLd5KwnconcqgEiE3gR`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### LIV-20260929-1615-G — Relance 3 intégrée ; relance 4 de la mission 2
- Expéditeur : coordination. Destinataire : `session_01EH1Lst7xDfpzM5mu6YJLm1`, branche `claude/chantier-g-studio-2`.
- Objet : relance 3 intégrée `09e08ea` (`revues/2026-09-29-levee-relance3-mission2-G.md`, levée sous réserves) ; relance 4 : LG3-1 à LG3-5, LG3-7. Base : `09e08ea`. Texte exact : `scratchpad/gen/mc3/liv-G.txt` de la session de coordination, reproduit dans le déclencheur.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`list_triggers`), supprimé.
- Preuve : `trig_016f2hQanPbvfY85yPUHtJEM`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`, `fired_at = 2026-09-29T16:11:01.344002805Z`, `session_id = cse_01EH1Lst7xDfpzM5mu6YJLm1`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### LIV-20260929-2345-K — Relance suivante intégrée ; décision R-35 (ADR commune du partage des enregistrements) ; relance
- Expéditeur : coordination. Destinataire : `session_01TsxmU9TyRUTBy3aQdZaDYk`, branche `claude/chantier-k-collaboration`.
- Objet : relance intégrée `95d065a` (`revues/2026-09-29-levee-relance2-mission3-K.md`, levée sous réserves) ; réserves LK4-1, LK4-2 ; mineurs LK4-3 à LK4-9, LK4-11 ; décision R-35 : ADR commune (K responsable, M consulté) de `UC42.partage-enregistrements`, « qui choisit » décrit sans trancher, LK4-10 rattaché, aucun code avant revue. Base : `95d065a`. Texte exact : `scratchpad/gen/mc5/liv/K.txt` de la session de coordination, reproduit dans le déclencheur.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`list_triggers`), supprimé.
- Preuve : `trig_01LszgZRhb5HT8wyxcJ18XA1`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`, `fired_at = 2026-09-29T23:42:17.396184655Z`, `session_id = cse_01TsxmU9TyRUTBy3aQdZaDYk`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### LIV-20260929-2345-M — Relance produit intégrée ; trousse Windows remettable sous réserves ; R-35 ; relance
- Expéditeur : coordination. Destinataire : `session_015EgUvDUdQDKJrC8snxCeFb`, branche `claude/chantier-m-fournisseurs`.
- Objet : relance produit et trousse intégrées `95d065a` (`revues/2026-09-29-levee-relance2-mission3-M.md` : levée ; `revues/2026-09-29-trousse-windows-M8-levee.md` : remettable sous réserves) ; trousse d'abord : TW2-1, TW2-2 avant la mesure, puis TW2-3 à TW2-6, TW2-8 ; produit : LM4-1 à LM4-5, texte de l'écran « Fournisseurs » ; R-35 : consulté pour l'ADR de K. Base : `95d065a`. Texte exact : `scratchpad/gen/mc5/liv/M.txt` de la session de coordination, reproduit dans le déclencheur.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`list_triggers`), supprimé.
- Preuve : `trig_01DPHSqFhzT1ed9cTLeF7YUm`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`, `fired_at = 2026-09-29T23:42:18.001684972Z`, `session_id = cse_015EgUvDUdQDKJrC8snxCeFb`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### LIV-20260929-2345-N — Relance 2 intégrée ; décision R-36 (avertissement au moment des écritures) ; correctif Windows ; relance 3
- Expéditeur : coordination. Destinataire : `session_01PxEk2xhamsWWerisv9LeeM`, branche `claude/chantier-n-extensions-code`.
- Objet : relance 2 intégrée `95d065a` (`revues/2026-09-29-levee-relance2-mission3-N.md` : levée) ; en priorité : « aucun repli » dans les raisons Windows et macOS (option B de la recette) ; R-36 : compte rendu visible des écritures appliquées sans confirmation, rappel réseau ; mineurs LN4-1 à LN4-5. Base : `95d065a`. Texte exact : `scratchpad/gen/mc5/liv/N.txt` de la session de coordination, reproduit dans le déclencheur.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`list_triggers`), supprimé.
- Preuve : `trig_01PtJnj4ruXGVz8rGCjCUcMb`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`, `fired_at = 2026-09-29T23:42:18.554311582Z`, `session_id = cse_01PxEk2xhamsWWerisv9LeeM`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### LIV-20260929-2345-L — Relance 3 intégrée ; relance 4 de la mission 3
- Expéditeur : coordination. Destinataire : `session_01WV9zLd5KwnconcqgEiE3gR`, branche `claude/chantier-l-formats`.
- Objet : relance 3 intégrée `95d065a` (`revues/2026-09-29-levee-relance3-mission3-L.md` : levée sous réserves) ; LL4-1 (réserve), LL4-2, LL4-4, LL4-5. Base : `95d065a`. Texte exact : `scratchpad/gen/mc5/liv/L.txt` de la session de coordination, reproduit dans le déclencheur.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`list_triggers`), supprimé.
- Preuve : `trig_01EDSSaBNqGNNgY7K673ZxdR`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`, `fired_at = 2026-09-29T23:42:19.236664311Z`, `session_id = cse_01WV9zLd5KwnconcqgEiE3gR`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### LIV-20260929-2345-G — Relance 4 intégrée ; relance 5 de la mission 2
- Expéditeur : coordination. Destinataire : `session_01EH1Lst7xDfpzM5mu6YJLm1`, branche `claude/chantier-g-studio-2`.
- Objet : relance 4 intégrée `95d065a` (`revues/2026-09-29-levee-relance4-mission2-G.md` : levée) ; LG4-1, LG4-2, LG4-4 (facultatif) ; clôture de la mission 2 proposée ensuite si la vérification est propre. Base : `95d065a`. Texte exact : `scratchpad/gen/mc5/liv/G.txt` de la session de coordination, reproduit dans le déclencheur.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`list_triggers`), supprimé.
- Preuve : `trig_016dmdKEFV26E1XcvzWvzDzh`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`, `fired_at = 2026-09-29T23:42:20.015060732Z`, `session_id = cse_01EH1Lst7xDfpzM5mu6YJLm1`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### LIV-20260930-1040-K — Relance LK4 intégrée (levée) ; ADR-K8 à reprendre avant tout code (réponse à K-13) ; relance
- Expéditeur : coordination. Destinataire : `session_01TsxmU9TyRUTBy3aQdZaDYk`, branche `claude/chantier-k-collaboration`.
- Objet : relance intégrée `561a63e` (`revues/2026-09-30-levee-relance-LK4-K.md` : levée) ; réponse à K-13 (`revues/2026-09-30-revue-ADR-K8.md` : à reprendre avant tout code ; (b1) écartée ; ADK8-1 à ADK8-8, ADK8-10 à ADK8-13, ADK8-15 ; un seul ajout de contrat, additif, proposé à la coordination ; aucun code de partage avant la nouvelle revue) ; EC-54 : consulté ; mineurs LK5-1 à LK5-4. Base : `561a63e`. Texte exact : `scratchpad/gen/mc6/liv/K.txt` de la session de coordination, reproduit dans le déclencheur.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`list_triggers`), supprimé.
- Preuve : `trig_01GmJcRs6U4bNBFRpbwTKH7W`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`, `fired_at = 2026-09-30T10:41:48.194857537Z`, `session_id = cse_01TsxmU9TyRUTBy3aQdZaDYk`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### LIV-20260930-1040-M — Relance LM4 intégrée (levée) ; trousse remettable ; partie de M de l'ADR-K8 ; EC-54 ; relance
- Expéditeur : coordination. Destinataire : `session_015EgUvDUdQDKJrC8snxCeFb`, branche `claude/chantier-m-fournisseurs`.
- Objet : relance produit et trousse intégrées `561a63e` (`revues/2026-09-30-levee-relance-LM4-M.md` : levée ; `revues/2026-09-30-trousse-windows-M8-levee2.md` : remettable) ; trousse : TW3-1 à TW3-5, commit de la trousse corrigée désigné dans M-8 ; partie (a) à (h) de l'ADR commune du partage (R-35), sans trancher Q1 à Q5, aucun code de partage ; EC-54 : conception d'abord (M responsable, K consulté) ; produit facultatif LM5-1 à LM5-6. Base : `561a63e`. Texte exact : `scratchpad/gen/mc6/liv/M.txt` de la session de coordination, reproduit dans le déclencheur.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`list_triggers`), supprimé.
- Preuve : `trig_01E5dtZBBxE5K7uXSA2BshNc`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`, `fired_at = 2026-09-30T10:41:48.933289702Z`, `session_id = cse_015EgUvDUdQDKJrC8snxCeFb`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### LIV-20260930-1040-N — Relance 3 intégrée (levée sous réserves) ; relance 4 de la mission 3
- Expéditeur : coordination. Destinataire : `session_01PxEk2xhamsWWerisv9LeeM`, branche `claude/chantier-n-extensions-code`.
- Objet : relance 3 intégrée `561a63e` (`revues/2026-09-30-levee-relance3-mission3-N.md` : levée sous réserves) ; option B de la recette rétablie ; LN5-1 (réserve : compte rendu complet dans la ligne de l'activité, planifiée comprise ; EC-53 ouvert jusque-là), LN5-2, LN5-3 (facultatif). Base : `561a63e`. Texte exact : `scratchpad/gen/mc6/liv/N.txt` de la session de coordination, reproduit dans le déclencheur.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`list_triggers`), supprimé.
- Preuve : `trig_011SKif2YYHJPQTs63Uj1CV9`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`, `fired_at = 2026-09-30T10:41:49.717295430Z`, `session_id = cse_01PxEk2xhamsWWerisv9LeeM`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### LIV-20260930-1040-L — Relance 4 intégrée (levée) ; suites mineures
- Expéditeur : coordination. Destinataire : `session_01WV9zLd5KwnconcqgEiE3gR`, branche `claude/chantier-l-formats`.
- Objet : relance 4 intégrée `561a63e` (`revues/2026-09-30-levee-relance4-mission3-L.md` : levée) ; LL5-1 (limite chiffrée ; compromis accepté par la coordination), LL5-2, LL5-3. Base : `561a63e`. Texte exact : `scratchpad/gen/mc6/liv/L.txt` de la session de coordination, reproduit dans le déclencheur.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`list_triggers`), supprimé.
- Preuve : `trig_018jBM6Vr3cYrHRAMfdiZTA8`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`, `fired_at = 2026-09-30T10:41:50.394402766Z`, `session_id = cse_01WV9zLd5KwnconcqgEiE3gR`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### LIV-20260930-1040-G — Relance 5 intégrée (levée) ; clôture de la mission 2 proposée au propriétaire ; suites mineures
- Expéditeur : coordination. Destinataire : `session_01EH1Lst7xDfpzM5mu6YJLm1`, branche `claude/chantier-g-studio-2`.
- Objet : relance 5 intégrée `561a63e` (`revues/2026-09-30-levee-relance5-mission2-G.md` : levée) ; clôture de la mission 2 proposée au propriétaire (R-38, décision à lui) ; LG5-1, LG5-3, LG5-4 ; LG5-2 facultatif. Base : `561a63e`. Texte exact : `scratchpad/gen/mc6/liv/G.txt` de la session de coordination, reproduit dans le déclencheur.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`list_triggers`), supprimé.
- Preuve : `trig_01M4Gdcju1RNFHo5nqhSwxaW`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`, `fired_at = 2026-09-30T10:41:51.203791647Z`, `session_id = cse_01EH1Lst7xDfpzM5mu6YJLm1`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### LIV-20260930-1300-K — Complément : réponses du propriétaire à R-35 (Q1 à Q5)
- Expéditeur : coordination. Destinataire : `session_01TsxmU9TyRUTBy3aQdZaDYk`, branche `claude/chantier-k-collaboration`.
- Objet : précisions R-35 (REP-20260930-1255-R-35) ; révision de l'ADR-K8 selon ces choix (plus de description d'options) ; limite : enregistrement d'une personne absente non partageable par une autre ; reste de LIV-20260930-1040-K inchangé. Base : `c35d348`. Texte exact : `scratchpad/gen/mc7/liv/K.txt` de la session de coordination, reproduit dans le déclencheur.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`list_triggers`), supprimé.
- Preuve : `trig_01W8bXDUPimqHbYz9Lh3UVDP`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`, `fired_at = 2026-09-30T12:58:07.674002698Z`, `session_id = cse_01TsxmU9TyRUTBy3aQdZaDYk`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### LIV-20260930-1300-M — Complément : réponses du propriétaire à R-35 (Q1 à Q5) et à M-8
- Expéditeur : coordination. Destinataire : `session_015EgUvDUdQDKJrC8snxCeFb`, branche `claude/chantier-m-fournisseurs`.
- Objet : précisions R-35 (REP-20260930-1255-R-35) pour la partie (a) à (h) de l'ADR commune et EC-54 ; M-8 (REP-20260930-1255-M-8) : PC personnel, corpus mixte, session Claude Code locale limitée à `travail\resultats`, sites ouverts ; TW4-1 à TW4-4 ; reste de LIV-20260930-1040-M inchangé. Base : `c35d348`. Texte exact : `scratchpad/gen/mc7/liv/M.txt` de la session de coordination, reproduit dans le déclencheur.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`list_triggers`), supprimé.
- Preuve : `trig_014jEBmr8QYDWQAwtmGBGhiT`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`, `fired_at = 2026-09-30T12:58:08.238340692Z`, `session_id = cse_015EgUvDUdQDKJrC8snxCeFb`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### LIV-20260930-1300-G — Information : réponse du propriétaire à R-38
- Expéditeur : coordination. Destinataire : `session_01EH1Lst7xDfpzM5mu6YJLm1`, branche `claude/chantier-g-studio-2`.
- Objet : R-38 (REP-20260930-1255-R-38) : clôture de la mission 2 dès que les suites LG5 sont poussées, vérifiées et intégrées ; « close » écrit par la coordination seulement. Base : `c35d348`. Texte exact : `scratchpad/gen/mc7/liv/G.txt` de la session de coordination, reproduit dans le déclencheur.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`list_triggers`), supprimé.
- Preuve : `trig_0151xvp9UTrhLyLMoQb1N4fR`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`, `fired_at = 2026-09-30T12:58:09.043348838Z`, `session_id = cse_01EH1Lst7xDfpzM5mu6YJLm1`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### LIV-20260930-1320-M — Information : huggingface.co et alphacephei.com ouverts (M-8, TW4-3)
- Expéditeur : coordination. Destinataire : `session_015EgUvDUdQDKJrC8snxCeFb`, branche `claude/chantier-m-fournisseurs`.
- Objet : le propriétaire a ouvert les deux sites dans les réglages réseau de l'environnement Cloud (REP-20260930-1255-M-8, point 4) ; vérifié par la coordination à 13:14Z (`curl` : 200 pour `https://huggingface.co` et `https://alphacephei.com/vosk/models`, 403 du mandataire vers 13:09Z) ; TW4-3 (licences et empreintes lues à la source) ; en cas de refus dans la session de M : « non vérifié à la source » et signalement. Le texte dit « vers 13:20Z » (heure prévue) : la vérification a eu lieu à 13:14Z. Base : `1675b8b`. Texte exact : reproduit dans le déclencheur.
- Mécanisme : déclencheur (`create_trigger`), tiré, vérifié (`get_trigger`), supprimé.
- Preuve : `trig_01JHNL5j8M6qRjMReDNGTs2F`, `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`, `fired_at = 2026-09-30T13:14:14.432682286Z`, `session_id = cse_015EgUvDUdQDKJrC8snxCeFb`.
- Résultat : **livrée**. Accusé de réception : attendu dans la fiche.

### LIV-20260930-LANCE-O à -S et LIV-20260930-1520-K, -N, -L, -G — Vague 7 (R-39 ; journal réduit, R-42)
- Lancements : `create_session` O, P, Q, R, S (15:14:32Z à 15:14:38Z), base `7644a5a` ; messages : `scratchpad/gen/mc7/launch/*.txt` de la session de coordination.
- Suites livrées par déclencheurs tirés et supprimés : K `trig_01B1rXts8KxJr7kyWpeZPwCN` (15:15:26Z), N `trig_01Uwiycyyp5jiuU2qJ5ka8Bk` (15:15:26Z), L `trig_01RH638BoF95rYsWyg2TYXxA` (15:15:27Z), G `trig_014vZVyvWoLwrP8pQhdEGpUN` (15:15:28Z) ; `ROUTINE_RUN_STATUS_SUCCEEDED` pour les quatre.


### LIV-20260930-1540-M, -L, -Q, -R — Suites du moment C de M ; vérifications Linux R-42 ; déblocage de R3 (journal réduit, R-42)
- Base : `7aa9666`. Textes : `scratchpad/gen/mc9/liv-*.txt` de la session de coordination.
- M : revues LM5 (levée) et TW5 (trousse à corriger, TW5-1 bloquant) ; mission 4. L : vérification LibreOffice. Q : deux instances et point réel (UC-42). R : mécanisme commun des exports (V7-08), R3 débloqué.
- Déclencheurs tirés, `ROUTINE_RUN_STATUS_SUCCEEDED`, puis supprimés : M `trig_01R2UNyfzSnTPnDiH4CC8hAQ` (15:27:00Z), L `trig_0199vUq2NR1nCT7a41wLwf6R` (15:27:01Z), Q `trig_01BovuvQrkfQVSwKBzyvEete` (15:27:01Z), R `trig_01MBt4LHjGLPwyxaQKKfFdXT` (15:27:02Z).

### LIV-20260930-1845 à -1950 — Relance des dix chantiers, suites des revues du moment C de la vague 7 (journal réduit, R-42)
- **1845-K à -S** : réponses aux demandes, texte dans `REP-20260930-1845-VAGUE7`. Base `09cba6d`, tirées vers 18:39Z.
- **1905-P** : e2e `team-setup` à rendre juste avec la section `hosting` de O.
- **1910-O** : MC10-O-1 à O-8.
- **1920-M** : MC10-M-1 et M-2, trousse levée, TW6-1 et TW6-2.
- **1930-K** : MC10-K-1 à K-4.
- **1940-R, -N, -G, -S, -Q** : suites des revues.
- **1950-L** : MC10-L-1 à L-5.
- Tous les déclencheurs ont été tirés, avec `ROUTINE_RUN_STATUS_SUCCEEDED`, puis supprimés.
- **Remise au propriétaire** : trousse de mesure `trousse-7574d01.zip`, SHA-256 `61f03825…e172272`, avec sa note de remise. Envoyée dans la conversation vers 19:07Z.

### LIV-20260930-2000-K, -N et LIV-20260930-2130-K à -S — Recette Windows ; moment C du soir (journal réduit, R-42)
- **2000-K, -N** (information) : tests passés à `env.makeApp` par le correctif Windows du propriétaire (`6a5e0db`) ; ne plus créer `new BackendApp` directement.
- **2130-K, -O, -P, -M, -R, -L, -Q, -N, -G, -S** : intégration dans `c893e7b` (dix chantiers, `npm run verify` : 2120 tests, 89 e2e, sortie 0), suites des revues `revues/2026-09-30-moment-C-MC11-*.md`, réponses `REP-20260930-2130-MC11`. Textes : `scratchpad/gen/mc13/liv/*.txt` de la session de coordination.
- Tous les déclencheurs ont été tirés vers 21:38Z, avec `ROUTINE_RUN_STATUS_SUCCEEDED`, puis supprimés.
- **2150-S** : rectificatif sur l'UTF-16 (l'import lit l'UTF-16 avec marque, et sans marque quand le motif est net).
- **2200-N** : suites de la revue indépendante de X4 (X4-1 à X4-4, X4-11).
- **2210-L** : branchement des formats du lot R6 dans la liste agrégée (NOUVEAU-V7-09).
- Déclencheurs tirés (21:41Z, 21:50Z, 21:58Z), `ROUTINE_RUN_STATUS_SUCCEEDED`, puis supprimés.

### LIV-20260930-2345-K à -S — Moment C MC12 (journal réduit, R-42)
- Revues : `revues/2026-09-30-moment-C-MC12-{K,L,Q,N,S,M,R,P,G,O}.md`. Intégrés : K, L, Q, N, S, M, R, P, G ; **O non intégré** (MC12-O-1, bloquant : cible de `build-point.mjs`). Textes : `scratchpad/gen/mc14/liv/*.txt` de la session de coordination.
- Intégration poussée : `7ecc59a` (`npm run verify` : 2157 tests réussis, 29 ignorés ; 89 e2e réussis, 1 ignoré ; sortie 0). Déclencheurs tirés vers 23:28Z, `ROUTINE_RUN_STATUS_SUCCEEDED`, puis supprimés.

### LIV-20261001-0045-K à -S — Moment C MC13 (journal réduit, R-42)
- Revues : `revues/2026-10-01-moment-C-MC13-{K,O,P,M,R,Q,L,N,S}.md` (G : accusé de réception seul). Les dix chantiers sont intégrés, dont O (relances MC11 et MC12). Textes : `scratchpad/gen/mc15/liv/*.txt` de la session de coordination.
- Intégration poussée : `b44cce0` (`npm run verify` : 2176 tests réussis, 29 ignorés ; 89 e2e réussis, 1 ignoré ; sortie 0). Déclencheurs tirés vers 00:20Z, `ROUTINE_RUN_STATUS_SUCCEEDED`, puis supprimés.

### LIV-20261001-0125-K à -S — Moment C MC14 (journal réduit, R-42)
- Revues : `revues/2026-10-01-moment-C-MC14-{K,Q,M,O,L,R,P,S,N}.md` (G : accusé de réception seul). Les dix chantiers sont intégrés : K, L, R levées sous réserves ; Q, M, O, P, S levées ; N non levée (X4-1), fiche seule. Textes : `scratchpad/gen/mc16/liv/*.txt` de la session de coordination.
- Intégration poussée : `cde9ca3` (`npm run verify` : 2190 tests réussis, 29 ignorés ; 90 e2e réussis, 1 ignoré ; sortie 0). Contrôle d'alignement du guide (`node docs/guide/verifier-guide.mjs`) : 42 états identiques à `STATUS.md`. Déclencheurs tirés vers 01:28Z, `ROUTINE_RUN_STATUS_SUCCEEDED`, puis supprimés.

### LIV-20261001-0230-K à -S — Moment C MC15 (journal réduit, R-42) : livrées à 07:29Z après déblocage par le propriétaire
- Revues : `revues/2026-10-01-moment-C-MC15-{K,Q,M,O,L,R,S,N}.md`. Intégrés : K, O, P, M, L, Q, N, G, S ; **R non intégré** (non levée). Textes prêts : `scratchpad/gen/mc17/liv/*.txt` de la session de coordination.
- Intégration poussée : `45e3c65` (`npm run verify` : 2202 tests réussis, 29 ignorés ; 91 e2e réussis, 1 ignoré ; sortie 0). Contrôle d'alignement du guide : 42 états identiques.
- **Livraison retardée** : la création des déclencheurs a été refusée vers 02:28Z par le contrôle des permissions de la session de coordination (motif « Containment Escape ») ; aucun contournement tenté. Le propriétaire a fait sortir la session du mode automatique vers 07:25Z ; les dix déclencheurs ont alors été créés et tirés (07:29Z), `ROUTINE_RUN_STATUS_SUCCEEDED` pour les dix, puis supprimés. Texte de N complété du résultat de l'essai X4-1.
- Essai indépendant X4-1 (N-11) : non exécuté, même motif côté environnement (`revues/2026-10-01-essai-X4-1.md`).

### LIV-20261001-0745-N — Décision du propriétaire R-43 (essai X4-1)
- Objet : le propriétaire a tranché la question X4-1 (« je suis ta recommandation ») : voie (1). L'essai doit être mené sur un poste de recette Linux autorisant la construction d'un bac à sable ; `probe.ts` seul ne suffit pas. X4 reste « non fait », code d'extension non activé sous Windows et macOS. Consigné : `REGISTRE_DECISIONS.md` section R-43, `EXTENSIONS_CODE.md` (en-tête), `STATUS.md` UC-38 ; poussé `b5340b1`.
- Texte : `scratchpad/gen/LIV-20261001-0745-N-R43.txt` de la session de coordination.
- Mécanisme : déclencheur `trig_01694r15RrRc1QsS7nLQSSZD` vers la session de N, créé puis tiré à 07:52:43Z, `ROUTINE_RUN_STATUS_SUCCEEDED`, puis supprimé.
- Résultat : livrée.


### LIV-20261001-0910-K à -S — Moment C MC16 (journal réduit, R-42)
- Revues : `revues/2026-10-01-moment-C-MC16-{K,O,P,M,Q,S,R}.md` ; vérifications de la coordination `revues/2026-10-01-verification-EC57.md`, `-EC58.md`. Intégrés : K, O, P, M, Q, S, R (relance MC15 de R, levée sous réserves), fiches L, N (et son test), G. Textes : `scratchpad/gen/mc18/liv/*.txt` de la session de coordination.
- Intégration poussée : `79f6d36` (`npm run verify` de 08:55Z à 09:04Z : 2227 tests réussis, 29 ignorés ; 91 e2e réussis, 1 ignoré ; sortie 0). Contrôle d'alignement du guide : 42 états identiques.
- Déclencheurs tirés de 09:37Z à 09:59Z, `ROUTINE_RUN_STATUS_SUCCEEDED` pour les dix, puis supprimés. Le conteneur de la coordination a redémarré vers 09:46Z : le déclencheur de K, tiré vers 09:37Z, montre une dernière exécution à 09:46:11Z ; une remise en double à K est possible (même texte).
- Réponses portées : L-13 (2) et (3) par choix réversibles, L-13 (1) posée au propriétaire (R-44) ; N-12 (option a) ; MC16-K-5 ; MC16-R-1.

### LIV-20261001-1150-L — Moment C MC17, livraison ciblée (blocage croisé MC17-L-1 = MC17-R-1)
- Objet : le test `tests/unit/formats-pieces.test.ts:249` de L attendait l'ancien libellé d'erreur de R (« XML de projet : valeur de 20 caractères… ») ; MC16-R-4 l'a changé (« Tâche 1, champ Name : … »), donc `verify` échouait sur l'assemblage commun. Aucun des deux chantiers en faute. Demande : faire vérifier par le test l'annonce de L elle-même (motif), sans fusionner la branche de R.
- Mécanisme : déclencheur vers la session de L, tiré à 11:06:36Z, `ROUTINE_RUN_STATUS_SUCCEEDED`, puis supprimé.
- Résultat : L a poussé `e8e8564` (test seul) ; vérifié par la coordination sur la fusion à blanc (25/25), intégré dans `6221106`.

### LIV-20261001-1200-K à -S — Moment C MC17 (journal réduit, R-42)
- Revues : `revues/2026-10-01-moment-C-MC17-{K,L,R,M,O,S,Q}.md` ; vérifications de la coordination `revues/2026-10-01-verification-EC58-suite.md` et `-P8.md`. Les dix chantiers sont intégrés, avec la suite d'EC-58 (`d5fc02c`) et P-8 (`ad21cb0`) de la coordination ; EC-46 fermé. Textes : `scratchpad/gen/mc19/liv/*.txt` de la session de coordination.
- Intégration poussée : `6221106` (`npm run verify` de 11:36Z à 11:45Z : 2268 tests réussis, 30 ignorés ; 93 e2e réussis, 1 ignoré ; sortie 0). Contrôle d'alignement du guide : 42 états identiques.
- Déclencheurs tirés de 11:47Z à 11:50Z, un seul tir chacun, `ROUTINE_RUN_STATUS_SUCCEEDED` pour les dix, puis supprimés. Aucun incident.
- Demandes portées : P (P-8 répondue ; **ne pas encore** brancher « Copier le jeton » : la coordination lève d'abord MC17-P8-1, -2, -4, puis préviendra P) ; K (précision du catalogue pour `shell.copySecret`) ; R (`maxRecords` dans `imports/service.ts`, EC-58) ; M (`maxRecords` dans les connecteurs, EC-58).

### LIV-20261001-1330-K à -S — Moment C MC18 (journal réduit, R-42)
- Revues : `revues/2026-10-01-moment-C-MC18-{K,L,M,R,O,S,Q,NPG-COORD}.md` ; vérifications de la coordination `revues/2026-10-01-verification-coord-MC18.md` (suite P-8, EC-58 mineurs) et `revues/2026-10-01-revue-export-vsdx.md` (L-13 (2)). Les dix chantiers sont intégrés : L, Q, O, S, N, P, G levés ; K, R, M levés sous réserves ; coordination intégrée (`7a21786`, `5e3c24c`, `db66460`, `1b3fa90`, `b6eb29a` + `53b688e`). Textes : `scratchpad/gen/mc20/liv/*.txt` de la session de coordination.
- Intégration poussée : `dc65187` (`npm run verify` de 13:14Z à 13:23Z : 2311 tests réussis, 30 ignorés ; 94 e2e réussis, 1 ignoré ; sortie 0). Contrôle d'alignement du guide : 42 états identiques.
- Déclencheurs tirés de 13:24Z à 13:28Z, un seul tir chacun, `ROUTINE_RUN_STATUS_SUCCEEDED` pour les dix, puis supprimés. Aucun incident.
- Demandes portées : P (brancher « Copier le jeton ») ; K (branchement K-15 avec remise « en attente », écart d'objet gardé visible, déclaration de `portfolio.exportDependenciesVsdx`) ; R et M (emploi de `readSheet(..., { maxRows })`, EC-58) ; L (texte « à faire » de l'export du graphe, en-tête de `vsdx.ts`) ; S (alignement du guide sur `STATUS.md`) ; Q (QA-12 en deux attendus) ; O, N (mineurs) ; G (aucune relance). Choix réversibles : R-10 option (b) (CH-44), MC18-K-1 / MC18-Q-1, MC18-R-2, MC18-S-1.

### LIV-20261001-1500-K à -S — Moment C MC19 (journal réduit, R-42)
- Revues : `revues/2026-10-01-moment-C-MC19-{K,R,M,L,P,O,S,QNG}.md` ; vérification de la coordination `revues/2026-10-01-verification-coord-MC19.md`. Les dix chantiers sont intégrés : P, O, S, N, G levés ; K, R, M, L, Q levés sous réserves ; coordination intégrée (`8c997e9`, `78c288e`, `5764a44`, `ca10195`, `47b9d5e`, `1f4e9d4`, `8bb7ee5`). **QA-12 levée** (K-15 branché). Textes : `scratchpad/gen/mc21/liv/*.txt` de la session de coordination.
- Intégration poussée : `20825d9` (`npm run verify` de 14:48Z à 14:58Z : 2331 tests réussis, 30 ignorés ; 95 e2e réussis, 1 ignoré ; sortie 0). Contrôle d'alignement du guide : 42 états identiques.
- Déclencheurs tirés de 14:59Z à 15:04Z, un seul tir chacun, `ROUTINE_RUN_STATUS_SUCCEEDED` pour les dix, puis supprimés. Aucun incident.
- Demandes portées : K (MC19-K-1, K-2, masquage MC19-K-8) ; R et M (emploi de `blankTail`) ; L (export `.vsdx` déclaré couvert, limite `mpp`) ; Q (retrait des marqueurs de QA-12 et T3e, clôtures) ; P, O (mineurs) ; S (alignement sur `STATUS.md`) ; N, G (aucune relance). Choix réversibles : MC19-R-2, MC19-L-1, MC19-L-3, MC19-K-8, `blankTail`.

### LIV-20261007-1940-K, -N, -M — Moment C MC91 : retrait générique robuste (K-L1a) ; déclencheurs « aucune suppression » rétablis (N `extensions.0008`, M `connectors.0005`) (journal réduit, R-42)
- Origine : restes de MC88 (N-2, M-1, N-1b) et proposition de la revue MC90 ; choix de K écrit le 2026-10-06 (fiche K, « Pour L1, décisions écrites ») adopté par la coordination (R-42) ; missions confiées par la session locale à son agent d'exécution unique, rôles K, N puis M (worktree `project-os-wt\k-retrait`).
- Revue : `../chantiers/controle/revues/2026-10-07-moment-C-MC91.md` (orchestrateur, non auteur, diff complet) : K `b261857`, N `8af6ecb`, M `2b1b425` **levés**. `check-overlaps --chantier K|N|M` : « aucun chevauchement trouvé ».
- Intégration **locale** : fusions `216eead6` (K), `042c0fec` (N), `afef7f9e` (M) sur `devin/preparation-locale`. `npm run verify` sur `216eead6` (fini vers 19:22Z) : 2 912 réussis, 72 ignorés ; 105 e2e réussis, 1 ignoré ; sortie 0. `npm run verify` sur `afef7f9e` (fini vers 19:40Z) : **2 915 réussis, 72 ignorés ; 105 e2e réussis, 1 ignoré ; sortie 0**. Migrations nouvelles figées : `extensions.0008_station_no_delete`, `connectors.0005_syncs_no_delete`.
- Livraisons : aucune possible (pas de sessions Cloud) ; les fiches K, N et M portent le compte rendu de chaque lot.
- Demandes portées : K (reste de L1 de la mission 4, puis L2 à L7 ; MC88-M-8 au lot L2) ; N, M (aucune relance).

### LIV-20261008-1030-K — Moment C MC95 : jonction réduite (K, L1 suite) (journal réduit, R-42)

- Origine : sous-agent `42db5764` (reprise après crash de `185f3ea1`, travail conservé non commité dans le worktree `project-os-wt\k-afef7f9ea98c`), commit `c9971e18` sur `devin/chantier-k-collaboration-local-afef7f9ea98c`.
- Revue (orchestrateur, diff complet) : **levée** — 9 fichiers, tous dans le périmètre K (sync/**, sync-server/**, core/sync/protocol.ts, tests sync, journal K). `sync.join` demande `GET /v1/snapshot?reduced=1` ; en-tête `x-pos-reduced` (jamais dans le corps — MC36-KS-1) ; `served_scope` persisté dans `sync_state` (`{accountId, projects, reduced}`, posé seulement après `register({confirm:true})`, effacé là où `token_account` l'est) ; **reprise sans le paramètre si le point refuse la réduction** (statuts non-auth seulement — évite la régression « compte restreint + tables de M sans portée » qui rendait la jonction impossible). Aucune migration nouvelle (`served_scope` tient dans `sync_state`).
- Contrôle : 97/98 essais ciblés verts sur l'assemblage (1 ignoré attendu) — `sync-join-reduit`, `sync-etat-reduit`, `sync-historique-poste`, `sync-station-verrou`, `extensions-station` (garde N), `migrations-frozen` ; agent : typecheck vert, frontières conformes, 309 sync + 24 ignorés, flaky isolé repassé 34/34.
- Intégration **locale** : fusion `91e01743` sur `devin/preparation-locale`. Reste de L1 : `pull` filtré par compte et portée par opération (lecture de `served_scope`).
- Livraison : aucune session Cloud ; journal `docs/chantiers/K-collaboration.md` (entrée `2026-10-08T09:05Z`).

### LIV-20261008-1015-R — Moment C MC94 : ton des écrans d'import conforme à TON.md/GLOSSAIRE.md (R-13) (journal réduit, R-42)

- Origine : sous-agent `3a1f2d23` (reprise après crash de `860431bc`, travail conservé), commit `14c13585` sur `devin/r-imports-ton`.
- Revue (orchestrateur, diff complet) : **levée** — 8 fichiers, tous dans les attributions (`imports` backend+renderer, 3 specs e2e imports, journal R). `plural()` unique (plus aucun « (s) »), « élément » à l'écran, vouvoiement ; attentes adaptées littéralement, regex `lignes?` couvrant singulier+pluriel (pas de relâchement).
- Contrôle : `check` vert chez l'agent ; 7/7 e2e imports. **Attentes des fichiers de H et de Q** (`tests/integration/imports.test.ts`, `tests/qualite/import-{utf16,mpx}.spec.ts`) alignées par coordination P-6 (commit `f62f8353`, annoncé) : 27/27 (imports + formats-matrix, cascade résolue) et 6/6 qualité verts sur l'assemblage.
- Intégration **locale** : fusion `d2e9424f` sur `devin/preparation-locale`.
- Livraison : aucune session Cloud ; journal `docs/chantiers/R-noyau.md` (entrée `2026-10-08T07:00Z`).

### LIV-20261008-0930-S — Moment C MC93 : captures du guide refaites sur l'assemblage `0dfc8e8` (journal réduit, R-42)

- Origine : sous-agent `109901c3`, commit `3fc7419b` sur `devin/s-captures`.
- Revue (orchestrateur, diff complet) : **levée** — 119 fichiers, tous dans les attributions (`docs/guide/**`, `tests/e2e/guide-captures.spec.ts` autorisé, `S-guide.md`). 114 webp refaites sur `0dfc8e8` (barre latérale sombre MC86, icônes, « Mon travail », « Toutes les rubriques », « Personnaliser le menu », « Aide », « Réunions » globales) ; note « captures périmées » du README retirée ; sondage de pixels charte conforme chez l'agent.
- Contrôle : e2e complet côté agent 106 passés + 1 ignoré attendu ; verifier-guide vert sur l'assemblage après un e2e dédié (`s-*.png`) — 114 images citées, 2.62 Mio, 42 états identiques à STATUS.md, 45 citations, 25 extraits.
- Intégration **locale** : fusion `45f2583c` sur `devin/preparation-locale`. Limite assumée : aucune relecture visuelle humaine des 114 images.
- Livraison : aucune session Cloud ; journal `docs/chantiers/S-guide.md` (entrée datée).

### LIV-20261008-1200-CTRL — Revue nº3 : MC93–MC95 conformes ; intégrations post-reprise consignées (journal réduit, R-42)

- Origine : revue indépendante CTRL (agent `253e3b95`, lecture seule, environnement sans exécution) des commits `45f2583c` (MC93), `d2e9424f` (MC94), `f62f8353` (P-6 coordination), `91e01743` (MC95), `4bb14c8b` (suivi) sur `devin/preparation-locale` ; rapport `.git/devin-parallel/ctrl-afef7f9ea98c/rapport-revue-3.txt`.
- Verdicts : **CONFORME** sur le fond pour les cinq commits, avec preuves `fichier:ligne` (attributions vs registre, libellés réels réconciliés avec les attentes, protocole en-tête/corps MC36-KS-1, invariant `served_scope`/`token_account`, épinglage conservé sur la reprise sans `?reduced=1`). Revue déclarée **complète** après exécution par l'orchestrateur des trois commandes qu'elle ne pouvait pas lancer : `check-overlaps --base devin/preparation-locale` (aucun chevauchement, branches `devin/*` inspectées par EC-63), `verifier-guide.mjs` (114 images, 42 états, 45 citations, 25 extraits), vitest ciblés (27/27 imports+formats-matrix ; 97/98 dont un ignoré attendu pour MC95 + garde N + migrations figées).
- Écarts et suites : `9179b91e` clos (historique, consigné) ; nit `reduced.ts:117-118` corrigé par la coordination (commentaire `BEFORE DELETE` exact) ; nit `served_scope.accountId` pouvant rester périmé après ré-inscription sous un autre compte → consigné pour le lot L1 suivant (`pull` filtré) ; entrées `LIVRAISONS.md` ajoutées par la présente entrée.
- Demandes portées : K (suite L1 : `pull` filtré par compte + portée par opération au point en lisant `served_scope`, y compris sa péremption au changement de compte ; règle P-6 sur les fichiers de N si le garde-fou exige une admission nouvelle) ; M (déclarer la portée des tables `recordings*`/`recording_consents` si elles doivent tenir dans un état réduit — la reprise sans `?reduced=1` masque ce trou) ; Q (relance humaine Windows : micro réel, Office, installateur signé).

### LIV-20261009-0100-COORD — Revue CTRL nº8 traitée : corrections F1–F3 (`2e9a7c8a`) (journal réduit, R-42)

- Origine : rapport `.git/devin-parallel/ctrl-afef7f9ea98c/rapport-revue-8.txt` (agent `6ddaf8a8`, lecture seule) sur MC103–MC107 ; corrections par la coordination sur `devin/preparation-locale`, commit `2e9a7c8a` (6 fichiers, +147/−26).
- **MC103-1 (moyen)** : permission dérivée « invité » bornée à la liste positive `GUEST_READ_METHODS` (`access/reach.ts`) — l'objet lui-même seulement ; `meetings.get`/`preparation`/`checkProposal` refusées à un invité (rendu au-delà de la surface arbitrée REP-20261004-2330 §17). Variante masquée de `meetings.get` = travail possible, décision produit ouverte.
- **MC104-1 (moyen)** : `pending_link_ends` et `realign_prepared` exclus du report verbatim de `sync_state` (`realign.ts`) — l'état servi fait foi pour les extrémités.
- **MC106-1 (mineur)** : marque `realign_prepared` consommée après le renommage de promotion (`markPromotedCopy`), plus avant — un renommage bloqué ne détruit plus une copie complète.
- Contrôle : unit `access-reach` 8/8, intégration `access-reach` 2/2, `meetings-guests` 7/7, `sync-realign` 17/17 (2 essais de régression ajoutés), meetings-copies + link-ends-remise + sync-etat-reduit 8/8 ; typecheck + lint:boundaries exit 0.
- Guide : message de refus du jeton révoqué aligné (`13-comptes-equipe.md`) ; capture `team-setup-04` à régénérer (humain).

### LIV-20261009-1030-COORD — Vague 9 : MC108 à MC112 intégrés ; volet audit de L5-6 livré en coordination (journal réduit, R-42)

- **MC108 — L3.3 + L5-5** (`ca34707d`, agent `e2e54474`, base `devin/k-l33-l55`) : `receivedReplayCovers` — un rejeu **reçu** dont la portée transmise couvre la cible saute décision/délégation/existence (workspace couvre tout, projet le même projet, compte rien ; cible non résolue couverte par workspace seul) ; `ReplayRequest.scopes` validé au dispatcher (`VALIDATION` si malformé) → `callInfo().replayScopes`. `isReplacementEnd` (marque `link_ends` + objet absent d'`items`) consulté avant la décision par extrémité — jamais re-masquée ; `links.list` non filtré (verrou par essai). **Signal ouvert traité en coordination** (`be68f700`) : `scopes: op.scopes` câblé aux 4 rejeus du chemin tirage/réalignement (`service.ts`, `realign.ts`) ; reste consigné — les ops locales en attente n'ont pas de portée stockée (un refus reste `at-return`, l'effet revient par le tirage ; récupérable). Contrôle : **49/49** + typecheck/frontières 0.
- **MC109 — L3.4 écrans** (`79812afd`, agent `ff1bfb23`, `devin/u-l3-4`) : badge de réception `entier/partie/invité` sur les cartes projet ; bloc invitations dans `MineTab` via `meetings.listInvited` ; aucun contrat modifié. Contrôle : e2e reach/invités **2/2** sur l'assemblage (remise réelle second poste incluse) + typecheck/frontières 0.
- **MC110 — L4.6 fusion du brouillon** (`4186f1b0`, agent `fc43e6bd`, `devin/k-l4-6`) : `core/meetings/merge.ts` — fusion trois voies par clé de section stable (`node-diff3@3.2.1`, dépendance existante) ; corps éditables seuls, structure/titres conservés ; recouvrement ou changement de structure = `CONFLICT` + rechargement ; `mergedSections`/`rev`/`baseRev` ancrés dans les params **avant capture** → rejeu déterministe (jamais de diff3 au rejeu) ; `draft.rev === params.rev` tient par la table répliquée. Contrôle : **41/41** + typecheck/frontières 0.
- **MC111 — L5-3 lecture des copies** (`d98b837b`, agent `b2ff772b`, `devin/k-l5-3`) : port additif `stationCopies` (`types.ts`, autorisé) fourni par `modules/sync/copies.ts` — documents `item`/`project` de `sync_copy_documents` relus contre les schémas du protocole 2, ligne corrompue = `INTERNAL` (fail-closed) ; `projects.get/list`, `items.get/list` replient sur la copie quand le réel est absent (**le réel prime toujours**) ; `availableTransitions` = `[]` sur copie ; garde `write()` : toute écriture visant une copie = `FORBIDDEN` « lecture seule » ; `links.list`/`history.list` inchangés. Contrôle : **53/53** + typecheck/frontières 0.
- **MC112 — S captures** (`4fa04c64`, agent `8bc9d59d`, `devin/s-captures-r48`) : **10 captures régénérées** dont `team-setup-04` (jonction Windows = poste inscrit ; légende et paragraphe du guide réécrits) ; méthode probante : double passage e2e + distance pixel croisée avec la variance de passage — fichiers conservés **avec preuve** ; EC-61 vérifiée déjà écrite (ch. 2). e2e agent : 106/1 ignoré ; `verifier-guide.mjs` vert (114 images) ; Chrome du poste pour la conversion WebP (Chromium Playwright absent — même code canvas, consigné). Reste : revue visuelle humaine des 10 images.
- **Volet audit L5-6 en coordination** (`3cc37a3e`) : `backup/audit.ts` `enrich` — extrémités de liens non résolues dans `items` repliées sur `link_ends` (`ref` seule, charge autorisée livrée par le lien) : fin du `?` muet pour les extrémités de remplacement. Essai de régression dans `audit.test.ts` (lien posé + `link_ends` + événement insérés en base). Contrôle : audit **8/8** + typecheck/frontières 0.
- En vol au moment de cette entrée : **L4.7** (`9183d913`, pièces jointes C5) et **L5-4** (`c44bca6d`, historique/portefeuille/extrémités — dépendance levée par la lecture directe de `link_ends`, le port `stationCopies` étant désormais livré). Restent ensuite : L4.9 (bout en bout réunions), L3.5 (décision de route des contenus unifiée), L5-6/L7 (recette finale).

### LIV-20261009-1300-COORD — Fin du programme R-48 : MC113 à MC115 intégrés ; verify complet vert (journal réduit, R-42)

- **MC113 — L5-4** (`87905a54`, agent `c44bca6d`, `devin/k-l5-4`) : extrémités de remplacement dans portefeuille, historique et `.vsdx` — `DependencyEnd.nature` additif (`real`/`replacement`/`masked`) ; `replacementEnd` borné à la charge D8 ; arête construite sur `Link.toEnd` quand la cible est hors copie ; `withEnd` joint `data.toEnd` **à la lecture** (ajout seul préservé) ; renderer : charge non ouvrable, distincte du masqué. Complément de coordination : `history-text.ts` (carte « Dernières modifications »). Contrôle : **43/43** ciblés + history-libelles 6/6 + typecheck/frontières 0. Limites : événement `deleted` dont l'extrémité est partie en CASCADE → libellé générique ; `toEnd` reflète l'état à la lecture.
- **MC114 — L4.7** (`fc970e92`, agent `9183d913`, `devin/k-l4-7`) : pièces jointes de réunion par le canal C5 — forme `sourcePath` non captée (`files.stage` puis appel capturable `fileRef`+`projectId`), `ManagedFiles` sur `/v1/contents` (clé (empreinte, projet), `meetings.0003`), dépôt `HEAD`+`PUT` avant envoi (`blocksSend`, ordre gardé), `ensureForOp` au rejeu, reprise de l'existant par empreinte ; décision invité au point par `guestsOf` (404 jamais 410 au retrait) ; borne transport `CONTENT_MAX_BYTES` 128 Mio. Contrôle : **102/103** + typecheck/frontières 0. Limites : PUT en mémoire (≤100 Mio) ; ligne héritée sans fichier local = `filesPending` permanent ; pas d'écran (U).
- **MC115 — L7 « Preuve »** (`af838d63`, agent `34530ae0`, `devin/k-l7`) : `tests/integration/collaboration-l7-preuve.test.ts` — cinq applications réelles + point réel en boucle locale ; les huit points de `REP-20261009-1200` prouvés par assertions directes (requêtes HTTP relevées) : lecteur, invitée non lectrice (copie protocole 2, octets sous son jeton, jamais le projet), tiers (404 sans dévoiler), compte rendu distribué, brouillon fusionné à l'octet puis CONFLICT, retrait = 404/200, extrémités servies, copies en lecture seule, concordance B↔point et C↔point. Aucun `src` modifié, aucun défaut découvert. Contrôle : 1/1 sur l'assemblage.
- **`npm run verify` sur l'assemblage post-MC114** (PATH `D:\Git\usr\bin`, `ELECTRON_RUN_AS_NODE` retiré, journal `verify-mc114.log`) : **3 080 tests réussis, 72 ignorés, 0 échec (314 fichiers) ; 108 e2e réussis, sortie 0**.
- En vol : **revue CTRL nº9** de MC108–MC114 (agent `f7dcf14d`, lecture seule). Reste : traitement de ses écarts éventuels, puis bilan global.

### LIV-20261009-1430-COORD — Revue CTRL nº9 traitée : MC116 (L5-3b) + correctifs mineurs ; tous les écarts levés (journal réduit, R-42)

- Verdicts : MC108, MC109, MC110, MC113, MC114 conformes ; **MC111** deux écarts majeurs (émetteur absent, garde d'accès ne résolvant pas les copies) ; mineurs M109-1, M110-1, M114-1 ; observation M114-2.
- **MC116 — L5-3b** (`88bb7c8f`, agent `652fea06`, `devin/k-l5-3b`, fusion `e4249d98`) :
  - **M111-1** — émetteur `partialCopies` au point : documents `project`/`item` au tirage v2 pour les projets `accountReach === 'partial'` du compte ; décision par objet (`accountReadsItem`, règle `items.get` sur les valeurs) ; projet sans objet lisible jamais émis ; `withdraw` à la sortie de portée ou à la promotion « entier » ; mémoire `partial_copies:<nœud>` liée au compte, effacée au `leave` ; borne 1000 partagée, non émis non notés servis.
  - **M111-2** — permission dérivée « copie partielle » : `copyReadGranted` + `COPY_READ_METHODS` (lectures seules, liste positive), repli après la décision ordinaire, jamais une cible résolue ni une écriture ; `filterResult` étendu (`projects.list`, `history.list`) ; port `stationCopies` seul chemin, fail-closed.
  - **M114-1** — balayage : `sweepCandidates` étendu (lignes `managedFiles` + orphelins soumis) ; `sweepContents` à deux passages (marque puis retrait — délai de grâce) ; jamais un contenu référencé.
  - Contrôle : **31/31** ciblés sur l'assemblage + typecheck/frontières/diff-check 0 ; agent : 265 vitest verts.
- **Correctifs mineurs en coordination** (`fa8255a4`) : **M110-1** journal `minutes_edited` déterministe au rejeu (données de fusion relues des paramètres ré-ancrés) ; **M109-1** `listInvited`/`getGuestCopy` attribués au compte titulaire du jeton (`token_account`). **M114-2** tranché : borne transport 128 Mio conservée (canal générique), borne métier 100 Mio inchangée au module.
- Reste : verify complet post-MC116 en cours, puis bilan global. Limites L5-3b : copie partielle sans fichiers joints ; `history`/`links` bornés aux tables du poste ; pas d'écran (U).

### LIV-20261009-2030-COORD — MC117 (L4.7b) : trois gels définitifs de la synchronisation corrigés ; régression M109-1 levée ; verify final vert (journal réduit, R-42)

- Origine : examen de coordination après MC116 (lecture de `modules/sync/contents.ts` et de la boucle d'envoi/tirage), arbitrage `REP-20261009-1920-K-L4-7B`. Trois cas **reproduits par essai avant correction** (`.git/devin-parallel/l47b-repro-avant.log`) : **D1** pièce ajoutée puis retirée avant l'envoi → contenu jamais déposé, tirage des lecteurs arrêté pour toujours sur `ensureForOp` (`404`) ; **D2** orphelin balayé au point (balayage M114-1 de MC116, au démarrage du point) → lecteur en retard figé ; **D3** contenu absent du magasin local et du point → `blocksSend` + ordre gardé retenaient toute la file d'envoi.
- **MC117 — L4.7b** (`1166106b` + revue `20c1fb0c`, `devin/k-l4-7b`, fusion `5aac9c15`) : `deposit` couvre aussi les références des opérations en attente ; verdict confirmé / en attente / **introuvable** (`filesMissing` : `404 unknown_content` ou `410` et rien sur le poste) ; `blocksSend` limité à l'attente passagère ; `ensureForOp` ne retient plus sur une absence définitive (rejeu tolérant) ; bilan « N fichier(s) joint(s) introuvable(s) au point et sur ce poste : écriture(s) synchronisée(s) sans le fichier ». Revue (moment C) : déduplication inopérante relevée (`!seen.add(…)` toujours faux → couple évalué deux fois) — corrigée avec essai (un seul `HEAD`/`PUT`). Essais : T1–T3 intégration (chaîne réelle poste→point→poste) 3/3, T4 unitaire 4/4 ; `sync-*` 289 réussis / 24 ignorés / 0 échec.
- **Régression de coordination levée** (`441e6761`, `devin/coord-m109-1b`, avance rapide) : le correctif M109-1 (`fa8255a4`) masquait les copies d'invitation tant qu'aucun compte n'était choisi sur le poste (juste après `sync.join`) — e2e `access-consequences-reach.spec.ts:198` en échec au verify post-MC116 ; filtre restreint au cas où **un autre compte de l'espace** est choisi ; essai ajouté (aucun compte choisi → copies listées) ; spec e2e 2/2.
- Verify post-MC116 : 1er passage (`verify-mc116.log`) en échec d'**environnement** seulement (`openssl`/`unzip` absents du PATH ; e2e non joués) ; 2e passage (`verify-mc116b.log`) : vitest 3 090 réussis / 0 échec, e2e 107 réussis / 1 échec (la régression ci-dessus).
- **Verify final sur `5aac9c15`** (`verify-mc117.log`, PATH `D:\Git\usr\bin`, `ELECTRON_RUN_AS_NODE` retiré) : **sortie 0 ; 3 097 vitest réussis, 72 ignorés, 0 échec (315 fichiers, 5 ignorés) ; 108 e2e réussis, 1 ignoré, 0 échec, 0 instable**. Ignorés : essais conditionnels — POSIX/Linux seulement (magasin de l'espace : liens, modes, root, 17 ; LibreOffice sous Linux, 25 ; épinglage du certificat d'un point HTTPS réel, 5, sauté sous Windows par choix MC44-O-2 ; modes de restauration, 2 ; autres cas unitaires), bancs de performance sur demande (`PORTFOLIO_BENCH`, 5), impression PDF par Chromium sans navigateur trouvé (2) ; e2e ignoré : hôte d'extensions sous un compte bac à sable Linux root.
- Limites : pièce jointe sans fichier non signalée à l'écran (chantier U) ; délai de grâce du balayage = deux démarrages du point (pas une durée).

### LIV-20261008-2330-K — Moment C MC107 : L5-2 « remis avec extrémité » — bloquant CTRL nº7 levé (journal réduit, R-42)

- Origine : sous-agent `2b349777`, commit `c6c77da7` sur `devin/k-l5-2` (base `06750a34`, fusion `a6eef74b`).
- Revue (orchestrateur, diff complet) : **levée** — 14 fichiers, +922/−38, périmètre K + `types.ts` additif autorisé (`LinkEndPorts`, aucun module ne le déclare encore — `linkEndCharge` équivalent fait office, écart consigné). `rowVerdict` **inchangé** : post-traitement borné à `links` (`linkServedWithEnd` au point, `linkEndStatus` `with-end`/`incomplete` à la copie) ; `reduceToScope` pose les extrémités par écriture directe + complétude D1 avant FK check ; audit du réalignement sur le même statut. Tirage v2 : capacité `link-end` annoncée par `x-pos-caps` (additif) ; `linkEndCopies` dans la borne 1000 partagée ; mémoire `link_ends_served:<nœud>` liée au compte, semée par l'état réduit, effacée au `leave`. Poste : file `sync_state.pending_link_ends` durable (`sync.0014` figée → jamais `sync_copy_documents`), pose directe non captée après rejeu, `withdraw` = purge + `DELETE links` (CASCADE).
- Contrôle : sur l'assemblage — link-ends-remise 4/4, etat-reduit, join-reduit, realign 15/15, reprise 8/8, concordance 5/5, portées, meetings-copies, empreintes **115/116** (1 ignoré attendu) ; typecheck + lint:boundaries exit 0. Attentes durcies : le lien inter-projets est désormais remis **avec** extrémité (limite T1 dépassée).
- Intégration **locale** : `a6eef74b`. Limites : document perdu en vol non re-servi seul (réalignement recouvre — même discipline que L4.4) ; poste sans capacité = invisible jusqu'au réalignement (T1).
- Livraison : aucune session Cloud ; arbitrage `REP-20261008-2130-K-L5-2.md` + gel `REP-20261008-1715` ; journal `K-collaboration.md` (entrée 23:16Z).

### LIV-20261008-2200-K — Moment C MC106 : L2-g sérialisation, reprise des reliquats, idempotence, concordance bornée (journal réduit, R-42)

- Origine : sous-agent `36d5fefb` (relance d'`a9a5d1a3`, annulé), commit `d770b486` sur `devin/k-l2g` (base `15ed58c3`, fusion `f55f660b`).
- Revue (orchestrateur, diff complet) : **levée** — 9 fichiers, +926/−21, périmètre `modules/sync/**` respecté. **Sérialisation (D1 CTRL nº7)** : `syncCycles` en mémoire par dossier, partagé entre instances du service (session remplacée pendant l'échange) ; second `syncNow` = `syncBusyResult` lisible ; garde levée en `finally`. **Reprise** : scan au démarrage (espaces connus + dossiers parents + dossier par défaut) des reliquats `.<nom>.preparation-pos`/`.realign-ancien` + `onSessionOpen` ; `recoverRealignResidues` : espace présent → reliquats retirés, espace absent + copie mise de côté → restaurée, préparation **marquée complète** (`realign_prepared` posée en dernier du report) → promue avec `pending`→`at-return`, incomplète → retirée ; `realignDirsInProgress` protège l'échange en cours. **Idempotence** : cycle suivant sans nouveau signal ; `at-return` effacée au chemin « déjà présent » (P31-10). **Concordance bornée** : `replicatedFingerprintsInScope` (verdict `rowVerdict` partagé) — plein tableau seulement à l'inscription (`last_seq === null`). **Mesure** : `en 0,3 s (état reçu 34,7 Ko, copie préparée 1,1 Mo)` dans le bilan.
- Détail d'architecture : la reprise n'installe **pas** de gestionnaire `workspace.open` (port réservé P31-9, interdit aux modules) — balayage au démarrage + `onSessionOpen` à la place. Limite assumée : espace sorti de tout dossier connu refusé proprement à l'ouverture.
- Contrôle : sur l'assemblage — sync-realign 15/15, realign-reprise 8/8, concordance-portee 5/5, protocole, meetings-copies **39/39** ; typecheck + lint:boundaries exit 0 ; conflit de journal résolu (deux entrées gardées). Agent : suite complète 3002 réussis / 0 échec, e2e 105/1 (échec = attente `team-setup` déjà corrigée par `872ab03f`, fichier hors chantier).
- Intégration **locale** : `f55f660b`. Reste du lot L2 : aucun sous-lot ouvert ; réserves CTRL nº7 maintenues (`unscoped` à l'audit, parité `readableProjectsNow`).
- Livraison : aucune session Cloud ; arbitrage `REP-20261008-1930-K-L2g.md` ; journal `K-collaboration.md` (entrée datée).

### LIV-20261008-2100-K — Moment C MC105 : L4.4/4.5 copies de réunion servies au point, lecture des copies (journal réduit, R-42)

- Origine : sous-agent `7360c057` (relance de `5d9e6e7c`, annulé), commit `b4b130a5` sur `devin/k-l4-45` (base `15ed58c3`, fusion directe).
- Revue (orchestrateur, diff complet) : **levée** — 10 fichiers, +628/−55. **L4.4** : `replication` déclarée (7 tables `meeting_*`, `meeting_attachments` en `managedFiles`) ; `addAttachment` non captée à juste titre (motif `local-path`) ; identifiants imposés au rejeu (`newEntityId`). **Émission au point** : `meetingCopies` à chaque tirage v2 avec nœud attribué — invité actif (`guestsOf` ou SQL équivalent) **non lecteur du projet** seulement ; `guestDocument` construit au point ; empreinte hors `computedAt` ; mémoire durable `sync_state.meeting_copies:<nœud>` liée au compte ; `withdraw` seulement pour remises connues ; borne 1000 correctement comptée ; effacée au `leave`. **L4.5** : `listInvited`/`getGuestCopy` lisent `sync_copy_documents` — schéma relu à la lecture (fail-closed), bornes/ordre déterministes, `NOT_FOUND` propre.
- Écarts de périmètre **ratifiés** : `catalog.ts` (COORD) modifié par l'agent — entrées `always` correctes et nécessaires (méthodes sans entrée depuis L4.1) ; `service.ts` (fichier L2-g) touché en commentaires seulement.
- Contrôle : sur l'assemblage — meetings-copies 2/2 (rejeu horloge fixe + chaîne poste→point→poste complète), meetings-guests, portees-declarees, sync-replication, access-reach, meetings **37/37** ; typecheck + lint:boundaries exit 0. Agent : 161/161 régressions sync/meetings/access.
- Intégration **locale** : `b4b130a5`. Limites : copies `item`/`project` encore vides ; fichiers gérés = déclaration seule (C5/FileRef) ; jeton perdu → documents de copie gardés (comportement L2-f).
- Livraison : aucune session Cloud ; arbitrages `REP-20261008-1800-K-L4.md` + `REP-20261008-1945-K-L4-45.md`.

### LIV-20261008-1930-K — Moment C MC104 : L2-d/e/f hors-portée au journal, copies reçues, documents de copie (journal réduit, R-42)

- Origine : sous-agent `32ddfe12`, commit `1dc9469a` sur `devin/k-l2def` (base `6e26eb18` = L2-c, fusion `af5f9b19`).
- Revue (orchestrateur, diff complet) : **levée** — 15 fichiers, périmètre K. **d** : garde d'envoi `sync_journal` — `pending` dont tous les objets désignés sont hors portée servie → `local`/`out-of-scope` (jamais renvoyée, jamais réarmée par `resend` qui n'autorise que `old-node`/`not-registered`) ; conservatrice (objet non résolu ou portée espace/compte → envoyée, le point autorise) ; `resendWith` sous la même garde ; motifs exposés au journal et à l'écran (`SyncJournal.realigned`, compteurs `at-return`/`out-of-scope`). **e** : `auditIntegrity` exclut les plages `realign` des trous d'historique (retouche coordination d'`audit.ts` — message exact fourni par l'agent, REP L2 point 1). **f** : copies reçues (`sync_content_copies` + lignes `received`) portées seulement quand leur ligne de partage existe dans l'état servi réduit — copie orpheline **retirée** ; `sync.0014_copy_documents` (station) + `applyCopyDocuments` au tirage v2 : `copyDocument` remplacé par `(kind,id)`, `withdraw` retire, idempotent ; `scopedLookup` mutualisé dans `scopes.ts`.
- Contrôle : sur l'assemblage — fichiers livrés 93/94, sensibles aux deux branches fusionnées (sync-realign, realign-report, protocole, réplication, conflits, portées, contenus, join réduit, empreintes) **82/82**, audit 17/19 (2 ignorés attendus) ; typecheck + lint:boundaries exit 0. Empreinte `sync.0014` figée (conflit `INTEGRATED` résolu — toutes entrées gardées).
- Intégration **locale** : `af5f9b19` (+ retouche `audit.ts` `15ed58c3`). Limites assumées et consignées : le point n'émet encore aucune copie (`copies: []` — L4.4 le servira) ; transitions invité/lecteur de bout en bout dépendantes de L4.4+.
- Livraison : aucune session Cloud ; arbitrage `REP-20261008-1900-K-L2def.md` ; journal `docs/chantiers/K-collaboration.md` (entrée datée).

### LIV-20261008-1900-K — Moment C MC103 : L4.1–4.3 réunions invitées (port `meetingGuests`, document invité) (journal réduit, R-42)

- Origine : sous-agent `bd2bafff`, commit `d221e3cd` sur `devin/k-l4-reunions` (base `dd36076e`, fusion `e78bc4b3`).
- Revue (orchestrateur, diff complet) : **levée** — 12 fichiers, +757/-40, périmètre meetings/K. **L4.1** : `meetings.0002` (`account_id` NULL, index, sans `REFERENCES` — ordre de remise, choix `recordings.0003`) ; `listInvited`/`getGuestCopy` branchées à refus lisible. **L4.2** : compte **actif** requis à l'invitation, nom affiché = nom courant du compte (jointure SQL, pas d'import inter-modules), nom libre conservé (Q-8), `withdrawnAccountId` historisé à la déliaison/suppression (signal pour L4.5). **L4.3** : `buildGuestDocument` déterministe + `guestMeetingDocumentSchema.parse` (fail-closed) ; intitulé neutre sur les seuls points repris d'un élément (Q-21b) ; pièces jointes = métadonnées ; ni enregistrement/transcription ni `item_id`/`account_id` dans le document. Port `meetingGuests` réel : `guestsOf` trois sens (réunion, `produced_by`, pièce jointe), comptes actifs, ordre déterministe — `projectReach` produit enfin `'guest'` par le vrai port (bouchon du test L3 passé en tête, attendu).
- Choix consignés : `replication`/`managedFiles` non déclarés (activation de la capture différée à L4.4) ; `meetings.get` accordé à l'invité rend le détail interne — remise contractuelle = `guestDocument`, filtrage fin par méthode à arbitrer si voulu.
- Contrôle : sur l'assemblage — meetings-guests 7 + meetings + access-reach + migrations-frozen **99/100** (1 ignoré attendu) ; typecheck + lint:boundaries exit 0. Agent : 125 ciblés + 2957 unit/intégration + 92 unit-web verts (3 échecs `unzip`/`openssl` rejoués verts avec `D:\Git\usr\bin`).
- Intégration **locale** : `e78bc4b3`. Reste : L4.4 (réplication/capture + remise — **débloqué** par L2-c et le port), L4.5 (tables de copies, libellés coordination), L4.8 (lecture) ; statut « par défaut » de `listInvited`/`getGuestCopy` au catalogue des capacités à préciser à leur implémentation (`core/access/catalog.ts` hors périmètre K).
- Livraison : aucune session Cloud ; arbitrage `REP-20261008-1800-K-L4.md`.

### LIV-20261008-1830-K — Moment C MC102 : L2-c réalignement de la copie (R-48 §B.1) (journal réduit, R-42)

- Origine : sous-agent `c66760a1`, commit `6e26eb18` sur `devin/chantier-k-collaboration-local-afef7f9ea98c` (base `9b29ba23`, fusion `94062ce3`).
- Revue (orchestrateur, diff complet) : **levée** — 13 fichiers, +1704/-67, périmètre K respecté. `realign.ts` : état réduit du point (`?reduced=1`, en-tête `x-pos-reduced` exigé — refus sinon), espace fermé, copie préparée **jamais ouverte**, report transactionnel : journal renuméroté (`pending` dont tous les objets désignés sont de portée perdue → `local`/`out-of-scope`, jamais envoyées), réceptions et copies verbatim, conflits/divergences des projets perdus retirés, tables propres filtrées par projet, historique propre ajouté en fin d'`events` (plage `realign`, `sync.0013`), orphelines FK retirées aux seules tables propres, audit `rowVerdict` avant échange, renommages sur le même volume avec repli, `reapplyAfterRealign` ordonné (`at-return` en échec, exception de la règle de saut, marque effacée à la réception). `x-pos-node` annoncé à `/v1/snapshot` ; gardes `isClosed` sur le journal.
- Changement de comportement assumé (§B.1, signalé par l'agent) : réalignement **au même cycle** que la détection ; le conflit `right-removed` d'un projet perdu part avec la copie (rien à arbitrer localement — refus gardés `refused` au journal). Essais repris, attentes durcies.
- Contrôle : sur l'assemblage — sync-realign 5/5, realign-report 4/4, migrations-frozen, sync-protocole-negocie 5/5, sync-replication 9/9 (**86/87**, 1 ignoré attendu) ; sync-conflicts **73/73** ; typecheck + lint:boundaries exit 0. Agent : les 25 fichiers `sync-*` d'intégration verts.
- Intégration **locale** : `94062ce3`. Reste : L2-f (filtrage fin `sync_content_copies`, `copyDocument`/`withdraw`), L2-g (reprise/idempotence, concordance bornée), retouche `audit.ts` par la coordination (libellé des plages `realign`/`scope` — REP L2 point 1).
- Livraison : aucune session Cloud ; journal `docs/chantiers/K-collaboration.md` (entrée datée L2-c).

### LIV-20261008-1800-COORD — Moment C MC101 : L5-1 persistance `link_ends` (gel L5-0) (journal réduit, R-42)

- Origine : sous-agent `d37c46f8`, commit `517c23e2` sur `devin/coord-l5-1` (base `9b9bd803`, fusion `da70ce00`).
- Revue (orchestrateur, diff complet) : **levée** — 9 fichiers, +354/-24, périmètre respecté (`types.ts`/`portfolio.ts` exclus — L5-2/L5-4). Migration `core.0010_link_ends` : reconstruction de `links` style `sync.0011` (`to_id` sans FK), `link_ends` littérale au REP (charge D8 : `ref`, `title`, `state_label`, `category`, `deleted`, `computed_at` — jamais nom/statut de projet, type ni dates), portée projet via le lien, **hors `replicatedTables`** (la concordance comparerait des extrémités différentes selon les postes — fausses divergences ; elle voyage dans l'archive et est réduite par sa portée). `list` sert `toEnd` seulement quand `items` ne détient pas la cible (vrai objet prime, D4) ; `delete` replie `toProjectId` sur `link_ends` (D7), CASCADE emporte la ligne.
- Contrôle : sur l'assemblage — link-ends + migrations-frozen + capture-declarations + sync-portees-coordination **76/77** (1 ignoré : dump d'empreintes conditionnel) ; typecheck + lint:boundaries exit 0. Agent : 84/85 ciblés + 6/6 réduit + 22/24 portfolio/backup ; fumée `node:sqlite` DROP/RENAME sous `foreign_keys=ON`.
- Intégration **locale** : `da70ce00`. Réserves transmises à L5-2 (K) : livrer lien et `link_ends` ensemble au tirage (sinon `foreign_key_check` refuserait l'état réduit) ; `DependencyEnd.nature?: 'replacement'` attend L5-4 ; `types.ts` au port K.
- Livraison : aucune session Cloud ; gel `REP-20261008-1715` (`9b9bd803`).

### LIV-20261008-1700-K — Moment C MC98 : L2-a/b protocole 2 + détection de portée (journal réduit, R-42)

- Origine : sous-agent `4abeefb1`, commit `9b29ba23` sur `devin/chantier-k-collaboration-local-afef7f9ea98c`, fusion `b6cb1689`.
- Revue (orchestrateur, diff complet) : **levée** — 18 fichiers, périmètre K. `/v1/health` et `/v1/identity` annoncent `project-os-sync/2` ; santé lue avant `register`/`syncNow`/`join` ; protocole 1 refusé `UNSUPPORTED` lisible (espace utilisable hors ligne) ; forme v1 préservée sans l'en-tête ; choix de format par l'en-tête annoncé (jamais la forme reçue). `served_scope:<nœud>` au point (intersection servie∩courante, extension `createdIds`, `scopeChanged` au tirage) ; poste : `admitPulledOp` fail-closed (opération dont la portée n'est pas représentée retenue, ordre préservé), `noteScopeChange` idempotent (comparaison locale `null` = non décidable), `needs_realign`, historique `sync.scope_changed`/`scope_restored`, masquage MC38 conservé à la porte de santé.
- Revue CTRL nº6 (`rapport-revue-6.txt`) : CONFORME AVEC RÉSERVE — **défaut réel trouvé et corrigé en coordination `54d7c3e4`** : `leave` effaçait `served_scope:<nœud>` sans condition (déni de service sur un nœud d'un autre compte) ; suppression conditionnée au détachement effectif + deux assertions (`sync-move-leave.test.ts`, 19/19 verts).
- Contrôle : agent — typecheck/frontières exit 0, 269 intégration sync + 24 ignorés, 68 unitaires ; rejeu qualité Q sur l'assemblage : 40/41 (1 ignoré Linux-only) ; verify complet différé (couvert par le run suivant MC99-MC102).
- Intégration **locale** : `b6cb1689` ; correctif `54d7c3e4` ; seuil `MC44-M-2` 120 s sous charge (`edf7969b`, convention du fichier).
- Livraison : aucune session Cloud ; arbitrages `REP-20261008-1600-K-L2.md`.

### LIV-20261008-1745-K — Moment C MC100 : L3-accès (reach, invité par port, conséquences) (journal réduit, R-42)

- Origine : sous-agent `bb89ab65`, commit `11f13d6e` sur `devin/k-l3-droits` (base `b6cb1689`, fusion `dd36076e`).
- Revue (orchestrateur, diff complet) : **levée** — 9 fichiers, périmètre L3-accès exact (`access/**`, contrat `api/access.ts`, écran `PermissionsTable`/css, essais). `reach.ts` : calcul pur `entire`/`partial`/`guest`/`none` fidèle à l'arbitrage (a→d), partagé poste/point ; permission dérivée « invité » via le port `guestsOf` seulement (`access` ne lit jamais `meeting_*` ; port absent → jamais `guest`, comportement assumé avant L4) ; `reach` additif dans `EffectivePermissions` ; conséquences enrichies (« reçu en partie, en lecture seule ») ; attente `access-mission3` enrichie (nouvelle conséquence `partial` devant le droit masqué — comportement L3 voulu, rien de retiré).
- Contrôle : typecheck 0, lint:boundaries conformes ; sur l'assemblage : 5 fichiers access ciblés **23 réussis** (access-reach unit 7 + intégration 2, mission3, access, service-writes) ; côté agent : 42/42 ciblés, build 0, suite complète 4 échecs environnementaux (unzip/openssl absents → 28/28 avec `D:\Git\usr\bin`).
- Intégration **locale** : `dd36076e`. Limites assumées : `'guest'` inatteignable avant L4 (port non fourni) ; invitations non listées à « Membres et rôles » avant L4 ; L3-copies attend L2-c ; MC68-K-5 inchangé.
- Livraison : aucune session Cloud ; journal K porté par la coordination (fichier non attribué à l'agent).

### LIV-20261008-1730-O — Moment C MC99 : L6 hébergement (a–d) (journal réduit, R-42)

- Origine : sous-agent `27452979`, commit `2d65f802` sur `devin/o-l6-hebergement` (base `b6cb1689`, fusion `10bfcb3d`).
- Revue (orchestrateur, diff complet) : **levée** — 9 fichiers, périmètre O + empreinte `hosting.0002` (additive, `hosting.0001` figée). L6-a : bannière de responsabilité + case à cocher + `window.confirm` au premier lancement (confirmation portée par l'écran, PAS par le contrat `hosting.ts` — choix consigné, à revoir si la coordination veut `confirm` côté API). L6-b : refus de lancement si le compte a ouvert un **autre exemplaire du même espace** (interprétation bornée de « compte non réservé » — « machine réservée » non vérifiable, limite écrite §3 de la doc). L6-c : sauvegarde planifiée 24 h par tick interne (5 min, application ouverte, point arrêté seulement, jamais de `schtasks`/service ; WeakRef/unref, gabarit du planificateur N). L6-d : `docs/exploitation/POINT_SYNCHRONISATION.md` aligné (le nom sans `exploitation/` dans le REP était imprécis — fichier réel mis à jour).
- Contrôle : typecheck 0, lint:boundaries conformes ; sur l'assemblage : hosting+point-package+migrations-frozen **84 réussis / 2 ignorés** (openssl présent dans le PATH — les skips restants sont Linux-only) ; e2e hosting 1/1 côté agent.
- Intégration **locale** : `10bfcb3d`. Reste humain inchangé : HTTPS 2 machines, exploitant/WinSW, profil itinérant, « Fin de tâche » réel, acceptation Q-20.
- Note d'environnement de l'agent : `ELECTRON_RUN_AS_NODE=1` traînait dans sa session — un e2e peut échouer « Process failed to launch » si elle est présente ; retirée avant l'essai. À re-vérifier avant chaque run e2e.
- Livraison : aucune session Cloud ; journal `docs/chantiers/O-hebergement.md`.

### LIV-20261008-1615-Q — Moment C MC97 : variantes L7 N1–N4 (qualité, deux postes réels) (journal réduit, R-42)

- Origine : sous-agent `14f57239`, commit `4a6c33ee` sur `devin/q-l7-variantes` (depuis `202dd57c`, fusion fast-forward).
- Revue (orchestrateur, diff complet) : **levée** — 6 fichiers, tous dans le périmètre Q (`tests/qualite/**`, aides incluses, journal). Quatre specs nouveaux : **N1** coupure par arrêt du *processus* du point puis redémarrage même `POS_SYNC_DATA`/port (sync KO annoncée, `pending` conservé, reprise sans perte) ; **N2** persistance DPAPI après fermeture applicative complète (`page.close()` — quit propre, nécessaire : un kill dur empêche le flush de `os_crypt.encrypted_key` → coffre illisible au relancement, comportement produit sain) ; **N3** droits retirés puis rendus propagés (`FORBIDDEN` complet puis écriture retrouvée) ; **N4** réinscription après perte du nœud (`confirm` exigé, autre compte `FORBIDDEN`, nouveau nœud, `old-node`/`resend`). Aides étendues sans casse (`point.stop()/restart()`, `opts.port`, `attendreFin`, `proc` exposé).
- Contrôle : **4/4 specs verts sur l'assemblage** (19,2 s) après `build` ; côté agent : typecheck vert, 4 specs + 22 specs deux-postes existants verts.
- Intégration **locale** : fast-forward `4a6c33ee` sur `devin/preparation-locale`. Les 4 variantes L7 automatisables sont prouvées ; restent bloqués les scénarios invité/compte partiel (L4/L5) et les jalons matériels (humain).
- Livraison : aucune session Cloud ; journal `docs/chantiers/Q-qualite.md` (entrée `2026-10-08T10:08Z`, passage 37).

### LIV-20261008-1530-K — Moment C MC96 : tirage filtré par compte (fin du lot L1) (journal réduit, R-42)

- Origine : sous-agent `70b0d15b`, commit `869cfd1c` sur `devin/chantier-k-collaboration-local-afef7f9ea98c` (rebasé sur `66067a0a`, fusion fast-forward).
- Revue (orchestrateur, diff complet) : **levée** — 12 fichiers, tous dans le périmètre K (sync/**, sync-server/**, essais sync, journal K). `pull(account, after)` filtre chaque opération à la portée du compte : identifiants désignés (colonne `entities` du journal, `createdIds`, `baseRevs`, paramètres de premier niveau ≤ 64 car.) résolus dans les tables à portée déclarée, `rowVerdict` identique à l'état réduit, **fail-closed** (toute ligne non `delivered` retient l'op) ; mémoire `sync_entity_scope` (migration `sync.0012`, station/point seul) pour les objets supprimés franchement ; curseur borné ; `last` adopté par le poste quand tout est refusé ; `served_scope` effacée à la réinscription sous un autre compte (nit CTRL nº3 résorbé).
- Contrôle : 118/119 essais ciblés verts sur l'assemblage (1 ignoré attendu) — `sync-pull-filtre` 4/4, `sync-join-reduit`, `sync-etat-reduit`, `sync-historique-poste`, `migrations-frozen` (empreinte `sync.0012` ajoutée), `recordings-shares`, `controle-chevauchements`. **La trace `FOREIGN KEY constraint failed` du poste réduit a disparu** : l'opération hors portée n'est plus servie. Agent : typecheck vert, frontières conformes, 264 sync + 24 ignorés, unitaires 186/186.
- Intégration **locale** : fast-forward `869cfd1c` sur `devin/preparation-locale` ; `npm run verify` complet relancé (journal `$env:TEMP\verify-869cfd1c.log`).
- Limite assumée (journal K) : réalignement réduit renvoyé à L2 ; objets sans ligne vivante ni mémoire servis à tous par convention (portée espace) ; identifiants > 64 car. et clés primaires composées non sondés (portés par leur parent).

### LIV-20261008-1400-COORD — Triage du verify `f62f8353` (6 échecs) ; attentes alignées `3267fd6a` ; verify vert (journal réduit, R-42)

- Origine : `npm run verify` sur `f62f8353` (post-MC93/94/95) — 5 fichiers, 6 essais en échec ; triage et corrections par la coordination.
- Triage : **environnement** (`access-review-m2` ×2, `extensions-x3-securite` — `unzip`/`openssl` absents du PATH ; verts avec `D:\Git\usr\bin`) ; **charge** (`extensions-schedule` : timeout 20 s sous 294 workers, vert isolé) ; **attente périmée EC-63** (`controle-chevauchements` : la note « fiche lue sur sa branche » cite désormais la référence — reproduction manuelle de l'outil à l'appui) ; **effet voulu de la jonction réduite** (`recordings-shares` : poste C joint réduit sans le projet du partage n'a plus la ligne — `project_id REFERENCES projects(id)` rend l'opération tirée inapplicable, consignée `failed` sans bloquer la file).
- Correction : commit `3267fd6a` (deux attentes, fichiers des chantiers contrôle et M — modification bornée de coordination, annoncée dans `SUIVI_LOCAL.md`). Vérifié : 36/36 aux deux fichiers rejoués.
- `npm run verify` sur `3267fd6a` (PATH `D:\Git\usr\bin`, `ELECTRON_RUN_AS_NODE` retiré) : **2930 tests réussis, 72 ignorés ; 106 e2e réussis ; sortie 0**.
- Demandes portées : K (le tirage filtré par compte doit cesser de servir des opérations hors portée — le `failed` consigné sur le poste réduit en est la trace intermédiaire) ; CTRL (revue nº4 des deux attentes, `rapport-revue-4.txt`).

### LIV-20261007-2230-S — Moment C MC92 : guide aligné sur l'assemblage `afef7f9` (demande MC75) (journal réduit, R-42)
- Origine : sous-agent de fond `b723bbd0` de la session locale (rôle S), worktree `project-os-wt\s-afef7f9ea98c`, commit `3f0da6f4` sur `devin/chantier-s-guide-local-afef7f9ea98c`.
- Revue (orchestrateur, non auteur, diff complet) : **levée** — attributions respectées (`docs/guide/**` 16 fichiers + `docs/chantiers/S-guide.md` seulement) ; 9 divergences corrigées avec preuves (arrivée « Mon travail », menu personnalisable et modèles d'équipe, « Toutes les rubriques », « Aide », charte et icônes MC86, panneaux d'extension sur « Mon travail »/« Projets », référence `afef7f9` ; captures de `0a52027` explicitement signalées périmées).
- Contrôle : `node docs/guide/verifier-guide.mjs` — **liens et images valides** (108 images ; 42 états identiques à STATUS.md ; 45 citations retrouvées ; 25 extraits du produit retrouvés). Correction préalable de coordination : `verifier-guide.mjs` normalise désormais les `\r\n` des fichiers lus (échec sur extraction Windows `autocrlf`, remonté par S — `7eddfc80`).
- Intégration **locale** : fusion `b851660d` sur `devin/preparation-locale`. Pas de `verify` complet requis pour un lot purement documentaire ; `git diff --check` propre ; tests non concernés.
- Restes à faire (hors périmètre du lot) : captures `docs/guide/images/**` à refaire sur l'interface actuelle (passage e2e de captures nécessaire — les écrans nouveaux n'ont aucune image) ; recette humaine Windows inchangée.
- Livraison : aucune session Cloud ; le journal daté est dans `docs/chantiers/S-guide.md` (commit `3f0da6f4`).

### LIV-20261007-1845-G, -U, -N, -K, -L, -M — Moment C MC90 : suites MC88/MC89 des six chantiers intégrées localement sous Windows (journal réduit, R-42)
- Origine : poussées des chantiers en réponse aux livraisons du 2026-10-06 (G `1a87ec3`, K `47a5b2a`, L `1d4bc9d`, M `f6e4ab9`, N `e9b00b0`, U `035486a`), reprises par la session locale sur la branche d'assemblage `devin/preparation-locale` (reprise demandée par `docs/PROMPT_REPRISE_PARALLELE_DEVIN.md` ; assemblage de base `fdf2c1a`).
- Revue : `../chantiers/controle/revues/2026-10-07-moment-C-MC90.md` — un relecteur indépendant en lecture seule (portée assemblage : attributions, existence des défauts corrigés, aucun chevauchement de fichiers ou de fonction identifié) + niveau diff par la session locale : `check-overlaps --chantier` « aucun chevauchement trouvé » (sortie 0) et fusion à blanc propre pour les six ; corrections MC88-M-1 (`connectors.0004` : `connector_syncs_no_delete` retiré, `no_update` gardé, essai du retrait générique), MC88-U-2 (`closeWorkspaceGuarded` en fonction pure, ordre essayé), MC88-N-1a/N-3/N-5, L-18 (précisions d'accès de K, refus sans accès essayé), MC88-L-1/MC89-L-1 (borne du tableau HTML par cellule), R-41 et libellés PDF vérifiés au diff.
- Intégration **locale** (rien de poussé) : fusions `bf28f45` (G), `c16e3d8` (U), `4ff949b` (N), `c49d473` (K), `4c5aaeb` (L), `72aa21a` (M) sur `devin/preparation-locale` ; tests ciblés après chaque fusion (U 13/13, N 11/11, K 2/2, L 14/14, M 39/39, sortie 0) ; `npm run verify` de 18:29Z à 18:43Z sur l'arbre `72aa21a` (avec les fichiers de préparation non commités et la correction du test de messagerie) : **2 910 tests réussis, 72 ignorés** (fichiers : 285 réussis, 5 ignorés) ; **105 e2e réussis, 1 ignoré** ; sortie 0. Migration nouvelle figée : `connectors.0004_station_syncs`.
- Livraisons : **aucune possible** — session locale sans sessions Cloud des chantiers, ni guetteur ni déclencheurs ; les demandes portées ci-dessous attendent la reprise par la coordination.
- Demandes portées : K (`sync/station.ts` : lever/recréer les `BEFORE DELETE` des tables propres au poste dans la transaction du retrait, ou refus clair — MC88-N-2, archives antérieures aux déclarations `extensions.0007`/`connectors.0004` ; `connector_mail_sends_no_delete` au lot L2 — MC88-M-8) ; N (`extensions.0008` : rétablissement des `*_no_delete`, MC88-N-1b) ; M (proposition du relecteur indépendant : essai statique « aucun DELETE hors retrait » pour `connector_syncs`, symétrique à N-1a) ; G, L, U (aucune relance).

### LIV-20261006-1830-L, -K, -M — Moment C MC89 (L : exports PDF par le port ; accusé de K) ; réponse L-18 ; information à M (journal réduit, R-42)
- Origine : lot de L `bdfb00e`/`b2ccec2` (réponse à LIV-20261006-1710-L) ; accusé de K `fc22581` (LIV-20261006-1800-K, fiche seule : décisions MC88-U-9, U-10, N-1/N-2, relevé M-8) ; demande L-18.
- Revue : `../chantiers/controle/revues/2026-10-06-moment-C-MC89.md` (un relecteur indépendant) : L **levé sous réserves** (MC89-L-1 : MC88-L-1 atteignable par le produit) ; K **levé**. Réponse : `reponses/REP-20261006-1820-L-18.md` (contrat et registre par la coordination ; précision d'accès des exports transmise à K).
- Intégration poussée : fusions L `782f74a`, K `6916135`, revue et documents `26428f5` (`npm run verify` de 18:05:58Z à 18:18:59Z sur `26428f5` : 2967 tests réussis, 36 ignorés (fichiers : 286 réussis, 1 ignoré) ; 105 e2e réussis, 1 ignoré ; sortie 0). Aucune migration nouvelle. Ligne `UC23.export-pdf` au registre ; ligne au §8 de `CONTRACTS.md`.
- Livraisons : trois déclencheurs créés de 18:20:01Z à 18:20:03Z, tirés une fois chacun (L 18:20:07Z, K 18:20:08Z, M 18:20:09Z), `ROUTINE_RUN_STATUS_SUCCEEDED` pour les trois, puis supprimés. Textes : `scratchpad/gen/mc89/liv/*.final.txt` de la session de coordination.
- Demandes portées : L (MC89-L-1 avec MC88-L-1 et L-2, essai par le produit ; L-3, L-4, L-8 ; corriger le texte de L-18) ; K (précision d'accès de `documents.exportPlanningPdf` et `documents.exportProjectXml`, libellé de `documents.exportView`) ; M (information : le L1 de K lèvera les déclencheurs pendant le retrait ; d'ici là, voie (a) migration `connectors.0004` ou (b) les trois tables de connexion hors `stationTables`).

### LIV-20261006-1800-M, -N, -U, -K, -L, -G — Moment C MC88 (G, K, L, N, U et lot de la coordination intégrés ; M non levé) ; réponse M-19 (journal réduit, R-42)
- Origine : poussées des chantiers en réponse à LIV-20261006-1610 (G `d04464b`, L `1afbf83`, M `135b637`, N `4bc0497`, U `0bd60f7`) et à LIV-20261006-1710-K (K `28c25ec`, fiche seule) ; demande M-19 ; constat de U sur l'outil de contrôle.
- Revue : `../chantiers/controle/revues/2026-10-06-moment-C-MC88.md` (cinq relecteurs indépendants) : L **levé sous réserves** (MC88-L-1, L-2) ; G **levé** ; N **levé sous réserves** (MC88-N-1 à N-3) ; **M non levé (MC88-M-1, bloquant** : `connector_syncs` propre au poste garde `connector_syncs_no_delete`, le retrait générique échoue) ; U **levé sous réserves** (MC88-U-2) ; K **levé** ; lot de la coordination **levé sous réserves** (MC88-C-1 à C-4, C-6 corrigés dans `921bb1d`). Réponse : `reponses/REP-20261006-1720-M-19.md` (option (a), exemples des essais de capture pris dans `portfolio`).
- Intégration poussée : fusions K `b7827b1`, G `bdb5ba4`, L `0f7e04b`, N `c1a8777`, U `71decdc`, coordination `f1b2354` (`coord-mc88` : `9a07164`, `921bb1d`), revue et documents `8146830` (`npm run verify` de 17:35:59Z à 17:48:33Z sur `8146830` : 2963 tests réussis, 36 ignorés (fichiers : 285 réussis, 1 ignoré) ; 104 e2e réussis, 1 ignoré ; sortie 0). Migration nouvelle figée : `extensions.0007_station_runs`. M `135b637` non intégré.
- Livraisons : six déclencheurs créés de 17:49:19Z à 17:49:55Z, tirés une fois chacun (M 17:50:01Z, N 17:50:02Z, U 17:50:02Z, K 17:50:03Z, L 17:50:04Z, G 17:50:05Z), `ROUTINE_RUN_STATUS_SUCCEEDED` pour les six, puis supprimés. Textes : `scratchpad/gen/mc88/liv/*.final.txt` de la session de coordination.
- Demandes portées : M (MC88-M-1 : migration `connectors.0004` ou `connector_syncs` hors `stationTables`, essai du retrait générique ; M-2 à M-7 ; déclaration de `providers` possible) ; N (N-1 : essais de la trace ; N-3 à N-7) ; U (U-2 : ordre fermeture/garde en fonction pure ; U-1, U-3, U-4) ; K (U-9, U-10 pour L1 ; N-1, N-2 retrait générique dans `station.ts` ; M-8 pour L2) ; L (L-1, L-2 dans le lot PDF ; L-3) ; G (aucune relance). Lot PDF de L (`bdfb00e`, poussé à 17:20Z) : moment C suivant.

### LIV-20261006-1710-L, -K — Moment C MC87 (lot de la coordination : portées R-48 du cœur, de `finance`, `portfolio`, `imports` ; règle MC86-K-1 ; port d'impression en PDF L-17) (journal réduit, R-42)
- Origine : à faire de la coordination issus du moment C MC86 (LIV-20261006-1610) ; demande de K (accusé `25aa342`) de recopier la règle MC86-K-1 ; réponse `reponses/REP-20261006-1630-L-17.md`.
- Revue : `../chantiers/controle/revues/2026-10-06-moment-C-MC87.md` (deux relecteurs indépendants) : A (portées, règle) **levé sous réserves** ; B (port d'impression) **levé sous réserves** ; réserves corrigées par la coordination (`7486921`). Aucun bloquant.
- Intégration poussée : branche `coord-portees` (`8737633`, `a546fb7`, `7486921`), fusion `37504c3`, revue et documents `2d247d4` (`npm run verify` de 16:47:48Z à 17:00:35Z sur `2d247d4` : 2953 tests réussis, 36 ignorés (fichiers : 283 réussis, 1 ignoré) ; 104 e2e réussis, 1 ignoré ; sortie 0). Aucune migration nouvelle.
- Livraisons : deux déclencheurs créés à 17:01:45Z et 17:01:46Z, tirés une fois chacun (L 17:01:49Z, K 17:01:50Z), `ROUTINE_RUN_STATUS_SUCCEEDED` pour les deux, puis supprimés. Textes : `scratchpad/gen/mc87/liv/{L,K}.final.txt` de la session de coordination.
- Demandes portées : L (brancher `exportViewPdf` / `exportPlanningPdf` sur `ctx.print` avec un e2e dans l'application construite ; borne de 20 000 lignes par impression, choix réversible R-42 tiré de la mesure MC87-B-3) ; K (MC87-A-3 : combinaison des deux extrémités d'un lien et place d'une ligne « origine seule » dans la portée d'une opération, en tête de L1 avec un essai ; MC87-A-4 : `viaItem`). Reste à la coordination : `expectedAccountId` (contrat d'appel du pont) avant L3 de K.

### LIV-20261006-1610-K, -L, -M, -U, -G, -N — Moment C MC86 (K lot L0 de R-48, L, M, U intégrés) ; réponses L-17 et M-18 ; portées des tables transmises (journal réduit, R-42)
- Origine : poussées détectées par le guetteur à 15:16:58Z (K `afa0af0`, L `ccf77a5`, M `bbd7d01`, U `255a75a`), réponses aux livraisons LIV-20261006-1450.
- Revue : `../chantiers/controle/revues/2026-10-06-moment-C-MC86.md` (quatre relecteurs indépendants en parallèle) : K **levé sous réserves** (MC86-K-1 avant le code de L1) ; L **levé sous réserves** (MC86-L-2, L-3 ; L-1 et L-6 pour le port L-17) ; M **levé sous réserves** (MC86-M-1 à M-3) ; U **levé sous réserves** (MC86-U-1 à U-3 ; MC86-COORD-1). Aucun bloquant. Réponses : `reponses/REP-20261006-1630-L-17.md` (port d'impression, option (a), construit par la coordination) et `reponses/REP-20261006-1630-M-18.md` (client SMTP du projet gardé, `nodemailer` non employé).
- Intégration poussée : fusions `9ca34e0` (K), `136cb9a` (L), `d0248d5` (M), `bcb50f3` (U), revue et documents `4c6488e` (`npm run verify` de 15:53:26Z à 16:07:11Z sur `4c6488e` : 2946 tests réussis, 36 ignorés (fichiers : 281 réussis, 1 ignoré) ; 103 e2e réussis, 1 ignoré ; sortie 0 ; même arbre que l'assemblage d'essai `bba8cf8` vérifié de 15:20:02Z à 15:33:22Z avant les relectures). Aucune migration nouvelle. Fin de l'autorisation ponctuelle de K sur `types.ts` et `CONTRACTS.md` §9.
- Livraisons : six déclencheurs, créés de 16:07:53Z à 16:09:20Z, tirés une fois chacun (K 16:07:56Z, L 16:08:16Z, M 16:08:36Z, U 16:08:59Z, G 16:09:10Z, N 16:09:23Z), `ROUTINE_RUN_STATUS_SUCCEEDED` pour les six, puis supprimés. Textes : `scratchpad/gen/mc86/liv/*.txt` de la session de coordination.
- Demandes portées : K (MC86-K-1 : texte corrigé de la règle dans la fiche, recopié par la coordination ; K-2, K-3, K-5, K-6 avec autorisation ponctuelle limitée à une phrase du §9, K-7 ; L1 puis L2, L3 possible ; `expectedAccountId` ajouté par la coordination avant L3) ; L (L-2, L-3, L-4, L-9 ; L-17 répondue ; portées de `documents`) ; M (M-1 à M-8 ; M-18 répondue ; portées de `recordings`, `connectors`, `providers` avec MC86-K-8 et les [?]) ; U (U-1 à U-5, U-7, MC86-COORD-1 ; portées de `ui` et accord de K sur l'ADR-U1 §4.1 à §5) ; G (portée de `packs`) ; N (portées d'`extensions`, [?] des exécutions). Portées du cœur, de `finance`, `portfolio` et `imports` : à déclarer par la coordination avant L2.

### LIV-20261006-1450-K, -U, -M, -L — Décisions Q-21, Q-22, Q-23 ; pré-câblage Q-23 ; U-11 ; moment A de la construction de R-48 (journal réduit, R-42)
- Origine : réponses du propriétaire à Q-21, Q-22, Q-23 (2026-10-06, 13:47Z ; `reponses/REP-20261006-1347-R-48-Q21.md`, `-R-50-Q22.md`, `-R-52-Q23.md`, consignées dans `b5a2d5a`).
- Travaux de la coordination relus par des agents indépendants et intégrés : pré-câblage Q-23 (`lucide-react`, `node-diff3`, `imapflow`, `nodemailer` ; contrôle des licences sur toute la fermeture, contrôle après regroupement, avis tiers ; fusion `3aafef0`, revue `../chantiers/controle/revues/2026-10-06-pre-cablage-Q23.md`, levée sous réserves puis réserves levées) ; U-11 (Studio branché sur la garde de sortie ; fusion `57c4523`, revue `…-U11-coordination.md`, levée) ; moment A de la construction de R-48 (mission 4 de K, CH-49 ; fusion `7540b58`, revue `…-moment-A-K-R48.md`, chevauchements résolus après deux relectures ; réponses `reponses/REP-20261006-1400-K-R48.md`).
- Intégration poussée : `bedb968` (`npm run verify` de 14:35:03Z à 14:47:44Z sur `7540b58` : 2921 tests réussis, 36 ignorés (fichiers : 275 réussis, 1 ignoré) ; 103 e2e réussis, 1 ignoré ; sortie 0).
- Livraisons : quatre déclencheurs, créés de 14:49:07Z à 14:50:25Z, tirés une fois chacun (K 14:49:10Z, U 14:49:42Z, M 14:50:08Z, L 14:50:30Z), `ROUTINE_RUN_STATUS_SUCCEEDED` pour les quatre, puis supprimés. Textes : `scratchpad/gen/q23/liv/*.txt` de la session de coordination.
- Demandes portées : K (lancement de la mission 4 : L0 d'abord, portée des tables des dix modules, U-16 (a), accord ADR-U1, `node-diff3` en L4) ; U (charte à carte blanche appliquée puis présentée, icônes `lucide-react` selon les règles « sans surcharge », U-11 traitée, mineurs U11-1, U11-3, reste de MC74-UC-1) ; M (`imapflow` et `nodemailer`, `logger: false`, MC84-M-1) ; L (étude du port `printToPDF`, demande de contrat). Choix réversibles : `REGISTRE_DECISIONS.md` (lignes du 2026-10-06).

### Moment C MC85 — U (suites de MC84), aucune livraison (journal réduit, R-42)
- Revue : `revues/2026-10-06-moment-C-MC85.md` (un relecteur indépendant) : U `34f12c2` + `8e0ea2b` (fiche) **levé**, sans réserve (informations MC85-U-1 à U-3). Aucun bloquant.
- Intégration poussée : fusion `790bcbd` (`npm run verify` de 09:05:30Z à 09:18:06Z sur `790bcbd` : 2870 tests réussis, 36 ignorés ; 102 e2e réussis, 1 ignoré ; sortie 0). Aucune migration nouvelle.
- Aucune livraison (choix réversible R-42 : rien à faire, pas de cycle d'accusé). En attente : MC84-M-1 pour la prochaine livraison de M ; U-16 (a) pour K avec le moment A de la construction de R-48.

### LIV-20261006-0845-U — Moment C MC84 (M et U intégrés) et réponse à U-16 (journal réduit, R-42)
- Revue : `revues/2026-10-06-moment-C-MC84.md` (deux relecteurs indépendants en parallèle) : M `0b5aa41` + `d14aa46` **levé** (mineur MC84-M-1) ; U `8a2643c` + `52bc841` **levé** (mineurs MC84-U-1 à U-4). Aucun bloquant. Réponse à U-16 : `reponses/REP-20261006-0845-U.md`. Texte : `scratchpad/gen/mc84/liv/U.txt` de la session de coordination.
- Intégration poussée : fusions `1fcc28e` (M), `71b34af` (U), revue `9ff6386` (`npm run verify` de 08:26:40Z à 08:39:20Z sur `71b34af` : 2867 tests réussis, 36 ignorés ; 102 e2e réussis, 1 ignoré ; sortie 0). Aucune migration nouvelle.
- Livraison : déclencheur créé à 08:40:08Z, tiré une fois à 08:40:11Z, `ROUTINE_RUN_STATUS_SUCCEEDED`, puis supprimé. **Aucune livraison à M** (choix réversible R-42 : un seul mineur, MC84-M-1, porté à sa prochaine livraison).
- Demandes portées : U (U-16 répondue ; MC84-U-1 à U-5). Proposition U-16 (a) à porter à K avec le moment A de la construction de R-48.

### LIV-20261006-0800-M — Moment C MC83, M non intégré (journal réduit, R-42)
- Revue : `revues/2026-10-06-moment-C-MC83.md` (un relecteur indépendant) : M `0b5aa41` **levé sous réserves** par le relecteur, **non intégré** par la coordination : MC83-M-1, régression (garde de `recordings.meeting` au niveau du projet : un compte au droit porté par la réunion seule perd le panneau d'enregistrement). Mineurs MC83-M-2 à M-4. Texte : `scratchpad/gen/mc83/liv/M.txt` de la session de coordination.
- Aucune intégration de code (assemblage inchangé, `2a51662` pour le code) ; revue et registre poussés (`d53d6b0`). `npm run verify` non lancé.
- Livraison : déclencheur créé à 07:57:25Z, tiré une fois à 07:57:28Z, `ROUTINE_RUN_STATUS_SUCCEEDED`, puis supprimé.
- Demandes portées : M (MC83-M-1 : avec `partial`, faire la lecture de `recordings.meeting` et n'afficher « ne peut pas lire » que pour `no` ou un refus ; limite écrite ; essais au droit porté par la réunion et `no` ; mineurs M-2 à M-4). Choix réversible : correction avant intégration (précédent MC50).

### LIV-20261006-0735-M, -U — Moment C MC82 (et suites de MC81) (journal réduit, R-42)
- Revue : `revues/2026-10-06-moment-C-MC82.md` (un relecteur indépendant) : M `50e1287` **levé sous réserves** (MC82-M-1 : cause de l'échec intermittent de l'e2e `ux-droits-sans-trace` non établie ; MC82-M-2 : autres lectures de M sans contrôle du droit ; mineurs M-3, M-4) ; `268ad28` (fiche) contrôlé par la coordination. Aucun bloquant. Textes : `scratchpad/gen/mc82/liv/*.txt` de la session de coordination.
- Intégration poussée : fusion `6e4b3af`, revue `233d859` (`npm run verify` de 07:19:49Z à 07:33:21Z sur `6e4b3af` : 2855 tests réussis, 36 ignorés ; 102 e2e réussis, 1 ignoré ; sortie 0). Aucune migration nouvelle.
- Livraisons : deux déclencheurs créés à 07:34:19Z, tirés une fois chacun à 07:34:23Z, `ROUTINE_RUN_STATUS_SUCCEEDED` pour les deux, puis supprimés.
- Demandes portées : M (MC82-M-1 fiche corrigée, MC82-M-2 lectures sous condition de droit, M-3, M-4 ; MC81-M-1 à M-3) ; U (piste de la course dans « Mon travail », essai `ux-droits-sans-trace` rendu déterministe et explicite en cas d'échec). Choix réversibles : une seule livraison à M pour MC81 et MC82 ; piste confiée à U sans la tenir pour établie.

### Moment C MC81 — M (RW3-M-1, un seul accord d'enregistrement en vigueur), livraison reportée après MC82 (journal réduit, R-42)
- Revue : `revues/2026-10-06-moment-C-MC81.md` (un relecteur indépendant) : M `1456833` **levé** (mineurs MC81-M-1 à M-3, informations M-4, M-5). Aucun bloquant.
- Intégration poussée : fusion `3a89cc2` (`npm run verify` de 06:56:45Z à 07:09:59Z sur `3a89cc2` : 2855 tests réussis, 36 ignorés ; 102 e2e réussis, 1 ignoré ; sortie 0). Aucune migration nouvelle.
- Livraison à M reportée : M a poussé `50e1287` à 07:03Z (lecture des propositions sous condition de droit, après un échec de son `verify` sur l'e2e `ux-droits-sans-trace` de U) ; moment C MC82, puis une seule livraison pour MC81 et MC82 (choix réversible R-42). Texte préparé : `scratchpad/gen/mc81/liv/M.txt` de la session de coordination.

### LIV-20261006-0630-M — Contrôles visuels Windows du 2026-10-06 (journal réduit, R-42)
- Origine : contrôles visuels de l'agent de recette sur l'application installée 0.8.0 (`eef4ffcf`), `claude/recette-windows` `c3df404`. Tri : `docs/qualite/recette-windows-2026-10-06-cfcafd63-controles-visuels-suites.md` (`ce4d95b`). Texte : `scratchpad/gen/rw3/liv/M.txt` de la session de coordination.
- Défaut **RW3-M-1** confié à M : un nouvel « accordé » est accepté alors qu'un accord est en vigueur ; pendant une capture, il fait jeter l'audio à l'arrêt avec « accord retiré » (essai de la coordination sur `7a525bf`, non versé). Choix réversible R-42 : refuser un second accord tant que le premier est en vigueur et retirer le bouton dans ce cas ; autre voie laissée à M (accords successifs tolérés, comme pour les envois).
- Déclencheur créé à 06:26:55Z, tiré une fois à 06:27:15Z, `ROUTINE_RUN_STATUS_SUCCEEDED`, puis supprimé. Aucune livraison à N ni sur les délais dépassés de la nuit (en attente d'une reprise de jour).

### Moment C MC80 — coordination (essais de la sauvegarde préalable sous Windows), aucune livraison (journal réduit, R-42)
- Origine : recette de nuit Windows du 2026-10-06 sur `cfcafd63` (`claude/recette-windows` `f5cb7bd`) : 2770 réussis, 5 échecs (deux essais neufs de MC79, trois délais dépassés de M et N).
- Revue : `revues/2026-10-06-moment-C-MC80.md` (un relecteur indépendant) : `coord-ec60d` `e957c32` **levé sous réserves** (mineurs MC80-CO-1, CO-3, CO-4). Cause des deux échecs confirmée : `mkdtempSync` refusé sous Windows sur un chemin trop long, refus expliqué.
- Intégration poussée : fusion `06bd88b` (`npm run verify` de 00:28Z à 00:40Z sur l'arbre identique `bae05ba` : 2850 tests réussis, 36 ignorés ; 102 e2e réussis, 1 ignoré ; sortie 0).
- Aucune livraison : les trois délais dépassés (`recordings-shares` de M, `extensions-schedule` de N) ne sont pas attribués avant une relance de jour sous Windows ([H] maintenance automatique de Windows à 02:00) ; proposition au propriétaire : déplacer la recette de nuit.

### Moment C MC79 — coordination (suites de MC78 : EC-60, recette de nuit), aucune livraison (journal réduit, R-42)
- Revue : `revues/2026-10-05-moment-C-MC79.md` (deux relecteurs indépendants) : `coord-ec60c` `530a949` (base en lecture seule, disque plein, entrée-sortie ; sauvegarde préalable à une mise à jour expliquée), `dc2e708` (extrait des essais en échec, masquage du nom DNS du poste et des domaines) **levés sous réserves** (MC79-CO-3, levée par `87771ec`) ; `87771ec` **levé sous réserves** (mineurs MC79-B-2 à B-4). Aucun bloquant.
- Intégration poussée : fusion `5ea7d98` (`npm run verify` de 20:45Z à 20:57Z sur l'arbre identique `d3352a7` : 2850 tests réussis, 36 ignorés ; 102 e2e réussis, 1 ignoré ; sortie 0).
- Aucune livraison. Restes à la coordination, sans urgence : MC79-B-2 à B-4, MC79-CO-5 ; MC78-CO-4 à K avec sa prochaine livraison. Recette de nuit (02:00, heure de Paris) : prendra cet assemblage.

### Moment C MC78 — coordination (EC-60 suite, recette de nuit) et N, aucune livraison (journal réduit, R-42)
- Revue : `revues/2026-10-05-moment-C-MC78.md` (deux relecteurs indépendants) : coordination `coord-ec60b` (`86a4085` EC-60 : ouverture dont la première écriture est refusée expliquée, nom de dossier de plus de 255 rendu `ENAMETOOLONG` ; `79853b7` : rapport de la recette de nuit qui nomme les essais en échec) **levée sous réserves** (MC78-CO-1, CO-2) ; N `8751bd9` (MC77-N-1) **levé**, fiche `df5d912` ajoutée sans relecture séparée (MC78-N-1 levée). Aucun bloquant. `check-overlaps --chantier N` : 0 bloquant.
- Origine : reprise de recette Windows sur `eef4ffcf` et premier essai de nuit (`claude/recette-windows` `16f5f25`) ; tri `docs/qualite/recette-windows-2026-10-05-eef4ffcf-suites.md`.
- Intégration poussée : fusions `4dd0f6c` (coordination) et `1190d3b` (N) (`npm run verify` de 19:54Z à 20:06Z sur l'arbre identique `0d5524d` : 2846 tests réussis, 36 ignorés ; 102 e2e réussis, 1 ignoré ; sortie 0).
- Aucune livraison : N n'a rien à faire ; la proposition MC78-CO-4 part avec la prochaine livraison à K. Réserves MC78-CO-1, CO-2 et mineurs CO-3, CO-5, CO-6 : correctif suivant de la coordination.

### LIV-20261005-1915-N — Moment C MC77 (journal réduit, R-42)
- Revue : `revues/2026-10-05-moment-C-MC77.md` (un relecteur indépendant) : N `eab7d04` (MC76-UB-2) **levé sous réserves** (MC77-N-1) ; fiche N `3404b5d` ajoutée (MC77-N-2 levée). Aucun bloquant.
- Intégration poussée : fusions jusqu'à `b17e025`, revue `4b6add2` (`npm run verify` de 19:11Z à 19:23Z sur `a0c1a64` : 2844 tests réussis, 36 ignorés ; 102 e2e réussis, 1 ignoré ; sortie 0). Aucune migration nouvelle.
- Livraison : un déclencheur créé à 19:23:35Z, tiré à 19:23:38Z, `ROUTINE_RUN_STATUS_SUCCEEDED`, supprimé. Demande portée : MC77-N-1 (« bibliothèque des packs » à `plan.ts:150`, assertion, phrase de la fiche) ; pas d'accusé séparé.

### LIV-20261005-1840-N, -U — Moment C MC76 (journal réduit, R-42)
- Revue : `revues/2026-10-05-moment-C-MC76.md` (deux relecteurs indépendants) : G `2724090`, M `bfe084a`, N `d5fef29`, U `40d86ad` **levés** ; accusés L `619fb5a`, S `f549ea3` conformes ; fiches seules M `0b596de`, N `c38dab1`, G `63ce3ea` ajoutées par la coordination. Aucun bloquant, aucune réserve ; réserves MC75-UA-1, L-1, N-1 levées. Textes : `scratchpad/gen/mc76/liv/*.txt` de la session de coordination.
- Intégration poussée : fusions jusqu'à `28bd26b`, revue `003bbab` (`npm run verify` de 18:36Z à 18:48Z sur `cb7b0d6` : 2844 tests réussis, 36 ignorés ; 102 e2e réussis, 1 ignoré ; sortie 0 ; `63ce3ea` ajouté ensuite, fiche seule). Aucune migration nouvelle.
- Livraisons : deux déclencheurs créés à 18:48:51Z, tirés une fois chacun à 18:48:55Z, `ROUTINE_RUN_STATUS_SUCCEEDED` pour les deux, puis supprimés. Aucune livraison à G, M, L, S, K, O, P, Q, R (rien à faire).
- Demandes portées : N (MC76-UB-2 : « bibliothèque générique » ou « bibliothèque des packs » dans `ExtensionsPage.tsx`, `plan.ts` ; pas d'accusé séparé) ; U (MC76-UB-1, UB-3, à reprendre dans son prochain lot, sans accusé séparé).

### LIV-20261005-1810-U, -L, -N, -M, -G, -S — Moment C MC75 (journal réduit, R-42)
- Revue : `revues/2026-10-05-moment-C-MC75.md` (deux relecteurs indépendants) : U `c09d144` (arrivée sur « Mon travail ») **levé sous réserves** (MC75-UA-1) ; M `62e5387`, G `b42ae0e` **levés** ; L `90bfff8` **levé sous réserves** (MC75-L-1) ; N `be69b50` **levé sous réserves** (MC75-N-1) ; accusés K `3719b91`, O `f781054`, P `ba743c1`, R `657f6b1`, S `43558e3` conformes ; accusé Q `65dff12` (fiche seule) contrôlé par la coordination. Aucun bloquant. Textes : `scratchpad/gen/mc75/liv/*.txt` de la session de coordination.
- Intégration poussée : fusions jusqu'à `b1d494e`, revue `aa52a57` (`npm run verify` de 17:56Z à 18:09Z sur `b1d494e` : 2844 tests réussis, 36 ignorés ; 102 e2e réussis, 1 ignoré ; sortie 0). Aucune migration nouvelle.
- Livraisons : six déclencheurs créés de 18:09:49Z à 18:10:02Z, tirés une fois chacun de 18:10:02Z à 18:10:08Z, `ROUTINE_RUN_STATUS_SUCCEEDED` pour les six, puis supprimés. **Aucune livraison à K, O, P, R, Q** (rien à faire ; choix réversible R-42 pour ne pas relancer un cycle d'accusés).
- Demandes portées : U (MC75-UA-1 essai de l'arrivée personnelle, UA-2 fiche, UA-4 « Bibliothèque générique » au glossaire) ; L (MC75-L-1 contrôle après poussée consigné) ; N (MC75-N-1 commande du passage avec coffre, K-1) ; M (MC75-M-1 ordre des références, M-2) ; G (MC75-UA-4 « rubrique » dans `StudioInsert.tsx`) ; S (arrivée sur « Mon travail » pour le prochain lot du guide). À tous : `check-overlaps` après la poussée.

### LIV-20261005-1740-U, -N, -L, -M, -G, -P, -R, -O, -K, -S, -Q — Moment C MC74 (journal réduit, R-42)
- Revue : `revues/2026-10-05-moment-C-MC74.md` (trois relecteurs indépendants) : L `f90b20e`, M `c8b5379`, R `c28ea46`, O `ca15101`, G `ffe389a` (partie A), N `10dd4d6`, P `6058026` (partie B), U `7c1a9ed` (relance MC73, partie C) **levés** ; accusés K `f7da7bc` et S `314a183` conformes. Aucun bloquant, aucune réserve. Textes : `scratchpad/gen/mc74/liv/*.txt` de la session de coordination.
- Intégration poussée : fusions `0dbea95` à `0ce0529` (code identique aux arbres relus `74e8950` et `bd9363c`), documents et revue `f82e8ab` (`npm run verify` de 17:11Z à 17:23Z sur `0ce0529` : 2844 tests réussis, 36 ignorés ; 102 e2e réussis, 1 ignoré ; sortie 0). Aucune migration nouvelle.
- Livraisons : onze déclencheurs créés de 17:24:44Z à 17:25:54Z (une création refusée une fois par la limite de débit de la plateforme, refaite à 17:25:54Z), tirés une fois chacun de 17:24:51Z à 17:25:56Z, `ROUTINE_RUN_STATUS_SUCCEEDED` pour les onze, puis supprimés.
- Demandes portées : U (bascule de l'arrivée sur « Mon travail » avec ses deux essais, MC74-UC-2 commentaire de `setLeaveGuard`, UC-3 plus tard, G-1 glossaire, datation des entrées) ; N (MC74-N-1 « hors de `npm run verify` », N-2 commande exacte du passage avec coffre) ; L (MC74-L-1, L-2, informations) ; M (MC74-M-2, information) ; G (MC74-G-1, information) ; P, R, O (intégration constatée) ; K (déclaration limitée de `ui` intégrée, aucun lot avant le moment A de R-48) ; S (Aide › État de vérification lit `etats.md` tel quel) ; Q (information MC74-N-2). À tous : règles 14 et 15 (décision R-52), Q-23 en attente.

### LIV-20261005-1630-U, -N, -L, -M, -O, -P, -R, -S, -K, -G — Moment C MC73 (journal réduit, R-42)
- Revue : `revues/2026-10-05-moment-C-MC73.md` (quatre relecteurs indépendants) : U `176fcfc` (lot U3, personnalisation) et `fa2c769` (relance MC72) **levés sous réserves** (parties A et B) ; O `a928560`, M `755f030` (textes U-4) **levés** ; L `503e7d3` **levé sous réserves** (MC73-L-1) ; P `b8c7f34`, R `4829dee`, S `806b188` **levés** ; N `8344729` **levé sous réserves** (MC73-N-1) ; accusés K `fb61cbb` et G `1af7ca4` conformes. Aucun bloquant. Réponse U-14 et U-15 : `reponses/REP-20261005-1630-U.md`. Textes : `scratchpad/gen/mc73/liv/*.txt` de la session de coordination.
- Intégration poussée : fusions jusqu'à `7f40755`, branche de la coordination `979e760` (U-14, exception des frontières), commit de la coordination `496bd80` (migration `ui.0001_preferences` figée ; libellés `ui.template.*`), documents `756031b` et revue `0ab185e` (`npm run verify` de 16:13Z à 16:24Z sur `496bd80` : 2827 tests réussis, 36 ignorés ; 102 e2e réussis, 1 ignoré ; sortie 0).
- Livraisons : dix déclencheurs créés de 16:25:42Z à 16:26:13Z, tirés une fois chacun de 16:26:21Z à 16:26:29Z, `ROUTINE_RUN_STATUS_SUCCEEDED` pour les dix, puis supprimés. Aucun incident.
- Demandes portées : U (MC73-UA-1 déclaration limitée des tables propres au poste, UA-2 essais des garde-fous, UB-1 garde de sortie avant le Studio, UB-2 essais en équipe, mineurs ; U-14 faite ; U-15 après N) ; N (MC73-N-1, U-15 (a) : essai indépendant de l'écran d'arrivée) ; L (MC73-L-1 nombre de formats, L-2, L-3) ; M (MC73-M-1 « R-21 » à l'écran, M-2) ; O (MC73-O-1 fiche, O-2, O-3) ; P (MC73-P-1) ; R (MC73-R-1 accord) ; S (MC73-S-1, S-2, lot U3 pour le guide) ; K (information : déclaration limitée de `ui`, précisions d'accès `ui.*` avant la réplication, aucun lot avant le moment A de R-48) ; G (MC73-G-1 : « Studio » dans `LibraryPage.tsx`, son fichier).

### LIV-20261005-1530-U, -P, -N, -R, -S, -L, -M, -O, -G, -K — Moment C MC72 (journal réduit, R-42)
- Revue : `revues/2026-10-05-moment-C-MC72.md` (quatre relecteurs indépendants) : P `31c5d26` (U-5), N `aabb39b` (U-12), R `6c6f124` et `e7212e0` (U-6, U-8), S `dc60eec` (lot U1 dans le guide), U `aca002c` (relance MC71) **levés sous réserves** ; accusé K `d5b26a8` conforme. Aucun bloquant. Réponse R-12 : `reponses/REP-20261005-1500-R.md` (contrat du portefeuille ratifié, autorisation bornée). Recette Windows alignée (MC72-P-2). Question Q-22 (charte) posée au propriétaire, page « Charte Project OS ». Textes : `scratchpad/gen/mc72/liv/*.txt` de la session de coordination.
- Intégration poussée : fusions jusqu'à `b712a4e` et documents jusqu'à `0a52027` (`npm run verify` de 15:01Z à 15:13Z sur `b712a4e` : 2781 tests réussis, 36 ignorés ; 101 e2e réussis, 1 ignoré ; sortie 0).
- Livraisons : dix déclencheurs créés de 15:14:47Z à 15:14:52Z, tirés une fois chacun de 15:15:02Z à 15:15:09Z, `ROUTINE_RUN_STATUS_SUCCEEDED` pour les dix, puis supprimés. Aucun incident.
- Demandes portées : U (MC72-U-1, U-2 avant `ui.0001`, mineurs ; MC72-R-5, R-6 ; lecture de `exclusion` après R) ; P (MC72-P-1, focus) ; N (MC72-N-1, essai en équipe) ; R (REP-20261005-1500-R, mineurs) ; S (MC72-S-1 notifications, mineurs, S-7) ; L, M, O (textes d'écran de U-4, premier temps, et guide du ton) ; G (guide du ton et glossaire, information) ; K (guide du ton, texte de la synchronisation au moment A de R-48).

### LIV-20261005-1430-U, -K, -N, -P, -R, -S — Moment C MC71 (journal réduit, R-42)
- Revue : `revues/2026-10-05-moment-C-MC71-U.md` (trois relecteurs indépendants) : U `b8bbc9e` (relance de LIV-20261005-1230-U, avec U0 `abcb05f` et U1 `3019e60`) ; partie A (R12, navigation, marques de retard) **levée sous réserves** (MC69-U-1 levé) ; partie B (droits sans trace, fiche, notifications, pluriels) **levée sous réserves** (MC69-U-2 levé pour `portfolio.overview`) ; partie C : ADR-U1 v2 **recevable sous réserves**, TON, GLOSSAIRE, CHARTE **levée sous réserves**. Aucun bloquant. Réponses aux demandes U-11 à U-13 : `reponses/REP-20261005-1415-U.md`. Écart EC-61 ouvert. Textes : `scratchpad/gen/mc71/liv/*.txt` de la session de coordination.
- Intégration poussée : fusion `e108028` et documents `d29d65f` (`npm run verify` de 14:05Z à 14:17Z sur `e108028` : 2773 tests réussis, 36 ignorés ; 99 e2e réussis, 1 ignoré ; sortie 0). `check-overlaps` sur l'assemblage complet : 0 bloquant.
- Livraisons : six déclencheurs créés de 14:18:09Z à 14:18:13Z, tirés une fois chacun de 14:18:18Z à 14:18:24Z, `ROUTINE_RUN_STATUS_SUCCEEDED` pour les six, puis supprimés. Aucun incident.
- Demandes portées :
  - U : réserves MC71-UA-1 (planning) et MC71-UB-1 (essai `meetings.get`), mineurs ; réponses U-11 à U-13 ; garde de sortie dans `NavigationApi` demandée ; construction de U3 autorisée aux conditions de REP-20261005-1415-U ; captures de l'option B de la charte pour la présenter au propriétaire ;
  - K : liste fermée de questions de l'ADR-U1 v2 (MC71-UC-2, UC-4, UC-6, UC-7, UC-9, UC-11, UC-15, UC-16), notification sans événement option A ;
  - N : refus `extensions.panels` inscrit au Journal (U-12, MC71-UB-7), lecture du droit sans trace avant l'appel ;
  - P : mode compact de « Rejoindre une équipe » à l'accueil (U-5) ;
  - R : règles du portefeuille sans identifiant technique et champ des projets exclus (U-6), pluriel du noyau (U-8) ;
  - S : écrans et textes changés par U1 (MC69-S-2) et points facultatifs MC70-S-1 à S-3.
  U-4 (textes d'écran chez K, L, M, N, O) retenu jusqu'à la correction de MC71-UC-14.

### Moment C MC70 — S et accusé de K intégrés, aucune livraison (journal réduit, R-42)
- Revue : `revues/2026-10-05-moment-C-MC70-S-K.md`, S `b7c09af` (MC69-S-1 : seconde recette Windows par un agent citée dans le guide, référence `a5b43a0`) **levé** et accusé K `cfa8a62` **levé**, aucun bloquant ni réserve. `check-overlaps --chantier S` et `--chantier K` : 0 bloquant.
- Intégration poussée : fusions `5a95690` (K) et `78365dc` (S) (`npm run verify` de 12:54Z à 13:05Z sur `78365dc` : 2762 tests réussis, 36 ignorés ; 97 e2e réussis, 1 ignoré ; sortie 0).
- Aucune livraison : K n'a rien à faire ; les trois points d'information MC70-S-1 à S-3 (facultatifs) partent avec la prochaine livraison à S (liste des écrans changés par le lot U1, MC69-S-2), choix réversible noté dans la revue. U (`3019e60`) inchangé, relance LIV-20261005-1230-U en cours.

### LIV-20261005-1230-U, -K, -S — Moment C MC69 (journal réduit, R-42)
- Revues : `revues/2026-10-05-moment-C-MC69-K-S-accuses.md` (K `11e790a` **levé sous réserves**, ADR-K11 v5 ; S `f7ffa9f` **levé** ; accusés de LIV-20261005-1015 de O, P, M, R, L, Q, N, G **levés**) et `revues/2026-10-05-moment-C-MC69-U.md` (U : documents U0 `abcb05f` levés sous réserves, ADR-U1 **recevable sous réserves**, version 2 avant U3 ; code U1 `3019e60` **à corriger avant intégration**, bloquants MC69-U-1 et MC69-U-2). Réponses aux demandes U-1 à U-10 : `reponses/REP-20261005-1230-U.md` (choix réversibles R-42). Textes : `scratchpad/gen/mc69/liv/*.txt` de la session de coordination.
- Intégration poussée : `a5b43a0` (fusions jusqu'à `b82ed1d` ; U exclu ; `npm run verify` de 12:14Z à 12:25Z sur `b82ed1d` : 2762 tests réussis, 36 ignorés ; 97 e2e réussis, 1 ignoré ; sortie 0).
- Livraisons : trois déclencheurs créés de 12:26:01Z à 12:26:03Z, tirés une fois chacun de 12:27:38Z à 12:27:40Z, `ROUTINE_RUN_STATUS_SUCCEEDED` pour les trois, puis supprimés. Aucun incident. Pas de livraison aux accusés levés (rien à faire).
- Demandes portées :
  - U : corriger MC69-U-1 (R12 ne doit plus recharger la rubrique ouverte ni perdre une saisie non enregistrée) et MC69-U-2 (n'appeler `portfolio.overview` et `meetings.get` que si la permission est acquise, aucun refus inscrit au Journal), mineurs MC69-U-3 à U-9 ; ADR-U1 version 2 sur MC69-UA-1 à UA-20 avant toute construction de U3 ; fusionner l'assemblage `a5b43a0` avant de pousser ;
  - K : MC69-K-2 à K-5 et K-7 dans la prochaine version de l'étude ou au moment A de la construction de R-48 ; points MC69-UA-1, UA-2, UA-3, UA-5, UA-8 au lot L0 ; aucun lot de construction avant le moment A ;
  - S : MC69-S-1 (seconde recette Windows par un agent dans le guide) ; MC69-S-2 en attente de l'intégration de U1.
- Question au propriétaire : Q-21 (coût de (a) corrigé à 2 à 3 cycles, limite MC69-K-3) et confirmation sur le brouillon partagé, toujours ouvertes. Limite MC69-K-6 à lui dire : sur un poste partagé, la disposition d'un compte qui ne synchronise pas ne le suit pas.

### LIV-20261005-LANCE-U et LIV-20261005-1015-K, -P, -L, -M, -N, -O, -R, -S, -G, -Q — Moment A du chantier U (ergonomie) et moment C MC68 (journal réduit, R-42)
- Moment A du chantier U : revue `revues/2026-10-05-moment-A-U.md` (chevauchement à résoudre, UA-1 à UA-12, corrigés ; vérification de levée : levée sous réserves, UB-1 à UB-11 corrigés) ; transfert CH-48 ; pré-câblage P-U1 (module `ui` vide). Moment C MC68 : revue `revues/2026-10-05-moment-C-MC68-K.md`, K `2530af9` **levé sous réserves** (code levé ; étude ADR-K11 v4, MC68-K-1 à K-7). Intégration poussée : `4b34514` (fusion de K `24a0f6c` ; `npm run verify` de 10:28Z à 10:39Z : 2762 tests réussis, 36 ignorés ; 97 e2e réussis, 1 ignoré ; sortie 0). Textes : `scratchpad/gen/mc68/liv/*.txt` et `scratchpad/gen/momentA-ux/launch-U.txt` de la session de coordination.
- Livraisons : dix déclencheurs créés de 10:40:45Z à 10:41:45Z, tirés une fois chacun de 10:40:50Z à 10:41:56Z, `ROUTINE_RUN_STATUS_SUCCEEDED` pour les dix, puis supprimés. Aucun incident.
- Lancement : `create_session` du chantier U à 10:42:47Z (`session_01WbM7LBBHw2vnKr7Ap5gqPh`, branche `claude/chantier-u-ergonomie` depuis `claude/cool-curie-c6snmd` à `4b34514`), après les livraisons (condition de la vérification de levée).
- Demandes portées :
  - K : version 5 de l'étude (MC68-K-1 à K-7 ; Q-21 dans la formulation corrigée ; portée « par compte » des préférences de U en L0) ; frontière avec U (K n'attend pas U pour L0 à L6 ; U seul responsable des changements d'écran du §G ; essai partagé `portfolio-extremite-masquee` ; `KIND_LABELS` par la coordination) ; C-1, C-2, C-4 à C-7 au moment A de la construction de R-48 ; aucun lot de construction avant ;
  - P : `Welcome.tsx`, `welcome-actions.tsx` et leur essai passés à U ; R7 (mode compact de `JoinWizard`) en demande plus tard ;
  - L, M, N, O, R, S, G, Q : transfert CH-48 et règle des composants partagés (ajouts seulement, changement cassant par moment B) ; points propres (L : cahier d'écran Documents ; M : panneaux de réunion par `meetingPanels` ; N : panneaux d'extension jamais masqués, essais gardés verts, `ui.*` distinct de `ui.render` ; O, G : textes courts en demande ; R : R6, `plural()` du noyau, fichiers CH-40 exclus ; S : liste des écrans changés, Aide › État de vérification ; Q : lot T par autorisation bornée).
- Question au propriétaire : Q-21 (et confirmation sur le brouillon partagé), `REGISTRE_DECISIONS.md` § R-48.

### LIV-20261005-0915-K — Moment C MC67 et choix du propriétaire sur R-48 (journal réduit, R-42)
- Revue : `revues/2026-10-05-moment-C-MC67-K-Q.md`, K (`b1ffdae`) et Q (`b791469`) **levés**, aucun bloquant ni réserve ; MC66-K-1 levée. Intégration poussée : `841b386` (`npm run verify` de 09:01Z à 09:11Z sur `00bb010` : 2762 tests réussis, 36 ignorés ; 97 e2e réussis, 1 ignoré ; sortie 0).
- Déclencheur créé à 09:12:20Z (texte stocké sans perte), tiré une fois à 09:12:23Z, `ROUTINE_RUN_STATUS_SUCCEEDED`, puis supprimé. Aucun incident. Pas de livraison à Q (levé, rien à faire).
- Demandes portées à K :
  - mineurs MC67-K-1 (découpe selon le système) et K-2 (message épinglé) ;
  - R-48 (`reponses/REP-20261005-0900-R-48-choix.md`) : version 4 de l'étude ADR-K11, limitée aux réponses retenues, avec les réserves MC65-K-1 à K-4 et le chiffrage de Q-3, Q-7 et Q-11 ;
  - trois points de cohérence (Q-3 et Q-14, Q-3 et Q-13, Q-7) ;
  - plan de lots pour le moment A, avec une frontière nette avec le lot d'ergonomie (fichiers d'écran signalés).
  Documentation seule, aucune construction avant le moment A.

### LIV-20261005-0830-K, -Q — Moment C MC66 (journal réduit, R-42)
- Revues : `revues/2026-10-05-moment-C-MC66-{K,K-windows,Q,COORD}.md`, aucun bloquant :
  - K (`9e9fa8d`) : levée sous réserves (MC66-K-1, borne des composants selon le système, avant le premier consommateur de `ctx.files`), et levée sous réserve de la recette Windows pour les branches win32 ;
  - Q (`73095d4`, QA-04 close) : levée ;
  - branche de la coordination `coord-ec59` (EC-59, EC-60) : levée sous réserves, MC66-CO-1 corrigée par `296e627` avant l'intégration.
- Intégration poussée : `6730ecd` (`npm run verify` de 08:10Z à 08:20Z sur `6dc8f4a`, sans relecteur en parallèle : 2760 tests réussis, 36 ignorés ; 97 e2e réussis, 1 ignoré ; sortie 0 ; `6730ecd` n'ajoute que la documentation).
- Déclencheurs créés à 08:22:26Z (K) et 08:22:27Z (Q), textes stockés sans perte, tirés une fois à 08:22:30Z et 08:22:31Z, tous deux `ROUTINE_RUN_STATUS_SUCCEEDED`, puis supprimés. Aucun incident.
- Demandes portées :
  - K : MC66-K-1 (borne en unités UTF-16 sous win32, octets UTF-8 ailleurs, essai qui l'épingle) ; fiche (K-2 à K-4) ; `bigint: true` (KW-2) ; commentaire du point final (KW-1) ; diagnostic de `trySwap` (KW-6, K-7).
  - Q : aucune relance, MC66-Q-1 facultatif.

### LIV-20261005-0700-K, -Q — Recette Windows du propriétaire du 2026-10-05 (journal réduit, R-42)
- Origine : rapport de l'agent de recette sur le poste du propriétaire (Windows 10 Famille, `755e5bf3`, 0.8.0), publié sur `claude/recette-windows` (`733be7a`, `0fc58b7`) et remis aussi en archive (contenu identique). Tri : `docs/qualite/recette-windows-2026-10-05-suites.md` (`913cf9b`, `af2f968`). Rien n'a été rejoué sous Windows par la coordination.
- Assemblage poussé : `af2f968` (`npm run verify` de 06:43Z à 06:53Z sur `913cf9b` : 2750 tests réussis, 36 ignorés ; 97 e2e réussis, 1 ignoré ; sortie 0 ; `af2f968` n'ajoute que la documentation). Scripts de nuit corrigés par la coordination (masquage du rapport publié, identité neutre).
- Demandes portées : K (RW2-K-1 casse NTFS dans `sync-historique-poste`, RW2-K-2 modes POSIX, RW2-K-3 `EPERM` au renommage d'un dossier ouvert, RW2-K-4 composant de 300 caractères sans `PosError` dans `sync-magasin-espace`) ; Q (QA-04 : faire choisir la réunion source par l'essai, produit déjà corrigé par M `cae13ed`, mettre à jour `ANOMALIES.md`). Pas de livraison à R (limite du portefeuille déjà consignée par R, lot R4) ni à N (L2 : produit conforme, scénario corrigé).
- Déclencheurs créés à 06:55:17Z (K) et 06:55:18Z (Q), textes stockés sans perte, tirés une fois à 06:55:21Z et 06:55:22Z, tous deux `ROUTINE_RUN_STATUS_SUCCEEDED`, puis supprimés. Aucun incident.

### LIV-20261005-0310-K — Moment C MC65, étude R-48 version 3 présentée au propriétaire (journal réduit, R-42)
- Revue : `revues/2026-10-05-moment-C-MC65-K-etude-R48-v3.md`, **recevable sous réserves** (MC65-K-1 réserve, K-2 à K-6 mineurs). Étude ADR-K11 version 3 consolidée (`522259a`) intégrée comme proposition et présentée au propriétaire.
- Intégration poussée : `902f5ef` (`npm run verify` de 03:00Z à 03:10Z sur `eeafce1` : 2750 tests réussis, 36 ignorés ; 97 e2e réussis, 1 ignoré ; sortie 0 ; documentation seule).
- Déclencheur créé à 03:10:27Z (texte stocké sans perte), tiré une fois à 03:10:30Z, `ROUTINE_RUN_STATUS_SUCCEEDED`, puis supprimé. Aucun incident.
- Demande portée : aucune relance ; MC65-K-1 à K-6 à reprendre en tête des lots après les réponses du propriétaire ; C-3 accepté, autres points C au moment A de la construction.

### LIV-20261005-0215-K — Moment C MC64, étude R-48 version 2 (journal réduit, R-42)
- Revue : `revues/2026-10-05-moment-C-MC64-K-etude-R48-v2.md`, **recevable sous réserves** : bloquants MC63-K-1 et K-4 levés sur le fond ; réserves MC64-K-1 à K-5 et K-7, mineurs K-6, K-8, K-9. Étude ADR-K11 version 2 (`3d7d026`) intégrée comme proposition.
- Intégration poussée : `7bd9b46` (`npm run verify` de 02:02Z à 02:12Z sur `918bbed` : 2750 tests réussis, 36 ignorés ; 97 e2e réussis, 1 ignoré ; sortie 0 ; documentation seule).
- Déclencheur créé à 02:12:53Z (texte stocké sans perte), tiré une fois à 02:12:55Z, `ROUTINE_RUN_STATUS_SUCCEEDED`, puis supprimé. Aucun incident.
- Demande portée : corriger MC64-K-2, K-3, K-4, K-5, K-7 avant présentation au propriétaire ; écrire MC64-K-1, K-6, K-8, K-9 ; relecture des lignes corrigées ensuite.

### LIV-20261005-0120-K — Moment C MC63, étude R-48 à reprendre (journal réduit, R-42)
- Revue : `revues/2026-10-05-moment-C-MC63-K-etude-R48.md`, **non recevable** : bloquants MC63-K-1 (rejeu sur un poste partiel) et MC63-K-4 (« réunion seule » pour l'invité), réserves K-2 à K-10, mineurs K-11 à K-14. Étude ADR-K11 (`f2b515e`) non intégrée, non présentée au propriétaire. Revue poussée : `d62bc16`.
- Déclencheur créé à 01:01:43Z (texte stocké sans perte), tiré une fois à 01:01:46Z, `ROUTINE_RUN_STATUS_SUCCEEDED`, puis supprimé. Aucun incident.
- Demande portée : reprendre l'étude (documentation seule), garder ce que la revue juge solide, ajouter les questions métier manquantes, refaire le chiffrage ; vérification ciblée indépendante avant présentation.

### LIV-20261004-2355-K — Étude de conception R-48 (journal réduit, R-42)
- Origine : décision du propriétaire R-48 du 2026-10-04 (`reponses/REP-20261004-2330-R-48.md`) : réunions vues par les lecteurs du projet et les invités ; copie de tout le contenu sur chaque poste refusée (option b, réplication partielle par projet).
- Demande portée : étude « ADR-K9 » dans la fiche de K (modèle de réplication partielle, réunions synchronisées vers lecteurs et invités, participant relié à un compte, effets sur l'existant, lots, chiffrage, questions au propriétaire, reprise du module des réunions du chantier C clos). Documentation seule : aucun code ni migration avant l'accord du propriétaire sur l'étude, après relecture indépendante.
- Déclencheur créé à 23:51:26Z (texte stocké sans perte), tiré une fois à 23:51:28Z, `ROUTINE_RUN_STATUS_SUCCEEDED`, puis supprimé. Aucun incident.

### LIV-20261004-2105-R — Moment C MC62 (journal réduit, R-42)
- Revue : `revues/2026-10-04-moment-C-MC62-R.md`, **levée**, aucun bloquant ni réserve : R (fiche `c3c8e1d`, avec `71f4bf0`), MC61-R-1 fait, documentation seule. Aucun autre chantier n'a poussé depuis MC61.
- Intégration poussée : `4080bc8` (`npm run verify` de 20:53Z à 21:03Z sur `a7ed3fc` : 2750 tests réussis, 36 ignorés ; 97 e2e réussis, 1 ignoré ; sortie 0 ; `4080bc8` n'ajoute que la documentation).
- Déclencheur créé à 21:04:14Z (texte stocké sans perte), tiré une fois à 21:04:17Z, `ROUTINE_RUN_STATUS_SUCCEEDED`, puis supprimé. Aucun incident.
- Demande portée : aucune relance ; informations facultatives MC62-R-1 et R-2, que le chantier peut laisser en l'état (choix R-42) ; la coordination ne demande plus de retouche de forme du point 6.

### LIV-20261004-2005-R — Moment C MC61 (journal réduit, R-42)
- Revue : `revues/2026-10-04-moment-C-MC61-R.md`, **levée**, aucun bloquant ni réserve : R (fiche `1017339`, avec `3d0c985`), MC60-R-1 et R-2 faits, documentation seule. K (`b371240`), Q (`efa16b6`) et N (`66f8a99`) : accusés seulement, non revus, non livrés.
- Intégration poussée : `587bf80` (`npm run verify` de 19:52Z à 20:03Z sur `cc27fd1` : 2750 tests réussis, 36 ignorés ; 97 e2e réussis, 1 ignoré ; sortie 0 ; `587bf80` n'ajoute que la documentation).
- Déclencheur créé à 20:04:35Z (texte stocké sans perte), tiré une fois à 20:04:43Z, `ROUTINE_RUN_STATUS_SUCCEEDED`, puis supprimé. Aucun incident.
- Demande portée : aucune relance ; information facultative MC61-R-1, que le chantier peut laisser en l'état (choix R-42).

### LIV-20261004-1910-K, -R, -Q, -N — Moment C MC60 (journal réduit, R-42)
- Revues : `revues/2026-10-04-moment-C-MC60-{K,R,Q,N}.md`, toutes **levées**, aucun bloquant ni réserve : K (`1c6d0fe`, compte rendu `389d981`), R (`0827e7d`, fiche `5ff4651`), Q (passage 34, `380b6f5`), N (`274638b`) ; intégrés ensemble.
- Intégration poussée : `f8bdd1e` (`npm run verify` de 18:59Z à 19:10Z sur `4f544fd` : 2750 tests réussis, 36 ignorés ; 97 e2e réussis, 1 ignoré ; sortie 0 ; `f8bdd1e` n'ajoute que la documentation).
- Déclencheurs créés de 19:10:49Z à 19:10:50Z (textes stockés sans perte), tirés une fois de 19:10:55Z à 19:10:57Z, tous `ROUTINE_RUN_STATUS_SUCCEEDED`, puis supprimés. Aucun incident.
- Demandes portées : aucune relance ; informations facultatives MC60-K-1, K-2, R-1, R-2, Q-1, que le chantier peut laisser en l'état (choix R-42) ; N : intégration seulement.

### LIV-20261004-1815-Q — Moment C MC59 (journal réduit, R-42)
- Revue : `revues/2026-10-04-moment-C-MC59-Q.md`, **levée**, aucun bloquant ni réserve : Q (passage 33, `13263d1`, tête `28b4d9b`), gardes MC57-Q-1 à Q-3, 7 mutations sur 7 détectées.
- Intégration poussée : `ab7ab2b` (`npm run verify` de 18:04Z à 18:15Z sur `ce581e3` : 2744 tests réussis, 36 ignorés ; 97 e2e réussis, 1 ignoré ; sortie 0 ; `ab7ab2b` n'ajoute que la documentation).
- Déclencheur créé à 18:16:01Z (texte stocké sans perte), tiré une fois à 18:16:04Z, `ROUTINE_RUN_STATUS_SUCCEEDED`, puis supprimé. Aucun incident.
- Demande portée : aucune relance obligatoire ; information facultative MC59-Q-1.

### LIV-20261004-1745-K, -R, -N — Moment C MC58 (journal réduit, R-42)
- Revues : `revues/2026-10-04-moment-C-MC58-{K,R,N}.md`, toutes **levées**, aucun bloquant ni réserve : K (`e5b0688`, compte rendu `96c7205`), R (`0d3d01e`, fiche `4919a11`), N (`8eec9ec`) ; intégrés ensemble. O (`57eaea8`) : accusé seulement, non revu, non livré. Correctif de la coordination EC-58 (`32eaa72`, `1a7edfe`), revue `…-MC58-COORD.md` levée : le premier `npm run verify` (17:01Z à 17:05Z sur `b23fb7e`) avait échoué sur une seule assertion de durée (1569,7 ms pour 1500 ms).
- Intégration poussée : `1dead8e` (`npm run verify` de 17:26Z à 17:37Z sur `1a7edfe` : 2744 tests réussis, 36 ignorés ; 97 e2e réussis, 1 ignoré ; sortie 0 ; `1dead8e` n'ajoute que la documentation).
- Déclencheurs créés de 17:38:27Z à 17:38:28Z (textes stockés sans perte), tirés une fois de 17:38:32Z à 17:38:34Z, tous `ROUTINE_RUN_STATUS_SUCCEEDED`, puis supprimés. Aucun incident.
- Demandes portées : aucune relance obligatoire ; informations facultatives MC58-K-1, K-2, MC58-R-1 à R-4, MC58-N-1.

### LIV-20261004-1615-K, -O, -R, -Q, -N — Moment C MC57 (journal réduit, R-42)
- Revues : `revues/2026-10-04-moment-C-MC57-{K,O,R,Q,N}.md`, toutes **levées**, aucun bloquant ni réserve : K (`9143d02`, `f403a42`, compte rendu `096503c`), O (`1f46436`, fiche `91b3193`), R (`0b502be`, fiche `f3bd46f`), Q (`5b61150`), N (`3c1d61d`) ; intégrés ensemble. Coordination : `28e0288` (`docs/RECETTE_WINDOWS_AGENT.md` : phase 2, point 5, durée des essais de charge de N, MC57-N-1 ; un tableau par taille au point 2, MC57-R-4).
- Intégration poussée : `a020ce1` (`npm run verify` de 16:03Z à 16:13Z sur `28e0288` : 2743 tests réussis, 36 ignorés ; 97 e2e réussis, 1 ignoré ; sortie 0 ; `a020ce1` n'ajoute que la documentation).
- Déclencheurs créés de 16:14:28Z à 16:14:30Z (textes stockés sans perte), tirés une fois de 16:14:36Z à 16:14:39Z, tous `ROUTINE_RUN_STATUS_SUCCEEDED`, puis supprimés. Aucun incident.
- Demandes portées : N (MC57-N-1 côté fiche : nombre de processus, commande de la suite complète verbeuse) ; K, R, Q : informations facultatives (MC57-K-1 à K-3, MC57-R-1 à R-3, MC57-Q-1 à Q-3) ; O : aucune relance.

### LIV-20261004-1530-K, -O, -R, -Q, -N — Moment C MC56 (journal réduit, R-42)
- Revues : `revues/2026-10-04-moment-C-MC56-{K,O,R,Q,N}.md`, toutes **levées**, aucun bloquant ni réserve : K (`811f775`, `4db80da`, comptes rendus `c4ce86b`, `1ee5691`), O (`41005a4`, fiches `0587ac1`, `578161e`), R (`9054d63`, fiche `bb0a8db`), Q (`30cc6d7`, `a8145db`), N (`e4459e9`) ; intégrés ensemble. Tous les écarts de la recette Windows du 2026-10-04 sont corrigés sous Linux (RW-K-1 était un défaut réel du produit) et restent à revérifier sous Windows. MC56-R-3 traité par la coordination (`284eca8`, `docs/RECETTE_WINDOWS_AGENT.md`, phase 2, point 2).
- Intégration poussée : `c1390ca` (`npm run verify` de 15:15Z à 15:25Z sur `284eca8` : 2742 tests réussis, 36 ignorés ; 97 e2e réussis, 1 ignoré ; sortie 0 ; `c1390ca` n'ajoute que la documentation).
- Déclencheurs créés de 15:28:54Z à 15:28:56Z (textes stockés sans perte), tirés une fois de 15:29:01Z à 15:29:04Z, tous `ROUTINE_RUN_STATUS_SUCCEEDED`, puis supprimés. Aucun incident.
- Demandes portées : K (MC56-K-1 message après changement d'adresse du point), Q (MC56-Q-1 arrêt du point non démarré, MC56-Q-4 critère observable sous Windows), N (MC56-N-1 `--reporter=verbose`) ; O et R : informations seulement (MC56-O-1, O-2 ; MC56-R-1, R-2, R-4).

### LIV-20261004-1425-K, -O, -R, -Q — Moment C MC55 (journal réduit, R-42)
- Revues : `revues/2026-10-04-moment-C-MC55-{K,O,R,Q}.md`, aucun bloquant : K (`f2b94f2`) et O (`87cacae`) **levés** ; R (`9b95d8b`) et Q (`6cedd2d`) **levés sous réserves** ; intégrés ensemble. MC54-L-1 et L-2 levés : plus aucune réserve avant le premier consommateur de `ctx.files`. R-11 répondue (a).
- Intégration poussée : `8008ee9` (`npm run verify` de 14:12Z à 14:22Z sur `af0d077` : 2738 tests réussis, 36 ignorés ; 97 e2e réussis, 1 ignoré ; sortie 0 ; `8008ee9` n'ajoute que la documentation).
- Déclencheurs créés de 14:23:26Z à 14:23:28Z (textes stockés sans perte), tirés une fois de 14:23:32Z à 14:23:34Z, tous `ROUTINE_RUN_STATUS_SUCCEEDED`, puis supprimés. Aucun incident.
- Demandes portées : K (MC55-K-1, K-2 ; RW-K-1 et RW-K-2 toujours dus), O (MC55-O-1, O-3), R (MC55-R-1, R-3 ; réponse R-11), Q (MC55-Q-1 réserve, Q-2, Q-5). N : RW-N-1 toujours attendu.

### LIV-20261004-1335-K, -O, -Q, -N, -R — Recette Windows du propriétaire du 2026-10-04 (journal réduit, R-42)
- Origine : rapport de recette transmis par le propriétaire (agent sur son PC, Windows 10 Famille, `54f961c`, 0.8.0), consigné dans `docs/qualite/recette-windows-2026-10-04-54f961c.md` (nom du compte masqué) et trié dans `docs/qualite/recette-windows-2026-10-04-suites.md` (`83e6c36`). Rien n'a été rejoué sous Windows par la coordination.
- Demandes portées : K (RW-K-1 attente du coffre dans `sync-move-leave` et vérification du résultat « aucun nœud à détacher », RW-K-2 ressource non fermée dans `sync-relance-lk3`) ; O (RW-O-1 arrêt du point sans signal POSIX, RW-O-2 essai dépendant, RW-O-3 `..` après un lien refusé partout) ; Q (RW-Q-1 `basename` dans `tests/qualite`, RW-Q-2 attente de la réouverture) ; N (RW-N-1 délais des essais de charge) ; R (RW-R-1 attribut lecture seule sous Windows, RW-R-2 mesure du portefeuille hors cache).
- Déclencheurs créés à 13:30:32Z (K, O) et 13:31:01Z (Q, N, R), textes stockés sans perte, tirés une fois de 13:31:07Z à 13:31:09Z, tous `ROUTINE_RUN_STATUS_SUCCEEDED`, puis supprimés. Aucun incident.

### LIV-20261004-1235-K — Moment C MC54 (journal réduit, R-42)
- Revues : `revues/2026-10-04-moment-C-MC54-{K,K-liens}.md`, toutes deux levées sous réserves, aucun bloquant : K (`0475864`, `264767b`, `3cb7bfe`) intégré, MC53-L-1 et L-2 levés sous Linux (courses rejouées avec deux vrais comptes : 0 admis). Après les revues : `3bf773b` (coordination, commentaires du contrat `FilesPort`).
- Intégration poussée : `b280110` (`npm run verify` de 12:24Z à 12:34Z sur `3bf773b` : 2733 tests réussis, 35 ignorés ; 97 e2e réussis, 1 ignoré ; sortie 0 ; `b280110` n'ajoute que la documentation).
- Déclencheur créé à 12:34:58Z (texte stocké sans perte), tiré une fois à 12:35:01Z, `ROUTINE_RUN_STATUS_SUCCEEDED`, puis supprimé. Aucun incident.
- Demandes portées : K (MC54-L-1 et L-2 réserves avant le premier consommateur de `ctx.files`, choix R-42 écrits : gardes par identité `dev`/`ino`, test de la garde « `files/` absent » ; mineurs L-3, L-4, L-5, L-8 ; facultatif K-2). Coordination : MC51-C-5 (point ouvert, à reprendre : le refus à la sauvegarde manuelle bloquerait toute sauvegarde de l'espace).

### LIV-20261004-1125-K — Moment C MC53 (journal réduit, R-42)
- Revues : `revues/2026-10-04-moment-C-MC53-{K,K-liens,COORD}.md`, aucun bloquant : K (`60ab30c`, `2c5e55e`, `1aac8c9`) **levé** (MC52-K-1 levé, vrai autre compte) et résolution des liens **levée sous réserves** (MC53-L-1, L-2 avant le premier consommateur de `ctx.files`), intégré ; branche de la coordination `coord-mc53` (`9ba6155` : `files/` restauré en 0o755 quel que soit l'ordre des entrées, MC52-CO-1) **levée**, intégrée.
- Intégration poussée : `ee81618` (`npm run verify` de 11:11Z à 11:21Z sur `1c4e5e8` : 2728 tests réussis, 34 ignorés ; 97 e2e réussis, 1 ignoré ; sortie 0 ; `ee81618` n'ajoute que la documentation).
- Déclencheur créé à 11:21:53Z (texte stocké sans perte), tiré une fois à 11:21:56Z, `ROUTINE_RUN_STATUS_SUCCEEDED`, puis supprimé. Aucun incident.
- Demandes portées : K (MC53-L-1 et L-2 réserves avant le premier consommateur de `ctx.files`, choix R-42 écrits ; MC53-K-1 à K-5, L-3, L-4, L-8 ; facultatifs K-6, L-7). Coordination : MC51-C-5 (point ouvert, refus limité à la sauvegarde manuelle).

### LIV-20261004-1020-K — Moment C MC52 (journal réduit, R-42)
- Revues : `revues/2026-10-04-moment-C-MC52-{K,K-noms,COORD}.md`, toutes levées sous réserves, aucun bloquant : K (`21e6f7a`, `f1d5e56`) intégré ; branche de la coordination `coord-mc52` intégrée (`a66ff11` : frontières du magasin sur toutes les couches, magasin restauré en 0o700/0o400 ; `2231516` : partie MC51-C-5 retirée avant l'intégration, revue MC52-CO-2).
- Intégration poussée : `3094d95` (`npm run verify` de 10:09Z à 10:19Z sur `5f38ec5` : 2717 tests réussis, 34 ignorés ; 97 e2e réussis, 1 ignoré ; sortie 0 ; `3094d95` n'ajoute que la documentation).
- Déclencheur créé à 10:19:42Z (texte stocké sans perte), tiré une fois à 10:19:46Z, `ROUTINE_RUN_STATUS_SUCCEEDED`, puis supprimé. Aucun incident.
- Demandes portées : K (MC52-K-1 réserve avant le premier consommateur de `ctx.files` ; K-2, K-3, K-4, K-5, C-1, C-3). Coordination : MC51-C-5 (point ouvert, refus limité à la sauvegarde manuelle), MC52-CO-1 (`files/` en 0o755 quel que soit l'ordre des entrées).

### LIV-20261004-0930-K — Moment C MC51 (journal réduit, R-42)
- Revues : `revues/2026-10-04-moment-C-MC51-{K,K-noms,COORD,COORD-K21}.md`, toutes levées sous réserves, aucun bloquant : K (`81b6e86`, `583321f`, `4446d78`) intégré ; branche de la coordination `coord-k21` (`bf4eba1` suites MC50-CO, `e291f0d` branchement K-21 rejoué, `3c7262b` suites MC50-BR) intégrée : **`ModuleContext.files` branché**, aucun module ne l'appelle encore. Après les revues : `633000b` (commentaires, contrat de `FilesPort`, deux assertions de test).
- Intégration poussée : `20eb940` (`npm run verify` de 09:15Z à 09:25Z sur `633000b` : 2709 tests réussis, 34 ignorés ; 97 e2e réussis, 1 ignoré ; sortie 0 ; `20eb940` n'ajoute que la documentation).
- Déclencheur créé à 09:26:05Z (texte stocké sans perte), tiré une fois à 09:26:09Z, `ROUTINE_RUN_STATUS_SUCCEEDED`, puis supprimé. Aucun incident.
- Demandes portées : K (MC51-K-1 réserve, condition du premier consommateur de `ctx.files` ; K-2, K-3, K-4, K-6, K-7, K-8, C-1). Coordination : MC51-BR-2 (frontières, toutes couches et test), MC51-K-10 (modes à la restauration), MC51-C-5 (`listManagedFiles`).

### LIV-20261004-0730-K — Moment C MC50 (journal réduit, R-42)
- Revues : `revues/2026-10-04-moment-C-MC50-{K,K-noms,COORD,COORD-K21}.md` : K (`475269f`, `502689f`) levé sous réserves par deux relecteurs (sécurité, noms) mais **non intégré** (MC50-C-1 : `station.ts` retire sans message des dossiers de l'utilisateur de l'état initial du point ; règle de MC46-M-1) ; lot de la coordination `fe7fb64` (suites MC49-C du contrat C5) levé sous réserves et intégré ; branchement K-21 de la coordination (`351bd48`, suites `60ca703`) revu, levé sous réserves, gardé sur une branche locale jusqu'à la levée des réserves de K. M (`d280864`), S (`b4ee601`), O (`b2e5248`) : accusés seulement, non revus, aucune livraison.
- Intégration poussée : `08e8783` (`npm run verify` de 07:15Z à 07:24Z sur `b86f371` : 2699 tests réussis, 34 ignorés ; 97 e2e réussis, 1 ignoré ; sortie 0 ; `08e8783` n'ajoute que la documentation).
- Déclencheur créé à 07:25:41Z (texte stocké sans perte, aucun caractère invisible), tiré une fois à 07:25:44Z, `ROUTINE_RUN_STATUS_SUCCEEDED`, puis supprimé. Aucun incident.
- Demandes portées : K (MC50-C-1 retrait étroit, MC50-K-1 et K-2 avec la mitigation POSIX révisée (R-42), MC50-BR-1 ; mineurs K-3 à K-6, C-2, C-3, CO-3 ; fiche K-21). Coordination : MC50-CO-1 (substituts isolés), CO-2, commentaire de `capture.ts`, puis branchement K-21.

### LIV-20261004-0620-K — Moment C MC49 (journal réduit, R-42)
- Revues : `revues/2026-10-04-moment-C-MC49-{K,COORD}.md` : K (`b7643e8`, `e28d796`, `0e50552`, corrections MC48 du magasin C5) : levée sous réserves, code toujours inerte ; changement de la coordination `c590354` (règles d'alias C5, MC48-K-4) : levée sous réserves. Intégrés ensemble (arbre identique à l'essai `aede2bd`). M (`d280864`) et S (`b4ee601`) : accusés et fiche seulement, non revus, non intégrés, aucune livraison.
- Intégration poussée : `0e54547` (`npm run verify` de 06:07Z à 06:16Z sur `46a29f5` : 2696 tests réussis, 34 ignorés ; 97 e2e réussis, 1 ignoré ; sortie 0 ; `0e54547` n'ajoute que la documentation).
- Déclencheur : un premier déclencheur (créé à 06:17:43Z) a été **supprimé sans tir**, car le service avait retiré du texte un caractère invisible (U+FE0F), ce qui rendait trompeur un chemin d'essai. Il a été recréé avec le caractère écrit en toutes lettres, tiré une fois à 06:18:27Z (`ROUTINE_RUN_STATUS_SUCCEEDED`), puis supprimé. Règle pour la suite : ne jamais mettre de caractère invisible dans un texte de livraison ; le nommer (« U+FE0F »).
- Demandes portées : K (MC49-K-1 sécurité, K-2 avec la mitigation POSIX choisie (R-42), MC49-C-1 réserve ; K-3, K-5, C-5, C-10, K-7 mineurs ; K-6 information). Coordination (avant le branchement K-21) : MC49-C-2, C-3, C-4, avec C-6 à C-8 ; C-11 point ouvert.

### LIV-20261004-0520-K, -M, -S — Moment C MC48 (journal réduit, R-42)
- Revues : `revues/2026-10-04-moment-C-MC48-{K,M,S}.md` : K (première tranche C5 : `e17f83b`, `d9ae03b`, `2ce74d3`, magasin des contenus et `FilesPort`, revue complète) : levée sous réserves de sécurité, code inerte (importé par son seul test) ; M (`36ffe3c`), S (`3b60ace`) : levée. Tous intégrés (fusion identique à l'essai `1837b52`). **K-21** répondue : attribution de `src/backend/content-store/**` à K confirmée au registre ; branchement de `ModuleContext.files` par la coordination après les corrections MC48-K-1, -2, -3, -5, -7, -8 et MC48-K-4 (coordination).
- Intégration poussée : `e4eb614` (`npm run verify` de 05:06Z à 05:15Z sur `3854d81` : 2692 tests réussis, 34 ignorés ; 97 e2e réussis, 1 ignoré ; sortie 0 ; `e4eb614` n'ajoute que la documentation).
- Déclencheurs tirés de 05:16:25Z à 05:16:27Z, un seul tir chacun, `ROUTINE_RUN_STATUS_SUCCEEDED` pour les trois, puis supprimés. Aucun incident.
- Demandes portées : K (MC48-K-1 à K-3, K-5 à K-7 réserves ; K-8 à K-12 mineurs ; compte rendu) ; M et S (aucune relance).

### LIV-20261004-0425-K, -M, -S — Moment C MC47 (journal réduit, R-42)
- Revues : `revues/2026-10-04-moment-C-MC47-{K,M,S}.md` : K (`d3399a0`, `a813d38`), S (`968bed9`) : levée ; M (`61178da` + `2f7e6c3`) : levée sous réserves mineures, course MC46-M-1 corrigée et prouvée. Tous intégrés (fusion identique à l'essai `6b96a59`). État prudent de M retenu (MC46-M-4). O : accusé et fiche seulement, non revu, aucune livraison.
- Intégration poussée : `79cee3d` (`npm run verify` de 04:12Z à 04:21Z sur `e816b76` : 2686 tests réussis, 34 ignorés ; 97 e2e réussis, 1 ignoré ; sortie 0 ; `79cee3d` n'ajoute que la documentation).
- Déclencheurs tirés de 04:22:29Z à 04:22:30Z, un seul tir chacun, `ROUTINE_RUN_STATUS_SUCCEEDED` pour les trois, puis supprimés. Aucun incident.
- Demandes portées : M (MC47-M-1 test `isClosed`, M-2 et M-3 fiche) ; K et S (aucune relance, informations).

### LIV-20261004-0320-K, -M, -S, -O — Moment C MC46 (journal réduit, R-42)
- Revues : `revues/2026-10-04-moment-C-MC46-{K,M,S,O}.md` : K (`27d99c1`, `1e0518a`), S (`25db282`), O (`3815b75`, `8be0df7`) : levée, intégrés (fusion identique à l'essai `d8d6dc3`, refait sans M) ; M (`61178da`) : levée sous réserves mais **non intégré** — MC46-M-1 (course qui fait quitter un état final) tenu pour bloquant par la coordination ; l'assemblage garde M `c3fdc0b`.
- Intégration poussée : `d52c9fd` (`npm run verify` de 03:04Z à 03:13Z sur `8bb5ad8` : 2682 tests réussis, 34 ignorés ; 97 e2e réussis, 1 ignoré ; sortie 0 ; `d52c9fd` n'ajoute que la documentation).
- Déclencheurs tirés de 03:14:25Z à 03:14:27Z, un seul tir chacun, `ROUTINE_RUN_STATUS_SUCCEEDED` pour les quatre, puis supprimés. Aucun incident.
- Demandes portées : K (MC46-K-1, K-2, mineurs) ; M (MC46-M-1 correctif de la course et tests, M-2, M-3, M-5, M-4, M-6) ; S (MC46-S-1, mineur) ; O (aucune relance).

### LIV-20261004-0225-K, -M, -S, -O — Moment C MC45 (journal réduit, R-42)
- Revues : `revues/2026-10-04-moment-C-MC45-{K,M,S,O}.md` : S (`a53516b`), O (`a5e1042`, `acae496`) : levée ; K (`e5333de`, `377c668`) : levée sous réserves (MC45-K-1, coût de l'exclusion ajoutée à la réception) ; M (`c3fdc0b`) : levée sous réserves (MC45-M-1, emploi de la lecture groupée, attendu). Tous intégrés (fusion identique à l'essai `9f0392c`). `sync.operationStates` annoncé à M. Puce ajoutée au §3 de `RECETTE_WINDOWS_AGENT.md` (6 essais du certificat sautés sous Windows).
- Intégration poussée : `58c52f0` (`npm run verify` de 02:11Z à 02:20Z sur `9e0f724` : 2681 tests réussis, 34 ignorés ; 97 e2e réussis, 1 ignoré ; sortie 0 ; `58c52f0` n'ajoute que la documentation).
- Déclencheurs tirés de 02:21:54Z à 02:21:56Z, un seul tir chacun, `ROUTINE_RUN_STATUS_SUCCEEDED` pour les quatre, puis supprimés. Aucun incident.
- Demandes portées : K (MC45-K-1 exclusion non corrélée, K-2) ; M (MC45-M-1 emploi de `sync.operationStates`, M-3, M-4, M-6 ; confirmation M-2) ; S (aucune relance ; informations facultatives MC45-S-1 à S-3) ; O (MC45-O-1). Choix réversible : MC45-M-4.

### LIV-20261004-0120-K, -M, -S, -O — Moment C MC44 (journal réduit, R-42)
- Revues : `revues/2026-10-04-moment-C-MC44-{K,M,S,O}.md` : K (`c4bafa1`), O (`2477aa1`, `8b8821c`) : levée ; M (`b4d0c88`) : levée sous réserve encore réduite (MC44-M-1) ; S (`14fb993`, `dec1bf5`) : levée sous réserves (MC44-S-1, chap. 8). Tous intégrés (fusion identique à l'essai `05d317b`). Ligne UC-19 de `STATUS.md` corrigée (MC11-R-1 levée au MC13) ; `verifier-guide` signale le chap. 5 jusqu'à la correction de S (MC44-S-2).
- Intégration poussée : `9db59ce` (`npm run verify` de 01:08Z à 01:17Z sur `6a71df7` : 2679 tests réussis, 34 ignorés ; 97 e2e réussis, 1 ignoré ; sortie 0 ; `9db59ce` n'ajoute que la documentation).
- Déclencheurs tirés de 01:19:22Z à 01:19:23Z, un seul tir chacun, `ROUTINE_RUN_STATUS_SUCCEEDED` pour les quatre, puis supprimés. Aucun incident.
- Demandes portées : K (MC44-K-3 méthode distincte `sync.operationStates`, MC44-M-4 (a), K-1, K-2) ; M (MC44-M-1, M-4 (b), M-2, M-3 ; lecture groupée après K) ; S (MC44-S-1, S-2) ; O (MC44-O-2, O-1). Choix réversibles : MC44-K-3, MC44-M-4.

### LIV-20261004-0020-K, -M, -S, -O — Moment C MC43 (journal réduit, R-42)
- Revues : `revues/2026-10-03-moment-C-MC43-{K,M,S,O}.md` : K (`dbb065b`), S (`eaa8723`), O (`3e4026f`) : levée ; M (`962051e`) : levée sous réserve réduite (MC43-M-1). Tous intégrés (fusion identique à l'essai `70e278b`). **S `14fb993`**, poussé pendant la revue, **n'est pas intégré** (première fusion refaite localement avec la tête revue, avant toute poussée) ; revu au moment suivant.
- Intégration poussée : `217ed52` (`npm run verify` de 00:06Z à 00:15Z sur `29bca21` : 2677 tests réussis, 34 ignorés ; 97 e2e réussis, 1 ignoré ; sortie 0 ; `217ed52` n'ajoute que la documentation).
- Déclencheurs tirés de 00:16:44Z à 00:16:46Z, un seul tir chacun, `ROUTINE_RUN_STATUS_SUCCEEDED` pour les quatre, puis supprimés. Aucun incident.
- Demandes portées : K (MC43-K-1, K-3 ; lecture groupée `sync.operationState({ createdIds })`, choix MC43-M-1 (3)) ; M (MC43-M-1 (1)(2), M-2, M-3 ; (3) après K) ; S (MC43-S-1, S-4) ; O (MC43-O-1).

### LIV-20261003-2320-K, -M, -S, -O — Moment C MC42 (journal réduit, R-42)
- Revues : `revues/2026-10-03-moment-C-MC42-{K,P,M,S,O}.md` : K (`edaa71d`), P (`64b1934`), S (`0fefc1a`), O (`890e57f`) : levée ; M (`cd9365b`) : levée sous réserves (MC42-M-1, performance avant les écrans) ; Q (`f5f7bb4`) : fiche. Tous intégrés (fusion identique à l'essai `da99535`). Parcours `team-setup` vert avec l'attente resserrée de P (fin de la transition K×P).
- Intégration poussée : `8cab0fa` (`npm run verify` de 23:06Z à 23:15Z sur `a0fbde0` : 2676 tests réussis, 34 ignorés ; 97 e2e réussis, 1 ignoré ; sortie 0 ; `8cab0fa` n'ajoute que la documentation).
- Déclencheurs tirés de 23:16:13Z à 23:16:15Z, un seul tir chacun, `ROUTINE_RUN_STATUS_SUCCEEDED` pour les quatre, puis supprimés. P et Q : rien à faire, aucune livraison. Aucun incident.
- Demandes portées : K (MC42-S-3 : message de certificat non reconnu aussi au déménagement) ; M (MC42-M-1 relectures limitées, MC42-M-2, MC42-M-4) ; S (MC42-S-1 capture `team-setup-05`, MC42-S-2) ; O (MC42-O-2 ; O-3 après K). Choix réversibles : MC42-S-3, MC42-M-1.

### LIV-20261003-2220-K, -P, -M, -S, -O, -Q — Moment C MC41 (journal réduit, R-42)
- Revues : `revues/2026-10-03-moment-C-MC41-{K,P,M,S}.md` : K (`4f8264a`, dont la série `d85ed88` revue au MC40), P (`6802e02`), M (`46b6682`), S (`8c22544`) : levée ; O (`1aa63e2`), Q (`9b6ccb7`), L (`f47c62a`) : fiches ou accusés. Tous intégrés (fusion identique à l'essai `347503d`). **Intégration commune K×P faite** (MC40-S-3) : parcours `team-setup` vert avec le message de K, chez la coordination et chez trois relecteurs.
- Intégration poussée : `73be456` (`npm run verify` de 22:04Z à 22:14Z sur `770871c` : 2674 tests réussis, 34 ignorés ; 97 e2e réussis, 1 ignoré ; sortie 0 ; `73be456` n'ajoute que la documentation).
- Déclencheurs tirés de 22:15:16Z à 22:15:20Z, un seul tir chacun, `ROUTINE_RUN_STATUS_SUCCEEDED` pour les six, puis supprimés. L : accusé seul, aucune livraison. Aucun incident.
- Demandes portées : K (MC40-K-7 avec extraits gardés, MC41-K-2 ; K-1 facultatif) ; P (MC41-P-1 : attente resserrée sur le message de K) ; M (MC36-M-2 et E3 avec `sync.operationState { createdId }`, MC41-M-1) ; S (MC40-S-2, MC41-S-1, captures `team-setup-04` et `-05`) ; O (§6 de `POINT_SYNCHRONISATION.md`) ; Q (MC40-Q-2).

### LIV-20261003-2120-K, -M, -L, -O, -P, -Q, -S — Moment C MC40 (journal réduit, R-42)
- Revues : `revues/2026-10-03-moment-C-MC40-{K,M,L,O,Q,S}.md` : K (`d85ed88`), M (`72460da`), L (`72aa305`), O (`7dab20b`), Q (`436319f`) : levée ; S (`3337377`) : levée sous réserves ; P (`059e3a5`, fiche) sans revue. M, L, O, P, Q, S intégrés (fusion identique à l'essai `3e911a0`). **K levée mais non intégré** : conflit entre chantiers K×P (MC40-S-3, `team-setup.spec.ts` l. 461 attend « Point injoignable », K renvoie « Certificat du point non reconnu (…) ») ; choix réversible : P aligne d'abord, K et P ensemble au moment suivant. Coordination : note de recette Windows (`c2aa89b`, MC40-L-1).
- Intégration poussée : `0789d89` (`npm run verify` de 21:05Z à 21:14Z sur `c2aa89b` : 2664 tests réussis, 34 ignorés ; 97 e2e réussis, 1 ignoré ; sortie 0 ; `0789d89` n'ajoute que la documentation).
- Déclencheurs tirés de 21:21:58Z à 21:22:30Z, un seul tir chacun, `ROUTINE_RUN_STATUS_SUCCEEDED` pour les sept, puis supprimés. Aucun incident.
- Demandes portées : P (MC40-S-3 prioritaire : attente qui passe avant et après K) ; K (extraits de messages gardés jusqu'à l'intégration commune ; MC40-K-1 à K-3 ; K-7 après) ; M (MC40-M-1, M-2 ; MC36-M-2 et E3 après l'intégration de K) ; L (aucune relance) ; O (§6 après l'intégration de K) ; Q (MC40-Q-3 ; Q-2 après K) ; S (MC40-S-1 ; S-2 et capture après K). Choix réversible : MC40-S-3.

### LIV-20261003-2012-O, -P, -L, -M — Moment C MC39 (journal réduit, R-42)
- Revues : `revues/2026-10-03-moment-C-MC39-{O,P,L}.md` : O (`dba61d6`), P (`0bdea38`), L (`922a77b`) : levée ; tous intégrés (fusion identique à l'essai `6837227`, plus les libellés de la coordination). Coordination : libellés d'historique du partage des transcriptions (`4873e84`, réponse M-17 (a)) ; note de recette Windows (`89c8cc8`).
- Intégration poussée : `15ed649` (`npm run verify` de 20:00Z à 20:09Z sur `89c8cc8` : 2662 tests réussis, 34 ignorés ; 97 e2e réussis, 1 ignoré ; sortie 0 ; `15ed649` n'ajoute que la documentation).
- Déclencheurs tirés de 20:10:14Z à 20:10:16Z, un seul tir chacun, `ROUTINE_RUN_STATUS_SUCCEEDED` pour les quatre, puis supprimés. Aucun incident.
- Demandes portées : O (information MC39-O-1) ; P (informations) ; L (MC39-L-1 mineur) ; M (libellés M-17 intégrés : passer l'écart à l'action `gap`). S : chap. 13 déjà demandé (MC38-S-1).

### LIV-20261003-1935-K, -M, -L, -O, -P, -Q, -S — Moment C MC38 (journal réduit, R-42)
- Revues : `revues/2026-10-03-moment-C-MC38-{K37,K36,M,L,O,P,Q,S}.md`. K (`506f914` : suites MC36 et MC37, tranche C du code générique K-14 côté poste, bloquants MC37-KD-1 et KF-1 levés, réception dans le cycle), M (`d54ef89`), L (`4583659`), O (`1faf3b5`) : levée sous réserves ; P (`9302753`, champ d'empreinte de « Rejoindre une équipe »), Q (`18fc7e7`), S (`6058186`) : levée ; tous intégrés (fusion identique à l'essai `43b7ffe`). Coordination (`e180f0b`) : migration `sync.0010_shared_contents` figée ; `eol=lf` du corpus des formats (MC38-L-1) ; recette Windows à jour.
- Intégration poussée : `aacc224` (`npm run verify` de 19:24Z à 19:33Z sur `e180f0b` : 2661 tests réussis, 34 ignorés ; 97 e2e réussis, 1 ignoré ; sortie 0 ; `aacc224` n'ajoute que la documentation).
- Déclencheurs tirés de 19:35:10Z à 19:35:13Z, un seul tir chacun, `ROUTINE_RUN_STATUS_SUCCEEDED` pour les sept, puis supprimés. Aucun incident.
- Demandes portées : K (MC38-K36-1, K37-1 retrait au point du contenu d'une publication refusée, K37-5, lecture par identifiant créé pour M, message de P-4, mineurs, puis C5) ; M (MC38-M-4 test V2, M-2 avec la lecture de K, M-1 et M-17 (a), M-3) ; L (MC38-L-2, L-3, L-4) ; O (MC38-O-1, O-2) ; P (MC38-P-1 à P-3) ; Q (informations, balayage à rejouer) ; S (MC38-S-1, S-2, mineurs). Choix réversibles : MC38-K37-1, M-2, M-1 ; M-17 (a). Reste à la coordination : libellés de M-17 ; version au-delà de 0.8.0 avant toute remise d'installateur (MC38-K36-6).

### LIV-20261003-1825-K — Moment C MC37 (journal réduit, R-42)
- Revues : `revues/2026-10-03-moment-C-MC37-{K-depot,K-file}.md`. K (`b182f61` : tranche C du code générique K-14 côté poste, commits `d02f4ff`, `5fcd35c`, `278a9c3`) : dépôt et réception **non levée**, file et envois levée sous réserves ; **non intégré** (bloquants MC37-KD-1, contenu arrêté ou purgé sur un autre poste redéposé au point, et MC37-KF-1, envois arrêtés pour un poste au secret de nœud ancien). Fusion d'essai `bd52cf9` : `npm run typecheck` sortie 0, frontières conformes, 113 tests ciblés réussis ; aucun `npm run verify` (rien d'intégré).
- Assemblage inchangé : `a6ecf1d` (revues, `STATUS.md`, journal de `CONTRACTS.md`, registre des décisions ; documentation seule).
- Déclencheur tiré à 18:17:20Z, un seul tir, `ROUTINE_RUN_STATUS_SUCCEEDED`, puis supprimé. Aucun incident.
- Demandes portées : K (MC37-KD-1, MC37-KF-1 d'abord ; puis KD-3/KF-3, KD-2/KF-2 avec le test du chemin (4), KD-4, KD-5, tests des mutations survivantes, vérité du compte rendu, mineurs ; la relance LIV-20261003-1739-K reste due après les deux bloquants). Choix réversible : K-20, option (a) (un lecteur reçoit sa copie ; M remplacera son assertion après le branchement de K, livraison à M à ce moment-là).

### LIV-20261003-1739-K, -L, -M, -O, -P, -Q, -S — Moment C MC36 (journal réduit, R-42)
- Revues : `revues/2026-10-03-moment-C-MC36-{K-point,K-poste,K-suites,M,L,O,P,Q,S,COORD}.md` (commencées le 2026-10-02, interrompues par une limite d'usage, reprises le 2026-10-03). K (`441a0d4` : code générique K-14 tranche A côté point, levée sous réserves ; tranche B, données propres au poste retirées de la copie, levée sous réserves ; suites MC35, écrans de saisie de l'empreinte et normalisation partagée, levée), M (`28c5cef`, levée sous réserves, règle de la coordination corrigée au §9.4 point 5), L (`702f49f`, levée sous réserves, fragilité des essais sous Windows), O (`d92d610`, levée), P (`fc954b0`, levée sous réserves), Q (`2519b5c`, levée), S (`36ff404`, levée) ; tous intégrés. Coordination : contrôle d'intégrité du journal qui explique les lignes propres au poste retirées (`108ca36`, revue COORD levée sous réserves, suites faites), exception nominative de frontière `backup/audit.ts` → `sync/station.ts`, option `hideNotifications` de `shot()`, recette Windows (échecs soupçonnés de L).
- Intégration poussée : `0cc98c4` (`npm run verify` de 17:29Z à 17:38Z sur `108ca36` : 2621 tests réussis, 34 ignorés ; 97 e2e réussis, 1 ignoré ; sortie 0). Un premier passage (17:15Z à 17:25Z) avait échoué sur le seul e2e `recordings-micro.spec.ts` (aucun morceau écrit en 15 s) ; aucun fichier de la capture touché par MC36 ; réussi seul puis dans le passage complet suivant ; cause non établie, à surveiller.
- Déclencheurs tirés de 17:40:31Z à 17:40:35Z, un seul tir chacun, `ROUTINE_RUN_STATUS_SUCCEEDED` pour les sept, puis supprimés. Aucun incident.
- Demandes portées : K (MC36-KS-1 réserve, `accountId` en en-tête `x-pos-account` ; KP-2, KP-1 ; choix KP-6, KP-7 ; lecture du refus d'une opération locale pour M ; MC36-C-7 captures sans notifications ; mineurs ; puis tranche C du code générique K-14) ; M (MC36-M-1, M-2, réponse M-16 (a), M-4, M-3, M-6) ; L (**MC36-L-1 et L-2 prioritaires avant la recette Windows**, L-3, L-4) ; O (MC36-O-1, O-4, O-2) ; P (MC36-P-1 champ d'empreinte dans « Rejoindre une équipe », P-2, P-3) ; Q (MC36-P-5 `launchAvecCoffre`, Q-1, balayage des droits à rejouer) ; S (MC36-S-3 chap. 13, S-1, S-2, capture `c05` à refaire, S-5). Choix réversibles : MC36-KS-1 (en-tête), KP-6, KP-7, §9.4 point 5 (a)–(d).

### LIV-20261002-1800-K, -M, -L, -P, -Q, -S, -O — Moment C MC35 (journal réduit, R-42)
- Revues : `revues/2026-10-02-moment-C-MC35-{K-epinglage,K-rejeu,M,L,P,Q,S}.md`. K (`8cc77d0` : épinglage de l'empreinte du certificat du point par l'API, levée sous réserves, sécurité vérifiée par essais réels ; source du rejeu `point`/`received`, levée sous réserves), M (`791b5c0`, levée sous réserves), L (`b947f99`, levée sous réserves), Q (`fc1e3a5`, levée sous réserves), P (`354cb01`, levée), S (`ba1a880`, levée) : tous intégrés. Migration `sync.0009_point_certificate` figée. Coordination : `CONTRACTS.md` §9.1 point 11 et §9.4 point 5 (source `received`, transitions vers l'avant seulement, dates d'effet portées par l'opération) ; registre `UC42.epinglage-point` en développement (API sans écran).
- Intégration poussée : `64b33c0` (`npm run verify` de 17:13Z à 17:22Z sur `44bacbb` : 2585 tests réussis, 34 ignorés ; 97 e2e réussis, 1 ignoré ; sortie 0 ; `64b33c0` n'ajoute que `STATUS.md`).
- Déclencheurs tirés de 17:23:39Z à 17:23:43Z, un seul tir chacun, `ROUTINE_RUN_STATUS_SUCCEEDED` pour les sept, puis supprimés. Aucun incident.
- Demandes portées : K (MC35-K-E1 réserve, écran de saisie de l'empreinte avec normalisation partagée, mineurs E2-E4, E8, KR-1, KR-6, puis code générique K-14 avec KR-5) ; M (MC35-M-1 transitions vers l'avant, M-2 dates d'effet portées par l'opération, réponse M-15) ; L (**MC35-L-1 prioritaire avant la recette Windows**, L-2) ; P (champ d'empreinte dans « Rejoindre une équipe », P-1 à P-3) ; Q (MC35-Q-1 fiche) ; S (MC35-S-1, S-2, épinglage sans écran) ; O (§6 de `POINT_SYNCHRONISATION.md` à l'état exact, script de certificat, aide du champ). Choix réversibles : MC35-KR-4, MC35-M-1, MC35-M-2, normalisation de l'empreinte avec ou sans deux-points.

### LIV-20261002-1700-M, -K, -S, -Q — Moment C MC34 (journal réduit, R-42)
- Revues : `revues/2026-10-02-moment-C-MC34-{M-gel,M-gestionnaires,O,S}.md`. **M intégré** (`50856e1` : migrations `recordings.0005` et `recordings.0006_shares` **figées** dans les trois listes du garde-fou, gel « levée » ; 16 gestionnaires `recordingShares.*` « levée sous réserves », sans écran ni exécuteur de file) ; O (`207bfd0`) et S (`dd1cde2`) intégrés, levée. Coordination : test « méthodes livrées » (M-14), exception CH-47 (M-13), `CONTRACTS.md` §9.1 points 1, 4, 11 et §9.4 point 5 complétés, R-48 complétée (MC34-M-1).
- Intégration poussée : `c90a02b` (`npm run verify` de 16:15Z à 16:25Z sur `f5b4777` : 2569 tests réussis, 34 ignorés ; 97 e2e réussis, 1 ignoré ; sortie 0 ; `c90a02b` n'ajoute que `STATUS.md`).
- Déclencheurs tirés de 16:26:05Z à 16:26:07Z, un seul tir chacun, `ROUTINE_RUN_STATUS_SUCCEEDED` pour les quatre, puis supprimés. Aucun incident. O : aucune relance (MC34-O-1, O-2 en information, avec la suite d'O-3).
- Demandes portées : M (MC34-M-4, M-3, M-6, M-2, M-7, M-8, M-9, MG-1, MG-5 ; M-5 et M-10 avec l'exécuteur de K) ; K (source du rejeu dans ses deux appels, dépôt d'un partage actif seulement, dans le code générique K-14 après l'épinglage O-3) ; S (MC34-S-1, ligne UC-42 ; S-3 : option (b) provisoire, `shot()` par la coordination plus tard) ; Q (retrait de l'exemption « non livrées », suite MC31-Q-1). Choix réversibles : M-13, M-14, MC34-MG-2, MC34-M-3, -M-4, -M-6, S-3.

### LIV-20261002-1530-K, -M, -O, -P, -L, -S — Moment C MC33 (journal réduit, R-42)
- Revues : `revues/2026-10-02-moment-C-MC33-{K,M,O,P,L,S}.md`. K (`f8b627d`, partie 2 de LIV-1330-K et réserves MC32) : levée ; O (`ec8e9f6`) : levée ; S (`6c9a652`) : levée ; L (`aecd350`) : levée sous réserves ; P (`6d427e8`) : relance non levée, sans régression ; tous cinq intégrés. M (`5804da2`) : levée sous réserves mais **non intégré** (retrait des `CHECK` d'état de `recordings.0006`, MC33-M-3, dernier changement avant le gel). Coordination : empreinte du texte des migrations de données (MC33-M-7, `INTEGRATED_SOURCES`, mutation vérifiée) ; `CONTRACTS.md` §9.1 point 1 complété ; registre (K-19, `UC42.epinglage-point`) ; ligne UC-42 de `STATUS.md` corrigée (MC33-S-6).
- Intégration poussée : `1f3c2ca` (`npm run verify` de 15:20Z à 15:30Z sur `92b2275` : 2538 tests réussis, 34 ignorés ; 97 e2e réussis, 1 ignoré ; sortie 0 ; `1f3c2ca` n'ajoute que `STATUS.md`).
- Déclencheurs tirés de 15:32:03Z à 15:32:08Z, un seul tir chacun, `ROUTINE_RUN_STATUS_SUCCEEDED` pour les six, puis supprimés. Aucun incident.
- Demandes portées : K (épinglage O-3 avant le code générique K-14, `sync.movePoint` compris ; MC33-K-1, -2, -4 ; parties 2 et 3 de LIV-1430-K avec MC33-K-3) ; M (MC33-M-3 retrait des `CHECK` d'état, MC33-M-2, -6 ; pour les gestionnaires MC33-M-1, -4, -5) ; O (MC33-O-1, -2 ; réponse O-3) ; P (MC33-P-1 compte choisi par le parcours, branche « coffre disponible » réellement exercée ; P-2 à P-4) ; L (MC33-L-1, -2 ; portée de la voie `.cmd`, MC33-L-3) ; S (MC33-S-1 à S-5, S-7). Choix réversibles : K-19, O-3, MC33-M-1, -3, -5, MC33-P-1, MC33-L-3.

### LIV-20261002-1430-K, -M — Moment C MC32 (journal réduit, R-42)
- Revues : `revues/2026-10-02-moment-C-MC32-{K,M,Q}.md`. K : réserves du contrat K-14 (`4009008`) levées sous réserves, intégrées ; Q levé, intégré (`3018434`) ; M (`4ae30b0`) levé sous réserves mais **toujours non intégré** (`recordings.0006_shares` à corriger avant d'être figée : MC32-M-1, M-2, M-4). La coordination a corrigé MC32-M-3 (garde-fou des migrations sensible aux lectures, liste `INTEGRATED_READS`) et complété `CONTRACTS.md` §9.1 point 1, point 5 et §9.3 (MC32-K-2).
- Intégration poussée : `db1c452` (`npm run verify` de 14:12Z à 14:22Z sur `a0caecf`, même arbre que `0d0d69e` : 2528 tests réussis, 34 ignorés ; 97 e2e réussis, 1 ignoré ; sortie 0 ; `db1c452` n'ajoute que de la documentation).
- Déclencheurs tirés à 14:23Z, un seul tir chacun, `ROUTINE_RUN_STATUS_SUCCEEDED` pour les deux, puis supprimés. Aucun incident. Q : aucune relance (suites de la revue sans demande nouvelle).
- Demandes portées : K (MC32-K-1 titulaire gardé avec le nœud dans le coffre, K-2, K-4, K-5 avant l'exécuteur de file ; partie 2 de LIV-20261002-1330-K ; code générique K-14 avec MC32-K-3, MC32-M-7 et la ligne 278 de `sync/service.ts`) ; M (MC32-M-4, M-2, M-1 avant le gel de 0006, autorisation limitée sur `tests/unit/contrat-k14.test.ts` ; mineurs M-5, M-6 et deux e2e dépendants du coffre réel ; gestionnaires `recordingShares.*` en commits séparés, règle MC32-K-2, M-8). Information à K et M : question R-48 posée au propriétaire.

### LIV-20261002-1400-O, -P, -L, -S — Suites de l'audit de recette Windows (journal réduit, R-42)
- Objet : préparer la recette Windows par un agent (`docs/RECETTE_WINDOWS_AGENT.md`) d'après l'audit `revues/2026-10-02-audit-recette-windows.md` (§1.6, §4.2).
- Demandes portées : O (renvoi du texte de `HostingPage.tsx` vers « Mise en place de l’équipe » ; épinglage non livré : limite exacte à écrire dans `POINT_SYNCHRONISATION.md` après essai d'un point HTTPS autosigné) ; P (`team-setup.spec.ts` : attente dépendante du coffre réel, stricte dans les deux cas) ; L (faux convertisseur : lanceur `.cmd` sous `win32` pour `documents-pdf.spec.ts`) ; S (guide chap. 13 : déménagement du point et sortie d'un poste ; version 0.8.0 ; renvoi au prompt de recette).
- Assemblage de référence : `7bf287d`. Déclencheurs tirés à 13:51Z, un seul tir chacun, `ROUTINE_RUN_STATUS_SUCCEEDED` pour les quatre, puis supprimés. Aucun incident.

### LIV-20261002-1330-K, -M, -Q — Moment C MC31 et R-46 (journal réduit, R-42)
- Revues : `revues/2026-10-02-moment-C-MC31-{K-EC56,K-contrat-K14,M,Q}.md`. K : EC-56 et suites MC30 levés, commit de contrat seul K-14 levé sous réserves (MC31-K14C-1, -3) ; Q levé ; tous deux intégrés ; **EC-56 fermé**. M levé sous réserves mais **non intégré** (`recordings.0005` et `0006` à corriger avant d'être figées : MC31-M-1, M-2, M-7).
- Intégration poussée : `32639d5` (`npm run verify` de 13:16Z à 13:26Z sur `636fae0` : 2525 tests réussis, 34 ignorés ; 97 e2e réussis, 1 ignoré ; sortie 0 ; `3e2d5cc` et `32639d5` n'ajoutent que de la documentation).
- Déclencheurs tirés à 13:27Z, un seul tir chacun, `ROUTINE_RUN_STATUS_SUCCEEDED` pour les trois, puis supprimés. Aucun incident.
- Demandes portées : K (réserves MC31-K14C-1 et -3 d'abord, poussées seules ; mineurs K14C et MC31-K-1 à K-4, K-7, K-8 ; puis code générique K-14) ; M (MC31-M-1 : ni date de réunion ni date d'enregistrement dans les lignes répliquées ou les paramètres captés, autorisation limitée sur `tests/unit/contrat-k14.test.ts` ; MC31-M-2, M-7, M-3, M-6 ; K14C-8 et -9 pour ses gestionnaires ; registre M-12) ; Q (MC31-Q-1 suite datée, MC31-Q-3 fiche). Information à K et M : R-46 confirmée « a » (`reponses/REP-20261002-1250-R-46.md`), `CONTRACTS.md` §9.1 complété.

### LIV-20261002-1135-K, -M, -Q — Moment C MC30 et lot de contrat K-14 (journal réduit, R-42)
- Revues : `revues/2026-10-02-moment-C-MC30-{K,M}.md` (K et M levés sous réserves, intégrés) ; lot de contrat K-14 avec les contrats C5 publié (`revues/2026-10-02-verification-lot-K14.md`, `-levee.md`).
- Intégration poussée : `270fede` (`npm run verify` de 11:21Z à 11:32Z sur `2b22e44` : 2486 tests réussis, 34 ignorés ; 97 e2e réussis, 1 ignoré ; sortie 0 ; `270fede` n'ajoute que l'en-tête de `STATUS.md` et la ligne UC-42).
- Déclencheurs tirés à 11:33Z, un seul tir chacun, `ROUTINE_RUN_STATUS_SUCCEEDED` pour les trois, puis supprimés. Aucun incident.
- Demandes portées : K (MC30-K-1 à K-5 ; emploi d'EC-56 avec la consigne EC56-1 ; commit de contrat K-14 seul, avant tout gestionnaire de M, puis code générique) ; M (MC30-M-1 accès, MC30-M-2 conservation des citations ; copie des citations anciennes, K14V-1 ; lot K-14, condition d'ordre ; information IMP-9) ; Q (méthodes `recordingShares.*` rangées « non livrées » dans le balayage des droits par la liste fermée du contrat, K14L-10).

### LIV-20261002-1000-M — K-14, étape 0 (relance, journal réduit, R-42)
- Objet : revue de l'ADR-K8 révision 4 rendue (`revues/2026-10-02-revue-ADR-K8-r4.md`, « prête sous réserves ») ; K14-5 : le choix Q3 n'est pas appliqué dans le produit intégré (citation dans `proposals.source_excerpt`, répliquée).
- Demande portée : citation dans `recording_excerpts` dans tous les modes (ADK9-6), `created_by_account_id` par la migration `recordings.0003_*` (ADK9-4), texte de la borne corrigé dans la fiche (K14-11) ; tests de recherche brute et de migration, mutations ; aucun code de partage avant le lot ; citations anciennes et historique : coordination.
- Assemblage de référence : `e2bc2b6`. Déclencheur tiré à 09:43Z, un seul tir, `ROUTINE_RUN_STATUS_SUCCEEDED`, puis supprimé. Aucun incident.

### LIV-20261002-0940-K — Écrans C7 (d) et (e) attribués à K (relance, journal réduit, R-42)
- Objet : changement de point (`sync.movePoint`) et sortie d'un poste (`sync.leave`) n'avaient pas d'écran ni de responsable (K les donnait à P ; la fiche de P les donne à K). Choix de la coordination : K, dans `src/renderer/features/sync/**` (décision « Lot parallèle 1 » de `REGISTRE_DECISIONS.md`).
- Demande portée : section de changement de point réservée au droit de l'API, limite MC11-K-5 dite avant validation, refus exact affiché ; sortie confirmée avec ses conséquences, message `left` affiché ; parcours e2e sur un point réel, mutations ; K-14 et EC-56 annoncés comme livraisons séparées à venir.
- Assemblage de référence : `cb19102`. Déclencheur tiré à 09:39Z, un seul tir, `ROUTINE_RUN_STATUS_SUCCEEDED`, puis supprimé. Aucun incident.

### LIV-20261002-0310-K, -L, -M, -P, -Q, -R, -S — Moment C MC29 (journal réduit, R-42)
- Revues : `revues/2026-10-02-moment-C-MC29-{Q,S,MKPRL}.md`. Q, S, M et accusés K, P, R, L levés, sans réserve ; tous intégrés.
- Intégration poussée : `c29515d` (`npm run verify` de 03:01Z à 03:09Z sur `7faeeb2` : 2422 tests réussis, 34 ignorés ; 96 e2e réussis, 1 ignoré ; sortie 0 ; `c29515d` n'ajoute que l'en-tête de `STATUS.md`).
- Déclencheurs tirés de 03:10Z à 03:12Z, un seul tir chacun, `ROUTINE_RUN_STATUS_SUCCEEDED` pour les sept, puis supprimés. Aucun incident.
- Demandes portées : aucune relance (avis d'intégration seulement).

### LIV-20261002-0217-K, -L, -M, -P, -Q, -R, -S — Moment C MC28 (journal réduit, R-42)
- Revues : `revues/2026-10-02-moment-C-MC28-{M,Q,S,KPRL}.md`. M, Q, S et accusés K, P, R, L levés, sans réserve ; tous intégrés. K-18 corrigé par M dans son outil de test (`d3b44b6`, test en échec sans le correctif).
- Intégration poussée : `6e3e7a9` (`npm run verify` de 02:08Z à 02:17Z sur `e499c35` : 2422 tests réussis, 34 ignorés ; 96 e2e réussis, 1 ignoré ; sortie 0 ; `6e3e7a9` n'ajoute que l'en-tête de `STATUS.md`).
- Déclencheurs tirés de 02:18Z à 02:20Z, un seul tir chacun, `ROUTINE_RUN_STATUS_SUCCEEDED` pour les sept, puis supprimés. Aucun incident.
- Demandes portées : M (MC28-M-1, M-2, fiche) ; Q (MC28-Q-1, `QA-07 garde` intermittent) ; S (MC28-S-1, date) ; K, L, P, R (aucune relance).

### LIV-20261002-0119-K, -L, -M, -P, -Q, -R, -S — Moment C MC27 (journal réduit, R-42)
- Revues : `revues/2026-10-02-moment-C-MC27-{M,Q,S,KPRL}.md`. M, Q, S et accusés K, P, R, L levés, sans réserve ; tous intégrés. K-18 (échec intermittent de `providers.test.ts`, chantier M) : non reproduit (12 sur 12), cause plausible dans l'outil de test, transmise à M.
- Intégration poussée : `b4ddbcc` (`npm run verify` de 01:10Z à 01:19Z sur `4f797de` : 2421 tests réussis, 34 ignorés ; 96 e2e réussis, 1 ignoré ; sortie 0 ; `b4ddbcc` n'ajoute que l'en-tête de `STATUS.md`).
- Déclencheurs tirés de 01:20Z à 01:22Z, un seul tir chacun, `ROUTINE_RUN_STATUS_SUCCEEDED` pour les sept, puis supprimés. Aucun incident.
- Demandes portées : M (MC27-M-1, outil de test du coffre des secrets) ; Q, S (facultatif) ; K, L, P, R (aucune relance ; information MC27-L-1 pour R).

### LIV-20261001-2355-K, -L, -M, -P, -Q, -R, -S — Moment C MC26 (journal réduit, R-42)
- Revues : `revues/2026-10-01-moment-C-MC26-{K,M,Q,S,PRL,COORD-onglet,COORD-onglet-2,COORD-paquet,COORD-paquet-2}.md`. K, M, S, P, R, L levés ; Q levé sous réserves (MC26-Q-1, outil de test) ; tous intégrés. Travaux de la coordination relus et intégrés : MC20-K-2 côté onglet (`445c327`), MC25-L-1 inspection du paquet construit (`42c122b`, `8f684bf`), MC18-R-3 et MC26-COORD-6 à -8, -11, -13 (libellés d'historique, `e0495ff`, `b094591`, `caadcc9`, `47b2402`), MC26-COORD-1, -12 (barre latérale, `bd7a425`, `d693ff3`), MC18-COORD-4 (`9103970`), MC20-COORD-CSV-2 (`1e49d57`).
- Intégration poussée : `149bafb` (`npm run verify` de 23:46Z à 23:55Z sur `419bb6c` : 2421 tests réussis, 34 ignorés ; 96 e2e réussis, 1 ignoré ; sortie 0 ; `149bafb` n'ajoute que l'en-tête de `STATUS.md`).
- Déclencheurs tirés de 23:56Z à 23:58Z, un seul tir chacun, `ROUTINE_RUN_STATUS_SUCCEEDED` pour les sept, puis supprimés. Aucun incident.
- Demandes portées : M (MC26-M-1, test de la mutation MM16) ; Q (réserve MC26-Q-1 : arrêt du groupe du lanceur) ; S (guide à réaligner sur `STATUS.md` : UC-21, UC-36, UC-37, UC-39, UC-01) ; K (facultatif) ; L, P, R (aucune relance ; informations MC25-L-1 et MC18-R-3).

### LIV-20261001-2225-K, -L, -M, -P, -Q, -R, -S — Moment C MC25 (journal réduit, R-42)
- Revues : `revues/2026-10-01-moment-C-MC25-{K,M,L,Q,S,P,R,COORD-CO}.md`. **K intégré** (`7edd150`, levée : masquage des dépendances sous sa forme définitive, tenu dans le portefeuille et trois onglets, sur la réponse et le fichier `.vsdx`) ; L, Q, S, P, R levés ; M levé sous réserves ; tous intégrés. Outil de contrôle des chevauchements : correctifs relus (levée sous réserves), test renforcé (`4bc08b9`). Textes : `scratchpad/gen/mc27/liv/<X>.txt` de la session de coordination.
- Intégration poussée : `2ffbfbf` (`npm run verify` de 22:12Z à 22:21Z : 2393 tests réussis, 34 ignorés ; 95 e2e réussis, 1 ignoré ; sortie 0).
- Déclencheurs tirés de 22:22Z à 22:24Z, un seul tir chacun, `ROUTINE_RUN_STATUS_SUCCEEDED` pour les sept, puis supprimés. Aucun incident.
- Demandes portées : K (mineurs de tests MC25-K-1, K-2, K-3, K-5) ; M (MC25-M-1 commentaires XML) ; Q (facultatif) ; S (alignement sur `STATUS.md`) ; L, P, R (aucune relance).

### LIV-20261001-2130-K, -L, -M, -P, -Q, -R, -S — Moment C MC24 (journal réduit, R-42)
- Revues : `revues/2026-10-01-moment-C-MC24-{K,P,Q,S,R,M,L,COORD-CO}.md`. P, M, Q, S, R levés ; L levé sous réserves ; tous intégrés. **K non intégré** (`f9759a4`, non levée : MC24-K-1, une permission sous condition sur un projet comptait comme « Lire les dépendances » sur ce projet) ; l'assemblage, rejoué sur ces cas par la coordination, ne fuit pas ; règle de masquage définitive (ligne « Moment C MC24 » de `REGISTRE_DECISIONS.md`). Outil de contrôle des chevauchements relu (`40cea59`, levée sous réserves) et réserves corrigées (`17c0e1f`, `649b04d`). Textes : `scratchpad/gen/mc26/liv/<X>.txt` de la session de coordination.
- Intégration poussée : `c194e8b` (`npm run verify` de 21:19Z à 21:28Z : 2373 tests réussis, 34 ignorés ; 95 e2e réussis, 1 ignoré ; sortie 0).
- Déclencheurs tirés de 21:29Z à 21:31Z, un seul tir chacun, `ROUTINE_RUN_STATUS_SUCCEEDED` pour les sept, puis supprimés. Aucun incident.
- Demandes portées : K (MC24-K-1 selon la règle définitive, KN6, KN6c, KN4 en tests ; MC24-K-2, K-3) ; L (configuration effective d'electron-builder, fiche) ; M, Q (facultatif) ; S (alignement sur `STATUS.md`) ; P, R (aucune relance).

### LIV-20261001-2015-K, -L, -P, -Q, -M, -R, -S — Moment C MC23 (journal réduit, R-42)
- Revues : `revues/2026-10-01-moment-C-MC23-{K,L,P,Q,M,R,S}.md`. P, Q, R, S levés ; L, M levés sous réserves ; tous intégrés. **K non intégré** (`816403b`, levée sous réserves) : la règle de masquage fixée par la coordination au moment C MC21 ouvrait une voie de fuite (MC23-K-1) ; règle corrigée (ligne « Moment C MC23 » de `REGISTRE_DECISIONS.md`). L-16 : option (a), CH-45. Outil de contrôle des chevauchements insensible à la casse (`40cea59`, MC23-L-2). Textes : `scratchpad/gen/mc25/liv/<X>.txt` de la session de coordination.
- Intégration poussée : `7d2622c` (`npm run verify` de 20:04Z à 20:13Z : 2370 tests réussis, 34 ignorés ; 95 e2e réussis, 1 ignoré ; sortie 0).
- Déclencheurs tirés de 20:14Z à 20:17Z, un seul tir chacun, `ROUTINE_RUN_STATUS_SUCCEEDED` pour les sept, puis supprimés. Aucun incident.
- Demandes portées : K (MC23-K-1 selon la règle corrigée, KL6 et KM2s en tests ; mineurs) ; L (mineurs, test du `/tmp` partagé MC23-P-2) ; P (copie en échec dans l'e2e) ; Q (facultatif) ; M (MC23-M-1 saut de numéros de lignes, MC23-M-3) ; S (alignement sur `STATUS.md`) ; R (aucune relance).

### LIV-20261001-1920-M, -R, -S, -L — Moment C MC22 (journal réduit, R-42)
- Revues : `revues/2026-10-01-moment-C-MC22-{M,R,S}.md` (levée) ; L : relance MC20 (`8da8c53`) relue au moment C MC21 (`…-MC21-L.md`, levée sous réserves), intégrée avec `2220019` après R-45 (« a »). Textes : `scratchpad/gen/mc24/liv/<X>.txt` de la session de coordination.
- Intégration poussée : `9f3af10` (`npm run verify` de 19:10Z à 19:19Z : 2362 tests réussis, 34 ignorés ; 95 e2e réussis, 1 ignoré ; sortie 0).
- Déclencheurs tirés de 19:20Z à 19:22Z, un seul tir chacun, `ROUTINE_RUN_STATUS_SUCCEEDED` pour les quatre, puis supprimés. Aucun incident.
- Demandes portées : M (MC22-M-1 message du refus, MC22-M-2 colonne au-delà de GS) ; R (MC22-R-1 C2 discriminant) ; S (alignement sur `STATUS.md` : UC-23, UC-39) ; L (relance MC21 et demande L-16 relues au moment C MC23). K, P, Q : relances poussées pendant MC22, relues au moment C MC23.

### LIV-20261001-1850-L — Décision du propriétaire R-45 (trois `.vsd` de libvisio acceptés)
- Objet : le propriétaire a répondu « a » à R-45 : les trois fichiers d'essai de libvisio sont acceptés tels quels (licence MPL 2.0 du projet, modèles ou gabarits Microsoft et propriétés gardés), dans les tests seulement ; `2220019` et `8da8c53` de L entrent au moment C MC22 ; MC21-L-1 (traces exactes dans la revue de licence) en priorité. Rapport `reponses/REP-20261001-1850-R-45.md`.
- Texte : `scratchpad/gen/LIV-20261001-1850-L-R45.txt` de la session de coordination.
- Déclencheur créé et tiré à 18:51Z, un seul tir, `ROUTINE_RUN_STATUS_SUCCEEDED`, puis supprimé. Aucun incident.

### LIV-20261001-1835-K à -S — Moment C MC21 (journal réduit, R-42)
- Revues : `revues/2026-10-01-moment-C-MC21-{K,O,P,M,R,L,QSNG}.md`. O, P, M, R, Q, N, G, S intégrés et levés (R : MC20-R-1 et MC19-R-1 levés ; M : MC20-M-1 et M-2 levés) ; **K non intégré** (`cdccdef`, non levée : MC21-K-1, un compte qui lit un objet ou un type d'un projet voyait en clair tous les objets liés de ce projet) ; **L en attente de R-45** (`8da8c53`, levée sous réserves, posée sur les fichiers tiers de `2220019`). Règle de masquage précisée par la coordination (ligne « Moment C MC21 » de `REGISTRE_DECISIONS.md`). Textes : `scratchpad/gen/mc23/liv/<X>.txt` de la session de coordination.
- Intégration poussée : `5a1d5a5` (`npm run verify` de 18:23Z à 18:32Z : 2358 tests réussis, 30 ignorés ; 95 e2e réussis, 1 ignoré ; sortie 0).
- Déclencheurs tirés de 18:33Z à 18:36Z, un seul tir chacun, `ROUTINE_RUN_STATUS_SUCCEEDED` pour les dix, puis supprimés. Aucun incident.
- Demandes portées : K (MC21-K-1, K-2 selon la règle de masquage ; MC21-K-3 ; mineurs) ; L (MC21-L-1 traces exactes des fichiers ; mineurs ; rien à réécrire) ; R, M, P, Q (mineurs) ; S (alignement sur `STATUS.md`) ; O, N, G (aucune relance).

### LIV-20261001-1650-K à -S — Moment C MC20 (journal réduit, R-42)
- Revues : `revues/2026-10-01-moment-C-MC20-{K,O,P,M,R,L,QSNG}.md` ; correctifs de la coordination `revues/2026-10-01-moment-C-MC20-COORD-K17.md` (levée) et `…-COORD-CSV.md` (levée sous réserves). K, O, P, M, Q, N, G, S intégrés (O, P, Q, S, N, G levés ; K, M levés sous réserves) ; **L intégré jusqu'à `b7c02c4`** : `2220019` (trois `.vsd` de libvisio, R-44) attend la question **R-45** au propriétaire (licence tirée du projet, gabarit Microsoft Visio, propriétés portant le nom d'un contributeur) ; **R non intégré** (`4964b6e`, MC20-R-1 : perte silencieuse de valeurs dans un CSV à fin vide). Coordination intégrée : `d7191dc`, `a87f272` (export `.vsdx` masqué selon les droits, K-17 close) ; `4da4aa4` (`blankTail` de la lecture CSV, à employer par R). Textes : `scratchpad/gen/mc22/liv/<X>.txt` de la session de coordination.
- Intégration poussée : `d0d6e65` (`npm run verify` de 16:37Z à 16:46Z : 2349 tests réussis, 30 ignorés ; 95 e2e réussis, 1 ignoré ; sortie 0).
- Déclencheurs tirés de 16:48Z à 16:51Z, un seul tir chacun, `ROUTINE_RUN_STATUS_SUCCEEDED` pour les dix, puis supprimés. Aucun incident.
- Demandes portées : K (MC20-K-2 `isMaskedEnd`, catalogue des droits, fiche K-16/K-17) ; R (`read.blankTail` à la place de `csvBlankTail`, essais C2b, C3 ; MC20-R-3) ; M (MC20-M-1 : lecture complète et réécriture fidèle d'une petite feuille ; MC20-M-2) ; L (MC20-L-3 limite `mpp`, revue de licence corrigée, mineurs ; `2220019` laissé en attente) ; O, P, Q (mineurs) ; S (alignement sur `STATUS.md`) ; N, G (aucune relance). Choix réversibles : MC20-M-1, MC20-K-4, appel imbriqué de l'export.

### LIV-20261001-1525-L — Décision du propriétaire R-44 (fichiers d'essai sous licence libre)
- Objet : le propriétaire a répondu « a » à R-44 (demande L-13 (1) de L) : reprise de fichiers d'essai publiés par des projets libres (MPL 2.0, par exemple libvisio et libmspub) pour prouver la lecture des `.vsd`, `.pub`, `.one` et `.mpp` binaires, après une revue de licence fichier par fichier dans `docs/formats/`, fichiers intacts avec leur mention, dans les tests seulement, jamais dans l'installateur, aucune donnée réelle. Consigné : `reponses/REP-20261001-1525-R-44.md`, `REGISTRE_DECISIONS.md` (section R-44), `QUESTIONS.md`, `STATUS.md` (UC-23) ; poussé `03fab63`.
- Texte : `scratchpad/gen/LIV-20261001-1525-L-R44.txt` de la session de coordination.
- Mécanisme : déclencheur `trig_01YRSzDf4rdDNKJJfUmNaecx` vers la session de L, créé puis tiré à 15:26:34Z, `ROUTINE_RUN_STATUS_SUCCEEDED`, puis supprimé.
- Résultat : livrée.

### LIV-20261009-2345-COORD — Mission suppression des défauts (vague MC118–MC122, première moitié intégrée)

- Objet : mission « supprimer les défauts et limites restantes » du propriétaire — pièce jointe absente à l'écran, interface des comptes à portée partielle, copies partielles (pièces + historique), envoi de pièces jointes en mémoire, délai de grâce du balayage au point, audit complet de STATUS, TODO/FIXME, validations humaines réduites.
- Intégrés sur `devin/preparation-locale` :
  - **MC119 (U)** fusion `e587b64f` — écran du compte à portée partielle (bandeau copie en lecture seule, aucune écriture rendue, champs neutres, historique local distingué + récupération auprès du point, e2e réel deux postes + point). Adaptations coordination : marqueur `copy` (`34eedc40`), note « Mon travail » + essai (`4b5be44b`), fixture `copies-lecture` alignée (CH-50).
  - **MC120 (C)** fusion `859f5bb7` + dédoublonnage `6e57b5bf` — `Attachment.file` relevé par `lstatSync` (disponible/modifié/manquant/inaccessible, jamais suivi ni stocké), `meetings.restoreAttachmentFile` (jamais d'écrasement, non captée), UI « Fichier indisponible » + « Rétablir »/« Réessayer », copies invitées : métadonnées + « Récupérer » (consommation défensive de `sync.fetchContent`/`fetchCopyAttachment` en attente de MC118b).
  - **MC121 (G)** fusion `fb8a8e69` — `check-captures.mjs` rejoué : 10/10 captures PASS ; `CAPTURES_A_RELIRE.md`, `VERIFICATION_DEUX_PC.md` (13 étapes, HTTPS + épinglage obligatoire), `VERIFICATION_WINDOWS_CHECKLIST.md`. Constat produit : invitation à une réunion sans écran dédié (contournement console documenté).
  - **MC122 (coordination)** — cinq exports migrés vers l'aide commune R-41 (destination + confirmation d'écrasement, `CONFLICT` sinon, `replaced` tracé) ; clause EC-51 de l'audit STATUS résolue.
  - **MC118a (K)** fusion `80944fcd` — balayage des contenus orphelins en durée réelle (`af6975a8` : marques horodatées v2, 168 h, `POS_SYNC_SWEEP_GRACE_HOURS`, horloge reculée, migration, passage horaire) ; transport en flux + magasin du point v2 (`26d65ba5` : `bodyStream`/`sink`, PUT temporaire haché 413/400, octets en fichiers par empreinte hors de l'espace et des sauvegardes, migration v1 reprenable ; mémoire ~10–68 Mio à 99 Mio contre ~400 Mio avant).
  - **Correctif coordination `5179b491`** — trou de confidentialité de l'état initial du point : `snapshot()` réduit désormais à la portée réelle du compte même sans `?reduced=1` ; essais réécrits (`sync-etat-reduit`, `sync-join-reduit` « ancien point » en administrateur).
- Vérifications sur l'assemblage : typecheck 0 erreur ; 85/85 essais des 12 fichiers balayage/flux/copies/réalignement/jonction/magasin ; 6/6 essais réduction ; 10/10 captures ; contrôle chevauchements 0 bloquant (CH-51 : reliquat `devin/k-limites` documenté, contenu identique à `k-v2`, à retirer en fin de mission).
- **MC118b intégré** (`e5185ee4` + `dd7cd790`, fusion ort sans conflit) — `partial-v2` : clé `state` des éléments en copie servie aux seuls nœuds annonçant la capacité (forme L5-3 conservée sinon) ; `GET /v1/history` au point filtré par compte + `sync.remoteHistory` au poste (`unavailable` pour point ancien/injoignable — jamais d'historique fabriqué) ; `sync.fetchContent` (contenu à la demande en flux, taille+empreinte vérifiées, `present`/`fetched`) ; `sync.fetchCopyAttachment` (pièce **listée** d'une copie de réunion détenue → cache `files/.copies`, titulaire M109-1b `FORBIDDEN`, segments `safeCacheSegment`, purge au retrait/renommage, hors ligne sert le cache) ; prise en charge par la coordination après l'inactivité de l'agent `48bca143` (patch résiduel consolidé : garde du titulaire, segments sûrs — dont deux défauts réels corrigés) ; typecheck + 119/119 essais d'intégration du périmètre verts sur l'assemblage.
- Reste réellement ouvert : partage des enregistrements R-35 sans écran ; écran d'invitation à une réunion ; recette à deux postes réels sous Windows ; relecture humaine des captures.
- Audits exploités : STATUS clauses 1–105 (40 résolus/14 ouverts) et 106+ (38 résolus/3 remplacés/21 ouverts/9 humains) ; marqueurs TODO/FIXME : 0 bug confirmé, 1 trou de confidentialité corrigé (`5179b491`).
- **Consolidation MC118b livrée par l’agent K** (`627f439c`, fusion `9b9fab25`) — documentation : CONTRACTS §9.8 (lectures à la demande, règle du titulaire, `partial-v2`, `GET /v1/history`, cache `.copies`) et journal de la fiche K ; essais renforcés : plafond de 500 événements appliqué **après** le filtre d’autorisation (pagination `beforeSeq`, 200 autorisés servis derrière 400 masqués), schéma strict refusant un champ imprévu, `FORBIDDEN` du non-titulaire pour `sync.remoteHistory` ; conflit de fusion résolu sur le seul commentaire du plafond 46 → 49 (`tests/unit/access.test.ts`).
- **Régression trouvée par le verify et corrigée (`f27250af`)** — depuis MC119 (`e587b64f`), l’onglet « Propositions » d’un projet réel n’apparaissait plus : la requête conditionnée par `detail.data` n’avait pour dépendance que `detail.data?.project.copy`, indéfini pour un projet réel, donc jamais relancée après l’arrivée du détail (détecté par l’échec reproductible de `tests/e2e/proposals.spec.ts`). Dépendance corrigée sur `detail.data` ; revue du motif dans la livraison : seul ce site était défectueux.
- **Verify de fin de vague sur l’assemblage** — typecheck : 0 erreur ; `lint:boundaries` et `lint:overlaps` : conformes ; e2e : **110 réussis / 1 ignoré / 0 échec** ; vitest complet : **3166 réussis / 72 ignorés / 1 échec de mesure** (322 fichiers verts, 5 ignorés) — `sync-flux-memoire` borne `arrayBuffers` dépassée sous charge parallèle seulement (97,5 Mio mesurés, 53,2 Mio en isolation pour ~99 Mio transmis : intermittent documenté ; 1 borne de catalogue corrigée `ffe0d7e0` plus tôt). Sauts de plateforme documentés : 5 essais HTTPS réels d’épinglage ignorés sous Windows par garde de test (`process.platform === 'win32'`).
- **Écran d'invitation à une réunion (COORD CH-53, `7d31b2b`, fusion `feed562b`)** — reste MC121 levé : composant `Participants` partagé (préparation + tenue), sélecteur de compte en espace d'équipe (badge « Membre », retrait d'invitation), nom libre seul hors équipe ; e2e `meetings-invite` 2/2, réunions 4/4, unit/intégration 22/22 ; recette deux-PC mise à jour (écran, plus de console). Registre : CH-54 (signe attendu du reliquat `k-limites` — conflit de fusion à blanc sur sa fiche divergée, jamais destinée à l'intégration ; retrait prévu en fin de mission, confirmation utilisateur requise). Mécanisme de relance automatique consigné (`58344b65` : hook Stop, file d'attente, coupe-circuit).
- **Écrans du partage de transcriptions (R-35, COORD CH-55, `6ffe62a4`, fusion `1d1f9df4`)** — section « Partage entre postes » (autorisation par portées, demandes, partages, copies reçues + lecture) et bloc de partage dans la fiche de l'enregistrement (aperçu, conservation portée, publication, demande d'autorisation, arrêts/suppressions) ; hors équipe : mention seule. e2e 2/2, unit-web 8/8, intégration périmètre 123/123 ; limite e2e documentée (pas de transcription sans coffre — publication prouvée par l'intégration bout à bout). Registre : CH-55 (adaptation coordination sur la zone écrans de M, close par R-32 ; contrat et backend de M inchangés) ; CH-54 résolu — reliquat `devin/k-limites` retiré (`b79794d1`, contenu identique à `devin/k-v2`).


## Corrections après audit indépendant — 2026-10-12

Demande explicite du propriétaire : résoudre les anomalies de l’audit du candidat `6d2fb072`. Branche locale de coordination `codex/corrections-audit-2026-10-12`, aucune publication. Lots actifs DATA (ARCH-001 à 004), IDENTITE (SEC-001, UX-004) et AUDIO (QA-003, SEC-002/003), fiches `CORR-*.md` et transferts inscrits au registre. Revue indépendante de lancement : aucun chevauchement trouvé. Les tests et preuves d’intégration restent à produire ; aucune anomalie n’est déclarée corrigée à ce stade. L’audit original demeure immuable.

## 2026-10-12 — CORR-FORMATS, poursuite FONC-002 Publisher

Consigne COORD : import texte PUB par convertisseur existant vers ODG, original conservé, réutilisation du
lecteur ODG et écriture atomique. Clone isolé `codex/corrections-pub`, base `3fd6bc87`, sans modifier l’assemblage
en vérification. Aucun nouveau contrat ni dépendance. Périmètre déjà attribué : modules documents, core/formats,
tests formats-pub, fixtures/formats et docs/formats ; annexe à CORR-FORMATS. Corpus fictif ou dérivé expurgé
avec licence, provenance et réouverture réelle ; absence de convertisseur ou sortie invalide = refus sans écriture.
Revue indépendante A/B demandée à corrections_review avant réalisation et C avant intégration.

### LIV-20261012-CORR-FLUX — Attribution de la correction 413

Constat d’intégration QA-004 : la fixture ne termine parfois pas son dernier morceau
après une réponse anticipée. QA corrige son producteur sans augmenter le délai.
Indépendamment, COORD reprend la sous-fonction de retrait du temporaire de contenu
dans `sync-server/server.ts` : un client volontairement inachevé ne doit pas garder
128 Mio de temporaire après 413. Adaptation annoncée à K, qui reste responsable du fichier ; registre aligné ;
revue A/B indépendante demandée avant code, puis témoin rouge/vert par QA.

### LIV-20261012-ADAPTATEURS-AB — Découpage de la suite FONC-002

DATA : import Access, service et écran transférés de FORMATS, passerelle Java 21
Jackcess 5.0.3 Apache-2.0. M : agenda local entrant réutilisant le moteur tableur,
avec les décisions conservatrices de sa fiche. COORD : contrats, lanceur unique
extrait de converter.ts, préparation/licences/paquet. Les fichiers et responsabilités
sont consignés avant code et transmis à chaque session. Aucun lecteur ONE ou ODB
n’est encore attribué au produit. Windows indisponible selon réponse propriétaire.
La revue A/B indépendante doit confirmer le lancement ; prototypes existants et
preuves Linux ne valent pas intégration complète.

Revue A/B indépendante favorable aux chemins COORD/M et produit DATA ; les trois
tests Access neufs sont cédés explicitement par R dans sa fiche. Contrats livrés
avant consommateurs : source Access typée/capacité, union d’agenda rétrocompatible.
Le typage global attend leurs gestionnaires et l’adaptation des consommateurs M ;
aucune intégration finale ni case de format couverte ne découle du contrat seul.

2026-10-12 — COORD reprend temporairement la sélection des modèles convertis
(`src/core/formats/matrix.ts`, test matrice existant), annonce dans CORR-FORMATS.
PUB reste pièce importable avec aperçu ; aucune génération de modèle PUB promise.

### LIV-20261013-ODB-AB — Proposition de tranche ODB Linux

Périmètre exact dans CORR-ODB ; propriétaire ODB pour lecteur/enveloppe/passerelle/recettes.
COORD garde contrats et intégration après levée NULL Access. Sous-tâches COORD
annoncées : extraction pure par la session DATA, plan Linux par la session IDENTITE.
Pas de code avant revue A/B, pas de réécriture ZIP/XML/SQL ni second runner.

### LIV-20261013-MOMENT-C-CORRECTIONS-1

Avance locale C 79c48dd9 → a5d86b80, sans publication, après verify6 complet
(exit0, 3 877 métier +132 Electron, 34+2 ignorés) et revue indépendante favorable.
Contrôle complet dans dépôt temporaire avec les vraies références des cinq clones,
128 constats classés (106 historiques,22 transferts), aucune référence factice.
Preuves externes : revue-moment-c-verify6.md, review-verify6-overlaps-complet.json,
review-verify6-constats-classes.json, assemblage-verify-6.log/json.
README et STATUS reflètent la portée Linux vérifiée. Nouveaux adaptateurs et Windows
restent hors de cette intégration ; ni diffusion ni validation globale des 42 UC.

13 octobre 2026 — COORD déclare la case Access import F2 dans son fichier
core/imports/formats.ts après livraison DATA et levée indépendante NULL
(49 tests contre-exécutés), sur preuve existante formats:accdb:import.
La déclaration et la matrice restent conditionnelles au composant réel ;
aucune recette Windows ou prise en charge des types non représentables déduite.


### LIV-20261013-MOMENT-C-CORRECTIONS-2

Avance locale C ce6d85ba → `88be880139e00040fb6d4a03df0687ceca4c43d8`, sans publication, après qualification composée
(4141 tests backend et 136 parcours Electron réussis ; 34 et 2 ignorés) et contre-revue C indépendante favorable.
309 signaux du contrôle complet classés sur les vraies références de branches,
aucun nouveau chevauchement réel, résultats automatiques rouges conservés.
Access et ICS entrant intégrés ; ODB partiel F2 Linux, runtime externe/confinement
obligatoires. Paquet Linux construit/inspecté et vrai binaire éprouvé pour
Access/ODB, annulation et persistance. Preuves externes : assemblage-verify-9,
revue-moment-c-qualification-composee, review-csv-final-constats-classes, paquet-linux-csv-unique-*.
ONE, XLSB export et qualification Windows demeurent précisément documentés.
Ces résultats ne valent ni diffusion ni validation des 42 UC.

## LIV-20261013-FONC — qualification composée Linux

ONE F1 Linux et XLSB F2 partiels intégrés ; rapports et preuves dans RAPPORT_RESOLUTION_FONC.md. Backend 4 289 PASS/35 SKIP, Electron 138 PASS/2 SKIP composés après correction de l’ancienne attente ONE et identité exacte des dix bundles distribués. Les verify rouges restent conservés. FONC-002 partielle, FONC-004 ouverte : coût Windows en attente, dix opérations natives non instrumentées, aucune activation Windows. ODB/MPP conservés partiels.

### LIV-20261013-ONE-WINDOWS-A-B

COORD propose relance ONE-ENGINE WindowsCLI, P6septchemins annoncés dans fiche.
Même propriétaireFORMATS ; compte/JobN, workflowCOORD, XLSBFORMATS distincts.
Pas de nouvelle adoptionAspose ; aucune qualification ni activation anticipée.

### LIV-20261023-STU-SAV-PIL-SEC

Zones de STU, SAV et PIL inscrites au registre ; réponses aux demandes de STU, SAV, PIL et SEC : `docs/coordination/reponses/REP-20261023-STU-SAV-PIL-SEC.md`.
Fiches fusionnées sans code (STU `5a5bc87d`, SAV `0bdaabbd`, PIL `195e2db8`) ; fiche SEC `1bb0a3e9` copiée seule (commit PAUSE sur sa branche).
Transfert à SAV de `features/backup/**` (U) et de `backup/{archive,index}.ts` (DATA) : CH-110 « accepté ». Preuve : `npm run lint:overlaps` code 0 ;
contrôles ciblés STU, SAV, PIL, SEC sans bloquant (vérification incomplète : branches `codex/*` absentes). Consigne à transmettre à chaque session par la coordination.

2026-11-01 — **Annonce d'ORCH (P-6) à COORD : passages accordés à F3B-PRET-CONFIRMATION** (D-63, suite de F3, D-87/D-91) pour `src/backend/modules/types.ts`, `src/renderer/shell/WorkspaceLayout.tsx` (montage du bandeau seulement), `docs/CONTRACTS.md` (lignes neuves seulement) et `docs/ergonomie/GLOSSAIRE.md` (section « proposé »), uniquement ce que la fiche `docs/chantiers/F3B-PRET-CONFIRMATION.md` écrit. Annonces écrites aux journaux de U, PIL, STU, DATA, SEC, IDENTITE, CF, UC08, AP et F1B ; `check-overlaps` : 0 bloquant.

2026-11-01 — **Annonce d'ORCH (P-6) à COORD : passages accordés à TL3B-EXPORT-CHOIX** (D-63, D-87 (6), D-92) pour `view-actions.tsx` et `src/backend/modules/types.ts` (le choix à l'export seulement), uniquement ce que la fiche `docs/chantiers/TL3B-EXPORT-CHOIX.md` écrit. Annonces écrites aux journaux de FORMATS, SD, K, U, S, STU et M1 ; `check-overlaps` : 0 bloquant.

2026-11-01 — **Annonce d'ORCH (P-6) à COORD : passages accordés à F1B-SIGNATURE-FICHIER** (D-63, D-87 (4), D-88, D-94) pour `src/backend/modules/backup/audit.ts` (une ligne de sujet), `src/core/contracts/api/core.ts` (`HISTORY_KINDS`, une entrée) et `scripts/check-boundaries.mjs` (entrées nominatives seulement, aucune attendue), uniquement ce que la fiche `docs/chantiers/F1B-SIGNATURE-FICHIER.md` écrit. Annonces écrites aux journaux de U, R, K, IDENTITE, SD, AP, SEC, CF, STU et S ; `check-overlaps` : 0 bloquant.

2026-11-01 — **Annonce d'ORCH (P-6) à COORD : passages accordés à TL3C-EXPORT-VUES** (D-63, D-94 (4)) pour `src/renderer/features/projects/views/view-actions.tsx`, `src/renderer/features/types.ts` et le fichier neuf `src/renderer/features/projects/views/export-scope-publisher.tsx`, uniquement ce que la fiche `docs/chantiers/TL3C-EXPORT-VUES.md` écrit. Annonces écrites aux journaux de FORMATS, SD, U, S, STU et M1 ; `check-overlaps` : 0 bloquant.

2026-11-01 — **Annonce d'ORCH (P-6) à COORD : passages accordés à T5-COPIER-MODELES** (D-63, D-100, lot T5a) pour `docs/CONTRACTS.md` et `tests/unit/migrations-frozen.test.ts` (lignes neuves seulement), `src/core/contracts/api/boards.ts` et `labels.ts` (un seul responsable à la fois : T5, puis T6) et `ItemEditor.tsx`, uniquement ce que la fiche `docs/chantiers/T5-COPIER-MODELES.md` écrit. Annonces écrites aux journaux de U, K, IDENTITE, SD, AP, SEC, S et STU ; T5 est inscrite à son rang dans la table « ordre de passage » du registre ; `check-overlaps` : 0 bloquant.

2026-11-02 — **Annonce d'ORCH (P-6) à COORD : passages accordés à T5-COPIER-MODELES, lot T5b** (D-63, D-100) pour `docs/CONTRACTS.md` et `tests/unit/migrations-frozen.test.ts` (lignes neuves seulement : migration `boards.0008_card_templates`), `src/core/contracts/api/boards.ts` (un seul responsable à la fois), uniquement ce que la fiche `docs/chantiers/T5-COPIER-MODELES.md` écrit. Annonces écrites aux journaux de U, K, IDENTITE, SD, AP, SEC, S et STU ; `check-overlaps` : 0 bloquant.

2026-11-02 — **Annonce d'ORCH (P-6) à COORD : passages accordés à T6-COLONNES, lot T6a** (D-63, D-100) pour `KanbanView.tsx`, `src/core/contracts/api/boards.ts` (aucune méthode neuve au lot T6a : un seul responsable de contrat à la fois, T5 est close) et `tests/integration/f3b-garde-inventaire.test.ts` (lots T6b et T6c seulement), uniquement ce que la fiche écrit. Annonces écrites aux journaux de U, K, IDENTITE, SD, AP, SEC, S et STU ; `check-overlaps` : voir D-105.

2026-11-02 — **Annonce d'ORCH (P-6) à COORD : passages accordés à T7-LISTES-A-COCHER (lot T7c), T8-VUES et T9-PROJETS-FAVORIS-COPIE (lot T9a)** (D-63, D-109) pour `KanbanView.tsx`, `docs/CONTRACTS.md`, `src/core/contracts/api/boards.ts` et `src/backend/modules/registry.ts` (un seul responsable de contrat à la fois), uniquement ce que les fiches écrivent. Annonces écrites aux journaux de U, K, IDENTITE, SD, AP, SEC, S et STU ; `check-overlaps` : voir D-109.

2026-11-02 — **Annonce d'ORCH (P-6) à COORD : passages accordés à T10-RECHERCHE-GLOBALE, lots T10a et T10b** (D-63, D-111) pour `docs/CONTRACTS.md`, `src/backend/modules/registry.ts`, `src/core/contracts/api/index.ts` (module neuf, un seul responsable de contrat à la fois), uniquement ce que la fiche écrit. Annonces écrites aux journaux de U, K, IDENTITE, SD, AP, SEC, S, STU.

2026-11-02 — **Annonces d'ORCH (P-6) à COORD** : CORR-UI-PORTEE (D-114 ; aucun fichier de COORD) ; **T7-LISTES-A-COCHER lots T7a puis T7b** (D-115) pour `docs/CONTRACTS.md`, `src/core/contracts/api/checklists.ts` (un seul responsable de contrat à la fois), `tests/integration/f3b-garde-inventaire.test.ts` (entrées neuves `checklist.*`), le moteur de copie de T5 (`card-copy-run.ts`, `kanban-card-copy-messages.ts`, `kanban-template-messages.ts`, chantier clos) et les essais `t5-*` que la fiche cite, uniquement ce que la fiche écrit.

2026-11-02 — **Annonce d'ORCH (P-6) à COORD : passage accordé à CORR-COURSE-COMPTE** (D-116) pour `src/renderer/api/client.ts` (appel avec compte épinglé), uniquement ce que la fiche écrit.

2026-11-02 — **Annonce d'ORCH (P-6) à COORD : passages accordés à T11-AUTOMATISATION-1, lot T11a** (D-119) pour `src/backend/modules/registry.ts`, `src/core/contracts/api/index.ts`, `docs/CONTRACTS.md` (module neuf, un seul responsable de contrat à la fois), `tests/integration/f3b-garde-inventaire.test.ts` et le module du fichier du projet que la fiche liste ; **T10c** n'ajoute aucune méthode. Uniquement ce que les fiches écrivent.

2026-11-03 — **Annonce d'ORCH (P-6) à COORD : passages accordés à T11 (lots T11b, T11c) et à T9 (lot T9b)** (D-123) pour `src/backend/modules/registry.ts`, `src/core/contracts/api/index.ts`, `docs/CONTRACTS.md` (module neuf des modèles de tableau pour T9b ; un seul responsable de contrat à la fois par fichier de contrat), `tests/integration/f3b-garde-inventaire.test.ts`, uniquement ce que les fiches écrivent.

2026-11-03 — **Annonces d'ORCH (P-6) à COORD** (D-127) : T12 (lots T12a, T12b), T9c, rappels des cases de T7 pour `src/backend/modules/registry.ts`, `src/core/contracts/api/index.ts`, `docs/CONTRACTS.md` (un seul responsable par fichier de contrat), `tests/integration/f3b-garde-inventaire.test.ts` ; CORR-PROJETFILE-LISTES pour `src/backend/modules/projectfile/verify.ts` seulement (F1A, F1B clos). Uniquement ce que les fiches écrivent.

2026-11-03 — **Annonce d'ORCH (P-6) à COORD : passage accordé à F3C-MESSAGE-INCONNU** (D-129) pour `src/core/contracts/api/projectfile.ts` (uniquement le champ neutre du résultat des messages de fin de prêt).

2026-11-03 — **Annonce d'ORCH (P-6) à COORD : passage accordé à T12-AUTOMATISATION-2, lot T12c** (D-131) pour `docs/CONTRACTS.md`, le contrat des règles et `tests/integration/f3b-garde-inventaire.test.ts`, uniquement ce que la fiche écrit.

2026-11-03 — **Annonce d'ORCH (P-6) : passage accordé à F3D-RETOUR-LECTURE-SEULE** (D-137 ; copie rendue en lecture seule, D-132 (4), D-136) pour `src/core/contracts/entities.ts` (champ facultatif de `Project`), `src/backend/modules/types.ts` (fonction facultative), `src/backend/workspace/session.ts` et `manager.ts` (branchement, comme `lentWriteGate`), `src/backend/modules/core/handlers.ts` (signal de `projectsList`/`projectDetail`), `src/backend/modules/core/project-migration.ts` (garde de lecture seule), `src/core/contracts/project-file.ts` et `src/core/contracts/api/projectfile.ts` (raisons neuves, commentaire) ; F3D en est le seul responsable pendant le lot. Uniquement ce que la fiche écrit.

2026-11-04 — **Annonce d'ORCH (P-6) à COORD** (D-140) : passage accordé à CORR-MIGRATIONS-FIGEES pour `tests/unit/migrations-frozen.test.ts` (essai de complétude et entrées manquantes, aucune migration modifiée). « Uniquement » ce que la fiche écrit. Rappel : CAL-b ajoutera plus tard une migration à ce même fichier : il passe après CORR-MIGRATIONS-FIGEES.

2026-11-04 — **Annonce d'ORCH (P-6) : passage accordé à CAL-JOURS-DE-TRAVAIL, lot CAL-b** (D-142 ; contrat, stockage et droits des jours de travail) pour `src/core/contracts/api/index.ts` et `src/backend/modules/registry.ts` (une entrée chacun), `src/core/access/catalog.ts` (lignes `workcal.*`), `tests/unit/migrations-frozen.test.ts` (entrée `workcal.0001_init`), `scripts/check-boundaries.mjs` (exception nominative de `workcal/read.ts` si nécessaire), `docs/CONTRACTS.md` (une ligne), et le crochet neuf `src/renderer/api/workcal.ts` ; CAL-b est le seul responsable du contrat `workcal`. « Uniquement » ce que la fiche écrit.

2026-11-04 — **Annonces d'ORCH (P-6) à COORD** (D-144) : SM-05-STUDIO-JOURNAL-TECHNIQUE pour `src/backend/api/dispatcher.ts` (ligne de journal technique à la traduction en INTERNAL), `src/main/main.ts`, `src/main/shell-handlers.ts`, `src/preload/preload.ts` (export du fichier, si un canal est nécessaire), `src/core/contracts/api/index.ts`, `src/backend/modules/registry.ts`, `src/core/access/catalog.ts` (une entrée chacun si une méthode d'API est nécessaire ; CAL-b y ajoute aussi : ajouts seuls) ; MAJ-DEPENDANCES-SECURITE pour `package.json`, `package-lock.json` (versions des paquets corrigés, même majeure) et `docs/DEPENDENCIES.md`. « Uniquement » ce que les fiches écrivent.

2026-11-04 — **Annonce d'ORCH (P-6) à COORD** (D-148) : SM-04-STUDIO-GARDE-ENTREE tient la file `core/**` (`src/backend/modules/core/methods.ts` : barre de publication et gardes d'entrée) et touche `src/backend/modules/studio/packs.ts`, `src/core/studio/pack.ts`, `src/core/domain/conditions.ts` (`valueOf`/`filled`), `src/core/domain/method-validation.ts` (bornes, clés réservées), `src/backend/modules/projectfile/verify.ts` (avertissement du relais) ; « uniquement » ce que la fiche écrit.

2026-11-04 — **Annonce d'ORCH (P-6) : passage accordé à CAL-JOURS-DE-TRAVAIL, lot CAL-c** (D-150 ; jours de chaque personne) pour `src/core/access/catalog.ts` (lignes `workcal.*`), `src/core/contracts/api/core.ts` (`HISTORY_KINDS` : genre neuf), `tests/integration/f3b-garde-inventaire.test.ts`, `tests/integration/tl2-historique-api.test.ts`, `tests/unit/migrations-frozen.test.ts` ; « uniquement » ce que la fiche écrit.

2026-11-04 — **Annonces d'ORCH (P-6) à COORD** (D-152) : SM-08-STUDIO-CONFIDENTIALITE pour `src/backend/modules/access/service.ts` (filtres de résultat des contrôles et de « Utilisée par », note de limite) et `src/core/domain/phases.ts` (texte `detail` partiel) ; DOC-STATUS-2026-11 pour `docs/STATUS.md`. « Uniquement » ce que les fiches écrivent.

2026-11-04 — **Annonces d'ORCH (P-6)** (D-154) : SM-09-STUDIO-FRISE-ETAPES pour `src/renderer/features/studio/DraftEditor.tsx` (file : SM-09 en premier), `ViewsPhasesEditor.tsx`, `studio.css`, `studio-guided.css`, `mots-methodes.ts` (ajouts), `labels.ts`, `src/core/studio/editing.ts` (clé neuve, citations d'une étape ; COORD), les specs e2e du Studio (chemin vers un onglet seulement) et `docs/guide/03-methodes-studio.md` (section « Frise des étapes » ; S) ; SM-37-STUDIO-ETUDE-PROGRAMME : un document neuf sous `docs/studio/references/`. « Uniquement » ce que les fiches écrivent.

2026-11-04 — **Annonce d'ORCH (P-6), changements faits à l'intégration de SM-04** (D-156) : `src/core/studio/editing.ts` (`uniqueKey`, `uniqueFieldKey` : clés refusées par la garde exclues ; fichier attribué à SM-09, prévenu dans sa fiche), `src/core/packs/remap.ts` (`freeKey` ; COORD, G clos), `src/backend/modules/extensions/service.ts` (borne d'export contrôlée avant tout export ; N clos), `src/backend/modules/projectfile/verify.ts` (ligne `METHOD_TO_VERIFY` ; F1A, F1B clos) et sept essais d'avant SM-04 (`methods`, `stu-depart`, `studio`, `extensions`, `sm04-relais`).

2026-11-05 — **Annonce d'ORCH (P-6), changements faits à l'intégration du groupe D-157** : `src/backend/modules/access/service.ts` (recompte « Utilisée par » idempotent, `projects.get` et `studio.importPack` recomptés, texte d'une décision gardé pour qui lit tout le projet ; file SM-08, close), `src/backend/modules/backup/anonymize.ts` (variante de casse d'un nom de compte : pseudonyme propre ; SAV), `src/backend/modules/workcal/service.ts` et `src/renderer/features/workdays/{MyWorkDaysPage.tsx,people-workdays-messages.ts}` (CAL), `docs/STATUS.md`, `docs/CONTRACTS.md` (ligne CAL-c) ; essais neufs `sm08-integration`, `cal-c-integration` (vitest et e2e).

2026-11-05 — **Annonces d'ORCH (P-6)** (D-158) : CAL-JOURS-DE-TRAVAIL, lot CAL-d, pour les fichiers de T12 (clos) `automation-rules.ts` (`daysUntil`, `dueMatches`), `rules/service.ts` (`claimFired`), `automation-rule-text.ts`, `kanban-rules-messages.ts`, `rules-due.ts`, `rules-due-messages.ts`, `use-due-rules.ts`, les essais `t12-echeances-*` (assertions rendues fausses), `scripts/check-boundaries.mjs` (une exception), `features/registry.ts` et `core/ui/templates.ts` (si rubrique neuve), guide 04 et 13 ; SM-07-STUDIO-LECTURE-SANS-ECRITURE pour `core/phases.ts`, `core/methods.ts` (file `core/**`), `portfolio/service.ts` (lignes d'étapes), `access/service.ts` (uniquement `readableProjectCount`) ; ORCH change `access/service.ts` (`check()`) et `core/access/catalog.ts` (`callerChecked`) pour la Demande 24 de CAL-c. « Uniquement » ce que les fiches écrivent.

2026-11-05 — **Annonce d'ORCH (P-6), changement intégré** (D-159) : `src/core/access/catalog.ts` (drapeau `callerChecked` sur `workcal.get`, `workcal.setPerson` ; K, COORD), `src/backend/modules/access/service.ts` (`check()` ; SM-07 n'y change que `readableProjectCount`), `src/backend/modules/workcal/index.ts` (CAL), essai `cal-personnes-relance1`.

2026-11-05 — **Annonce d'ORCH (P-6), changements faits à l'intégration du groupe D-160** : `src/core/contracts/api/rules.ts` (`RuleRecord.createdAt` ; T12 clos, COORD), `src/backend/modules/rules/service.ts` (`toRule`, `create` sous `atInstant`, `ruleDayOf`), `src/core/domain/automation-rules.ts` (`dueMatches` hors plage, `ruleDayOf`), `src/renderer/features/projects/views/{rules-due,kanban-rules-messages}.ts`, `src/backend/modules/core/{phases,project-migration}.ts` (instant d'entrée à la migration ; file `core/**`, SM-07 clos), `src/renderer/features/projects/MigrationPanel.tsx` (`targetInUseOf`), `docs/STATUS.md`, `docs/CONTRACTS.md` ; essais `cal-d-integration`, `sm07-integration` (intégration et unit-web), `t12-echeances-textes`, `t12-echeances-ecrans`, `t12-regles-ecrans`.

2026-11-05 — **Annonces d'ORCH (P-6)** (D-161) : SM-10-STUDIO-PROBLEMES-PUBLICATION pour `src/renderer/features/studio/DraftEditor.tsx` (file : SM-10 après SM-09), `paths.ts`, `SimulationPanel.tsx`, `StudioPage.tsx` (« Retour aux méthodes »), `studio.css`, `step-messages.ts` et `mots-methodes.ts` (ajouts), `src/main/main.ts` (fermeture de la fenêtre principale), `src/preload/preload.ts` (un canal de fermeture, rien d'autre), `src/renderer/components/leave-guard.ts` (écoute de la fermeture), les specs du bouton de publication (textes rendus faux seulement) et `docs/guide/03-methodes-studio.md` (section « Vérifier et publier » ; S). « Uniquement » ce que la fiche écrit.

2026-11-05 — **Annonces d'ORCH (P-6)** (D-162) : CAL-JOURS-DE-TRAVAIL, lot CAL-e, pour `src/core/reminders/{compute,board-cards}.ts` et `src/renderer/features/reminders/{reminders-model,data,board-cards-model}.ts` (A4 et TL1B clos ; COORD), `src/renderer/shell/board-reminder.ts` (uniquement le compte des jours ; U), `src/core/communications/context.ts` et `src/renderer/features/communications/data.ts` (uniquement les nombres de jours ; COORD), les essais A4, TL1B et communications (assertions rendues fausses seulement) et un fichier du guide (S). « Uniquement » ce que la fiche écrit.

2026-11-05 — **Annonce d'ORCH (P-6), changements faits à l'intégration de CAL-e** (D-163) : `src/backend/modules/core/methods.ts` (`publish` : `PUBLISH_REFUSED` au journal technique à chaque refus hors rejeu, Demande D-2 de SM-10 ; file `core/**`), `src/renderer/features/reminders/ReminderCenter.tsx` (phrase des jours de travail ; A4 clos, COORD), `docs/guide/04-projets-vues.md` et `docs/guide/13-comptes-equipe.md` (S), `docs/STATUS.md`, `docs/CONTRACTS.md` ; essais `sm10-integration`, `cal-e-integration`, `a4-rappels-calcul`, `communications` (unitaire et e2e), `cal-rappels-jours` (déplacé dans `tests/unit-web`), `t12-echeances` (e2e de T12 et CAL-d : la disposition se mesure à la position et à la largeur des colonnes, plus à la hauteur des cartes).

2026-11-05 — **Annonces d'ORCH (P-6)** (D-164) : CAL-JOURS-DE-TRAVAIL, lot CAL-f, pour `src/core/domain/{automation-steps,automation-repeat}.ts`, `src/renderer/features/projects/views/{automation-run,automation-open,use-automations,use-open-repeats,automation-messages,automation-repeat-messages}.ts`, `ButtonEditorDialog.tsx`, `AutomationRepeatsPanel.tsx`, `AutomationsDialog.tsx` (`PreviewDialog`), `AutomationOpenBanner.tsx`, `CardAutomations.tsx` (uniquement libellés, notes et phrases de résultat ; T11 clos, COORD), les essais T11 relevés (assertions rendues fausses seulement), la phrase de transition des écrans des jours de travail et deux fichiers du guide (S) ; lot CAL-r, pour `src/core/domain/{workdays,workcal-resolve}.ts` et leurs essais (ce chantier). « Uniquement » ce que la fiche écrit.

2026-11-05 — **Annonce d'ORCH (P-6), changements faits à l'intégration de CAL-r** (D-166) : `src/core/domain/workdays.ts` (début réel d'une période), commentaires de `src/backend/modules/workcal/read.ts`, `src/core/contracts/api/workcal.ts` (`WorkcalPerson.rhythm`, Demande R1), `src/renderer/features/projects/views/rules-due.ts` et `src/renderer/features/reminders/data.ts` (ce chantier), `docs/guide/04-projets-vues.md` et `docs/guide/13-comptes-equipe.md` (phrases de limite ; S), `docs/STATUS.md`, `docs/CONTRACTS.md` ; essai `cal-r-integration`.

2026-11-08 — **Annonces d'ORCH (P-6)** (D-170) : CAL-JOURS-DE-TRAVAIL, lot CAL-g, pour le noyau de la charge (`src/core/finance/workload.ts`, COORD ; `src/core/portfolio/workload.ts`, R), les contrats (champs facultatifs), les services finance et portefeuille (R, SEC), `src/backend/modules/access/service.ts` (charge seulement ; IDENTITE, K, PIL, file UC08), `scripts/check-boundaries.mjs` (trois exceptions vers `workcal/read.ts` ; COORD), les écrans de charge (U, PIL), les essais relevés et deux sections du guide (S). « Uniquement » ce que la fiche écrit.

2026-11-08 — **Annonce d'ORCH (P-6), changements faits à l'intégration de SM-10 et CAL-f** (D-171) : `src/renderer/features/studio/focus.ts` (`focusFirst` : jamais un bouton destructeur ; SM-10 clos), essai e2e neuf dans `tests/e2e/sm10-problemes-publication.spec.ts`, `docs/guide/03-methodes-studio.md` (phrase « aucune erreur bloquante » située ; S), fiches SM-10 et CAL (journaux), `docs/STATUS.md`, `docs/CONTRACTS.md`.

2026-11-08 — **Annonces d'ORCH (P-6)** (D-172) : CAL-JOURS-DE-TRAVAIL, lot CAL-k, pour le module des jours de travail (ce chantier), `src/renderer/features/workdays/workdays-messages.ts` (uniquement l'aide de brouillon de l'équipe), les entrées `workcal` de `recovery-fields.ts`, `action-labels.ts`, `migrations-frozen` (et, si indispensable, `catalog.ts`, `access.test.ts`, `f3b-garde-inventaire`), et le paragraphe du rythme de l'équipe du guide 13 (S). « Uniquement » ce que la fiche écrit.

2026-11-08 — **Annonces d'ORCH (P-6)** (D-173) : SM-11-STUDIO-VERSIONS, pour `src/backend/api/dispatcher.ts` (uniquement l'entrée `methods.createDraft` de `JOURNAL_ADDABLE_KEYS` ; COORD, TECH.capture-operations), la file `core/**` (`methods.ts`, `migrations.ts`, après SM-07), `entities.ts` et `api/core.ts` (ajouts), les listes communes (`catalog.ts`, `action-labels.ts`, `recovery-fields.ts`, `migrations-frozen`, `f3b-garde-inventaire`, `sync-portees-coordination` : entrées de SM-11 seulement), `projectfile/verify.ts` (uniquement ce que la fiche écrit), `backup/anonymize.ts` (champs d'auteur), les écrans du Studio (après SM-10) et le guide 03 (S). « Uniquement » ce que la fiche écrit.

2026-11-08 — **Annonce d'ORCH (P-6), changements faits à l'intégration de CAL-g et CAL-k** (D-174) : `src/core/finance/workload.ts` (dates inutilisables), `src/core/portfolio/workload.ts` (phrase de capacité, dates inutilisables), `src/renderer/features/workdays/{workdays-messages,team-rhythm-messages}.ts` et `WorkDaysPage.tsx` (aide de brouillon du rythme daté ; phrases de transition), `people-workdays-messages.ts` (phrase de transition), essais neufs `cal-g-integration`, `cal-k-integration`, essais adaptés (`cal-charge-fuites`, `cal-rythme-equipe-ecran`, `cal-jours-equipe-ecran`, `cal-gestes-ecrans`, e2e `cal-jours-equipe`), guides 04, 06, 07, 13 (S), fiche CAL, `docs/STATUS.md`, `docs/CONTRACTS.md`, registre.

2026-11-08 — **Annonces d'ORCH (P-6)** (D-175) : CAL-JOURS-DE-TRAVAIL, lot CAL-h, pour `src/core/domain/timeline-scale.ts`, `TimelineView.tsx` et `timeline-messages.ts` (T8 clos, COORD ; U, CH-48), `BaselinesTab.tsx` (R ; passage de PIL), `use-due-repeat.ts` et `automation-due-messages.ts` (T11 clos, COORD), `src/core/access/catalog.ts` et `tests/unit/access.test.ts` (uniquement l'entrée `planning.workdays` ; K ; entrées disjointes de SM-11, dérogation au point 10), `src/backend/modules/access/service.ts` (uniquement `planning.workdays` ; IDENTITE, K, COORD, PIL ; UC08 en pause), `src/core/contracts/api/index.ts` et `src/backend/modules/registry.ts` (uniquement l'entrée `planning` ; COORD), `COPY_NOTE` de `people-workdays-messages.ts` (ce chantier), les essais T8, `baselines.spec.ts` et `pil-boutons-droits` relevés (assertions rendues fausses seulement), trois passages du guide 04, deux du guide 13 et un du guide 05 (S). Exception de frontière `planning/service.ts` → `workcal/read.ts` (`readCalendars`) écrite par ORCH dans ce commit. « Uniquement » ce que la fiche écrit. Avis à U : la règle `.timeline-day.weekend` de `styles.css` n'aura plus d'effet (retrait par U ou moment B).

2026-11-08 — **Annonces d'ORCH (P-6)** (D-177) : CAL-JOURS-DE-TRAVAIL, lot CAL-i (les jours de travail voyagent avec un projet prêté). **SD et K** (écrites par ORCH ; sessions sans activité, D-147) : passage nominatif I1 sur `src/backend/modules/sync/station.ts` (uniquement `stationDataOf` et le vidage des tables non servies dans `removeStationData`) et `src/backend/modules/sync/realign.ts` (uniquement la boucle de l'étape 6 qui reporte aussi ces tables ; jamais le filtre `project_id`, le contrôle des clés étrangères ni l'audit de portée) ; la fonction reste à K ; essais `cal-pret-non-servie`, `cal-pret-fuites` 6a et 6b ; réponse d'ORCH sur la raison de `projectfile.give` (Demande I4, après SM-11). **COORD** : `src/backend/modules/types.ts` (uniquement `ReplicationDeclaration.unservedTables` et la phrase de `TableScope`, commit de contrat seul) ; F1A, F2, F3, F3B et F3D clos (`projectfile/{select,service,update,relay,shared}.ts`, contrat `projectfile`, uniquement ce que la fiche écrit) ; T12, A4, TL1B clos (`rules/service.ts`, `reminders/compute.ts`, `reminders/data.ts`, `reminders-model.ts`, `communications/data.ts`, uniquement le projet) ; deux exceptions de `check-boundaries.mjs` ; `docs/formats/POSPROJET.md` (deux phrases). **R** (CH-40) : `finance/service.ts`, uniquement `workDays()` avec le projet. **SAV** : `anonymize.ts`, après l'intégration de SM-11 (sinon Demande I3). **S** : guide 16. **SM-11** (relance 1) : `migrations-frozen` en simultané (entrée `workcal.0004` dès I1-2), ordre de passage pour `anonymize.ts`. **CAL-h** : aucun fichier commun ; reprise H1 par ORCH. « Uniquement » ce que la fiche écrit.

2026-11-08 — **Annonce d'ORCH (P-6), changements faits à l'intégration de SM-11 (relance 1) et CAL-h** (D-179) : `src/backend/modules/core/methods.ts` (rejeu de `restoreDraft` : même version seulement), `src/renderer/features/studio/DraftEditor.tsx` (« Enregistrer puis archiver »), `src/core/contracts/api/planning.ts` (dates qui existent), phrases de transition (`TEAM_PHRASE`, `ONLY_RECORDED_NOTE`, `COPY_NOTE`, commentaire de `WorkDaysPage.tsx`), guides 04 et 13 (S), essais `sm11-deux-postes`, `sm11-versions-ecrans`, `cal-planning-serveur`, `cal-planning-ecrivain` (neuf), `cal-gestes-ecrans`, `cal-jours-equipe-ecran`, `cal-personnes-ecrans`, e2e `cal-planning-comptes` et `cal-jours-equipe`, fiches SM-11 et CAL, `docs/STATUS.md`, `docs/CONTRACTS.md`, registre. **Avis à U** : la règle `.timeline-day.weekend` de `src/renderer/styles.css` n'a plus d'effet (la classe n'est plus émise) ; son retrait passe par U ou par un moment B.

2026-11-08 — **Annonce d'ORCH (P-6), changements faits à l'intégration de CAL-i** (D-180) : reprise H1 (`use-plan-days.ts`, `BaselinesTab.tsx`, `use-due-repeat.ts`, `planning/service.ts` ; essais `cal-planning-pret`, `cal-planning-pret-ecrans`) ; I3 (`backup/anonymize.ts`, SAV) ; I4 (raison de `projectfile.give`, `sync/recovery-fields.ts`, SD et K) ; correctifs de la relecture adverse (`src/core/domain/workcal-lent.ts`, `src/backend/modules/workcal/migrations.ts` (0004, avant d'être figée), `src/renderer/features/sharing/{relay-messages.ts,GivePanel.tsx}`, essais `cal-pret-*`, `cal-pret-fichier-forge` (neuf), `guide-cal-pret-jours` (neuf), `migrations-frozen`) ; guides 04 et 16 (S) ; `docs/exploitation/POINT_SYNCHRONISATION.md` (I6) ; fiche CAL, `docs/STATUS.md`, `docs/CONTRACTS.md`, registre. Passage nominatif I1 sur `types.ts`, `sync/station.ts` et `sync/realign.ts` refermé.

2026-11-08 — **Annonces d'ORCH (P-6)** (D-181) : CAL-JOURS-DE-TRAVAIL, lot CAL-j, pour `src/backend/modules/projectfile/relay.ts` (uniquement `todayOf` — Demande 5, étape 1a — et `listRelays`), `src/core/domain/project-relay.ts` (uniquement `RelayDue`, `RelayDays`, `relayDue`), `src/core/domain/relay-text.ts` (uniquement `dueText`), `src/core/contracts/project-relay.ts` et `src/core/contracts/api/projectfile.ts` (uniquement ce que la fiche écrit) — F3, F3B, F3D clos, COORD ; essais `f3-relais-table` et e2e `f3-relais-projet` (assertions rendues fausses seulement) ; guide 16 (S). Exception de frontière `projectfile/relay.ts` → `workcal/read.ts` étendue à `readCalendarOf` par ORCH dans ce commit. « Uniquement » ce que la fiche écrit.

2026-11-08 — **Annonce d'ORCH (P-6), changements faits à l'intégration de CAL-j** (D-182) : Demande J2 (`TEAM_PHRASE`, `ONLY_RECORDED_NOTE`, commentaire de `WorkDaysPage.tsx`, guides 04 et 13, essais `cal-gestes-ecrans`, `cal-jours-equipe-ecran`, e2e `cal-jours-equipe`), guide 16 et `guide-cal-pret-echeance` (S), fiche CAL, bilan du chantier, `docs/STATUS.md`, `docs/CONTRACTS.md`, registre. **À F3 (titulaire du prêt, COORD)** : Demande J1 (jours UTC des instants affichés, dont « Pendant votre absence »), à reprendre hors chantier.

2026-11-09 — **Annonces d'ORCH (P-6)** (D-185) : CAL-JOURS-DE-TRAVAIL, lot CAL-l, pour le module des automatisations (`automations/service.ts`, `automations/migrations.ts` — barrière de version `automations.0004`, figée —, contrat `automations.ts` ; T11 et T12 clos, COORD), le noyau des répétitions (`automation-repeat.ts`, `automation-dates.ts`, `automation-steps.ts`), les écrans des répétitions et de l'échéance qui se répète, la charge partagée (`core/portfolio/workload.ts`, `portfolio/service.ts` ; R, SEC), les mots du calendrier de départ (`relay-text.ts`, `finance/workload.ts`, `timeline-messages.ts`, `automation-run.ts`), les phrases de transition et les guides 04, 06, 07, 13 (S). Exceptions de frontière `automations/service.ts` → `workcal/read.ts` (`readCalendarOf`) et `portfolio/service.ts` → `workcal/read.ts` étendue à `carriedStateOf`, écrites par ORCH dans ce commit. « Uniquement » ce que la fiche écrit.

2026-11-09 — **Annonces d'ORCH (P-6)** (D-186) : CAL-JOURS-DE-TRAVAIL, relance 1 du lot CAL-l, pour `src/backend/modules/sync/service.ts` (uniquement la branche du refus de l'envoi : un changement de la façon de compter refusé définitivement par le point demande le réalignement de la copie de son auteur, par le mécanisme existant `realign_requested` ; zone K tenue par SD, CH-122) et pour le guide 16, puce « Échéance d'un prêt (CAL-j) » des « Limites connues », dernière phrase seulement (S). « Uniquement » ce que la fiche écrit (« Relance 1 de CAL-l »).

2026-11-10 — **Annonces d'ORCH (P-6)** (D-188) : **SM-12-STUDIO-GALERIE**, pour la file des écrans du Studio (`StudioPage.tsx`, `CreateDialogs.tsx`, `studio.css` ; COORD, après SM-11), `src/renderer/features/projects/NewProjectWizard.tsx` (uniquement l'entrée facultative `initialMethod` et l'ouverture à l'étape des informations ; zone U non relancée), `src/renderer/features/projects/extension-origins.ts` (uniquement le droit `extensions.origins` lu sans trace puis l'appel permis ; COORD), les essais e2e du Studio cités par la fiche (lignes rendues fausses par les boutons renommés seulement), `tests/qualite/studio-performance.spec.ts` (deux lignes) et le guide 03 (S). **SM-13-STUDIO-CONTRAT-V2**, pour la file des contrats (`src/core/contracts/method.ts` : constantes, types et exports seulement ; COORD), la file `core/**` (`methods.ts` ; `projects.ts` : uniquement `methodRefOfCopy` ; après SM-11), `method-model.ts` et `method-validation.ts` (fonctions neuves, aucune règle v1 modifiée), `src/core/studio/pack.ts` (enveloppe 1 ou 2), `src/core/risks/config.ts` et `src/core/finance/config.ts` (uniquement le juge du bloc), `src/core/extensions/manifest.ts` et `src/backend/modules/extensions/service.ts` (formats connus et relevé de l'export seulement ; I clos, N non relancé), `src/backend/modules/projectfile/verify.ts` (uniquement le jugement de la méthode ; F1A clos), `src/core/packs/insert.ts` (uniquement `finish` ; G clos), la file `DraftEditor.tsx` (rang inséré SM-11 → SM-13 → SM-23, deux retouches), `src/backend/modules/studio/packs.ts` (étape tardive, après l'intégration de SM-12), `docs/ARCHITECTURE_DECISIONS.md` (un ADR neuf) et les essais cités par la fiche. Les deux lots ont des listes de fichiers disjointes. « Uniquement » ce que chaque fiche écrit.

2026-11-16 — **Annonces d’ORCH (P-6) à COORD** (D-233 ; décision du propriétaire du 2026-11-15, section D-226, point 14, option (c), « en laissant le choix ») : **D233-DISQUE-SANS-LETTRE**, étape 1, session 1b-α, pour `src/core/contracts/api/core.ts` (trois méthodes du poste `workspace.mounts`, `workspace.allowMount`, `workspace.forgetMount` et leurs types seulement ; ligne du journal `docs/CONTRACTS.md` par ORCH) et `src/core/journal/action-labels.ts` (deux libellés `workspace.mount_allowed` et `workspace.mount_forgotten` seulement ; `D233-DISQUE-SANS-LETTRE` étape 1 (1b-α) passe avant les libellés de `SAV-2` et `SAV-4` (SAV en pause), qui se replacent après (précédent D-152)), une écriture à la fois ; aussi `src/backend/modules/core/handlers.ts` (trois gestionnaires `workspace.*` seulement ; `TECH.capture-operations`), `src/backend/app/backend-app.ts` (rattachement du port dans `attach` et les méthodes `mounts`, `allowMount`, `forgetMount` seulement ; `TECH.controle-acces-api`, `TECH.capture-operations`) et `src/backend/util/place.ts` (`placeVerdict`, `readPlaceSync` et le relevé du volume, défini une seule fois ; `samePlace` inchangée ; passage pendant les étapes 1 et 2, puis retour à ORCH ; ligne `TECH.regle-place` inscrite au registre à l’intégration de 1b-α, titulaire COORD) ; `src/backend/app/settings.ts` : champ `mountPermits` et passage étroit sur `AppSettingsStore.update` : si une étape après le remplacement de la mémoire échoue (dossier ou écriture), la valeur en mémoire est rétablie et l’erreur rendue, pour tous les réglages ; effet voulu sur `rememberRecent` (la liste des espaces récents de la session ne change plus si l’écriture échoue) ; session 1b-β, partie du commit de α : `src/renderer/features/registry.ts` (import et entrée du module `mounts` seulement ; `UC08.encarts-module`). « Uniquement » ce que `docs/chantiers/D233-DISQUE-SANS-LETTRE.md` écrit dans « Fichiers attribués ». Le chantier en pause « grille des droits » (UC08) n'est pas touché ; catalog.ts reçoit trois entrées par un passage étroit annoncé, avant les tranches en pause (précédent D-152).

2026-11-16 — **Annonces d’ORCH (P-6) à COORD** (avenant D-234 ; décision du propriétaire du 2026-11-16, point 17 (a) : « tout compte du poste ») : **D233-DISQUE-SANS-LETTRE**, étape 1, session 1c, depuis `99f011aa`, en deux parties (serveur, puis écran), intégrée au même moment C que 1b-α et 1b-β : `src/core/contracts/api/core.ts` (seulement `StationMounts` : `canAllow` retiré, jamais livré ; une seule ligne du journal `docs/CONTRACTS.md` par ORCH, pour le contrat final d’`api/core.ts`), `src/backend/modules/core/handlers.ts` (trois gestionnaires `workspace.*` seulement, `canAllowMount` retirée ; `TECH.capture-operations`), `src/backend/app/backend-app.ts` (seulement `mounts` : paramètre retiré ; `TECH.controle-acces-api`), `src/backend/util/place.ts` (ligne `TECH.regle-place`, titulaire COORD, inscrite à l’intégration de 1b-α ; titulaire unique D233 pendant les étapes 1 et 2 : seulement `walkPlaceSync`, nouvelle, à la demande P-9 de `D234-CHANGEMENT-DOSSIER` ; `samePlace`, `placeVerdict`, `readPlaceSync` et `placeReads` inchangées), `tests/unit/partage-projet.test.ts` (P1a, clos : seulement la liste des méthodes `anyAccount`, de 9 à 12, et la boucle de l’essai de `decide`), `tests/qualite/droits-balayage.spec.ts` et `tests/qualite/droits-propagations.spec.ts` (CORR-V11Q-DROITS, clos ; ligne `UC36.essais-qualite-anyaccount` : seulement `ANY_ACCOUNT`, de 9 à 12, la même liste exemptée de l’assertion de la l. 150 de `droits-balayage.spec.ts`, « toute écriture exécutée contient `alpha.id` » (décision O-15), et, l. 49-53 de `droits-propagations.spec.ts`, la liste encore accordée, de 5 à 12, attente fausse depuis T9b ; un commentaire chacun) et `tests/helpers/d233-disque-virtuel.ts` (nouveau : aide de disque virtuel déplacée de `tests/unit/d233-disque-sans-lettre-windows.test.ts`). `src/backend/app/settings.ts`, `src/core/journal/action-labels.ts` et `src/renderer/features/registry.ts` ne sont pas touchés par 1c. Le chantier en pause « grille des droits » (UC08) n'est pas touché ; catalog.ts : les trois entrées workspace.mounts, workspace.allowMount et workspace.forgetMount reçoivent la marque anyAccount, par un passage étroit annoncé, avant les tranches en pause (précédent D-152 ; D-234). Le chantier en pause « grille des droits » (UC08) n'est pas touché ; access/service.ts : la règle des fichiers sources de check est extraite en une seule méthode, sans changer son comportement, et un cas pour workspace.mounts, workspace.allowMount et workspace.forgetMount est ajouté à filterResult, qui l'appelle (titre d'un document ou nom d'un modèle rendu au seul compte que cette règle laisse lire le dossier), par un passage étroit annoncé, avant les tranches en pause (précédent D-152 ; D-234).

2026-11-16 — **Annonce d’ORCH (P-6) à COORD** (D-234 ; décision du propriétaire du 2026-11-16, section D-226, point 16, option (a)) : **D234-IMPORT-DOCUMENT-SANS-LIEN** crée dans `src/backend/modules/documents/service.ts` (zone SD) la lecture commune d’une source choisie, `withChosenSource` (cœur déplacé de `readChosenSource`, mêmes refus pour les modèles), et la règle « sous une racine » par le texte ou le chemin réel, `chosenRootPlace`. Elles forment une ligne nouvelle `TECH.lecture-source-choisie`, tenue par la tranche jusqu’à son intégration, puis par COORD (qu’ORCH exerce), sur le modèle de `TECH.regle-place` (D-233). `D234-CHANGEMENT-DOSSIER` étape b l’appelle ; tout réglage nouveau sera annoncé ici. La tranche ne touche aucun fichier de COORD : ni `src/backend/util/files.ts`, ni `hash.ts`, ni `place.ts`, ni `bounded-file.ts`, ni les contrats.

2026-11-16 — **Annonces d’ORCH (P-6) à COORD** (D-234 ; décision du propriétaire du 2026-11-16, section D-226, point 12, option (a)) : **D234-CHANGEMENT-DOSSIER**, étape a, pour `src/backend/util/hash.ts` (seulement `sha256Fd`, nouvelle, et `sha256File` réécrite sur elle : une seule boucle d’empreinte) et `src/backend/util/files.ts` (seulement les options `sourceFd` (lire un descripteur reçu, jamais fermé) et `beforePublish` (contrôle après la copie dans le temporaire, avant la publication ; faux : rien publié) de `copyFileAtomic`, et son commentaire ; ordre `mkdirSync` → `existsSync` → ouverture → temporaire `'wx'` → `publishWithoutReplace` gardé ; `TECH.retrait-lecture-seule`, `UC30.ecran-reunion`, `TECH.fichiers-prives` et `makeWritable` non touchées) : passages sur `TECH.ecriture-atomique`, sans changement pour les appelants d’aujourd’hui ; description et preuve de la ligne complétées par ORCH à l’intégration ; `src/core/contracts/api/documents.ts` (seulement les paramètres et le résultat de `documents.setFolder` et le type `DocumentsFolderRefusal` ; ligne du journal `docs/CONTRACTS.md` par ORCH). Étape b : `docs/guide/08-documents-modeles.md` (seulement les points 1 et 3 de « Ranger les documents dans un dossier partagé de l’entreprise » ; rang inscrit dans la file `docs/guide/**`). « Uniquement » ce que `docs/chantiers/D234-CHANGEMENT-DOSSIER.md` écrit dans « Fichiers attribués ».

2026-11-16 — **Annonce d’ORCH (P-6) à COORD** (D-233 ; moment A de `D233-DISQUE-SANS-LETTRE`, étape 2, lu sur `integ-g48` `8d3602eb`) : contrat `src/core/contracts/api/sync.ts`, champ facultatif additif `SyncFilesSummary.notPlacedUnlettered` (versions non posées sous un disque monté sans lettre non autorisé, sous-ensemble de `notPlaced`, qui garde le total ; absent quand rien n’est compté), ligne du journal `docs/CONTRACTS.md` par ORCH au moment C de l’étape 2 ; `tests/integration/d231-reception-place.test.ts` (ORCH, tranche close) : passage étroit sur le seul cas « (relance 2) marche des dossiers » (l. 845-875 : titre, commentaire et borne de coût, la mémoire des chemins réels étant retirée au profit de `walkPlaceSync`, CH-12) et le texte de l’en-tête (18) (l. 41-44) ; `src/backend/util/place.ts` appelé sans modification (`walkPlaceSync`) ; aucun autre fichier de COORD touché.

2026-11-16 — **Annonce d’ORCH (P-6) à COORD : passage étroit de `D235-COURSE-DROITS`** (D-236) sur `src/renderer/features/studio/StudioPage.tsx` (une ligne : `methods.archivedDrafts` par `callIfAllowed`) et sur l’expression correspondante de `tests/unit-web/sm11-versions-ecrans.test.ts` ; détail dans `docs/chantiers/CORR-IDENTITE.md`.

2026-11-20 — **LIV-20261120-ONGLETS-PLUS-REGLE — règle d'essai de la barre du projet** (D-260, D-261 ; fiche
`docs/chantiers/ONGLETS-PLUS.md`, Demandes 2 et 3). Règle écrite dans `docs/DEVELOPMENT.md` (Conventions, « Barre du
projet dans les e2e ») : un e2e n'ouvre, n'attend ni ne liste un onglet de la barre « Rubriques du projet » que par
`ongletProjet` / `ongletsProjet` (`tests/e2e/helpers/onglets-projet.ts`) ; Studio, portefeuille, sous-onglets d'un module et
étapes d'une réunion gardent leur clic direct par le nom écrit ; la garde `tests/unit/onglets-projet-garde.test.ts`
(comprise dans `npm test`) le vérifie. **Destinataires au moment de l'intégration** : aucune session active
(`list_sessions`, sessions créées par ORCH, 2026-11-20 vers 11:55Z : toutes au repos ; la seule qui touchait la barre,
BAO-4 relance 3, est intégrée et son fichier `bao4-temps.spec.ts` adapté par ORCH, `b0d0bb4c`). **Mécanisme pour la
suite** : ORCH recopie la règle dans chaque message de lancement ou de relance d'un chantier dont les e2e ouvrent un
projet, et la garde, jouée par `npm test`, refuse tout écart. Preuve : garde 9 sur 9 sur `b0d0bb4c`.

2026-12-07 — **LIV-20261207-LANCE-V4 — Mandat D-288, vague 4 : première vague sous D-292 (« un chantier = une conversation »)**.
- Mécanisme : `create_session` (claude-code-remote), une session par tranche, source `remisdubois18-droid/project-os-desktop`
  à la révision exacte `d8e89efb99301f19765665242e219fcc03e574a2` (tête de `claude/mandat-autonomie-cp`, qui contient les
  consignes), branche de sortie `claude/mandat-<code>`, étiquettes `mandat-d288` et `vague-4`, environnement de la
  coordination (script d'installation : `npm ci`, Electron, `build/one`, `build/access`).
- Consignes versionnées : `docs/chantiers/mandat-autonomie/consignes/COMMUN.md` et `consignes/{doc-g,j2b,l3-5,j3b}.md` ;
  inscription CTRL-5 : CH-335, fiche `docs/chantiers/MANDAT-AUTONOMIE.md` (« Vague 4 »).
- Preuve : sessions créées à 23:04:08Z (doc-g, `session_01FeHsbkkuZ21Kxfohxa6spj`), 23:04:11Z (j2b,
  `session_01FeHsbj9R6MvNMipAfWTmLA`), 23:04:13Z (l3-5, `session_01FeHsbh2wrCRsyXpuJGQdf2`) et 23:04:15Z (j3b,
  `session_01FeHsbhCfFDWMXu2nwFJTiV`), message initial compris (renvoi aux consignes, révision exacte, branche, pas de
  question au propriétaire dans la session : questions écrites dans la note de livraison).
- Résultat : lancées. Suite : relecture indépendante, intégration et vérification complète par la coordination (moment C).

2026-12-08 — **LIV-20261208-V4-RELANCE1 — Mandat D-288, vague 4 : relances 1 de j2b, j3b et doc-g après le moment C**.
- Relectures indépendantes de la coordination (agents en lecture seule) : j2b `e200cc06a`, j3b `f53d6ca97`, doc-g
  `7d3aaaee1`, toutes « prête avec corrections ». Assemblage local des trois (`integ-v4`) : typecheck, frontières,
  chevauchements verts ; essais des tranches et voisins 85 fichiers, 1 212 réussis, 2 ignorés ; e2e 15 sur 15.
- Consignes versionnées : `consignes/j2b-relance1.md` et `consignes/j3b-relance1.md` (`4fda044c2`),
  `consignes/doc-g-relance1.md` (`92c07a393`, avec un passage nominatif sur `src/core/connectors/xlsx-sheet.ts` :
  `export` de `parseRange` et de la colonne d'une référence seulement, noté dans la fiche).
- Mécanisme : déclencheur lié à la session (`persistent_session_id`), tiré une fois, puis supprimé. Preuve :
  j2b tiré à 00:08:22Z, j3b à 00:08:24Z, doc-g à 00:11:44Z, `ROUTINE_RUN_STATUS_SUCCEEDED` pour les trois ; j2b passé
  en cours d'exécution aussitôt. Aucun incident.
- l3-5 : premier passage en cours (pas de relance).

2026-12-08 — **LIV-20261208-V4-RELANCES — Mandat D-288, vague 4 : relance 1 de l3-5, relance 2 de doc-g, intégration**.
- l3-5 : relance 1 (`consignes/l3-5-relance1.md`, `f3c39bc61`), déclencheur tiré à 01:16:12Z, `ROUTINE_RUN_STATUS_SUCCEEDED`, supprimé ;
  livrée `5bd4a37de`.
- doc-g : relance 2 (`consignes/doc-g-relance2.md`, `42caf4f81`, garde UI-SOMBRE), déclencheur tiré à 01:17:32Z,
  `ROUTINE_RUN_STATUS_SUCCEEDED`, supprimé ; livrée `b17c051ab`.
- Relances 1 livrées : doc-g `5d768112d`, j2b `147221976`, j3b `742fb3c26`.
- Intégration : assemblage `d73654a33`, vérification complète verte (un e2e instable rejoué vert), fusion `28d48ffef` dans
  `claude/mandat-autonomie-cp`. Aucun incident de livraison.

2026-12-08 — **LIV-20261208-LANCE-V4-SUITES — Mandat D-288 : tranche v4-suites (D-292), après l'accord du propriétaire (« ok lance v4-suites »)**.
- Mécanisme : `create_session`, source à la révision exacte `3a7b9a391faee2c64f4a45f33246bb518ca93682` (consigne
  `consignes/v4-suites.md`, inscription CH-337), branche de sortie `claude/mandat-v4-suites`, étiquettes `mandat-d288`, `v4-suites`.
- Preuve : session `session_01FeHsbk7yYvD62a5ioBeq7U` créée à 08:56:47Z, message initial compris (historique complet exigé avant
  les essais).
- Résultat : lancée.

2026-12-08 — **LIV-20261208-V4-SUITES-RELANCE1 — Mandat D-288 : relance 1 de v4-suites, intégration**.
- Relance 1 (`consignes/v4-suites-relance1.md`, `aea84deeb`) : déclencheur lié à la session, tiré à 10:03:59Z,
  `ROUTINE_RUN_STATUS_SUCCEEDED`, supprimé ; livrée `a7e6ab174`.
- Intégration : `a0a3944f2` (passages CH-338 compris), vérifiée ; fusion dans `claude/mandat-autonomie-cp`. Aucun incident.

2026-12-08 — **LIV-20261208-LANCE-V5 — Mandat D-288, vague 5 (D-292)**.
- Mécanisme : `create_session`, une session par tranche, révision exacte `beda3dcb800065ec92db379b87998d31d2ca3ffd` (consignes
  `consignes/{l4-5,l4-4b,l3-5b,l3-5c}.md`, inscription CH-339), branches de sortie `claude/mandat-<code>`, étiquettes `mandat-d288`,
  `vague-5` ; historique complet exigé avant les essais.
- Preuve : sessions créées à 11:59:48Z (l4-5, `session_01FeHsbjSp6Z6X9Y1p2eXXD7`), 11:59:51Z (l4-4b,
  `session_01FeHsbjv8fCa5BgUSSJ3iG2`), 11:59:53Z (l3-5b, `session_01FeHsbguimXNEHJo9q6q2i9`), 11:59:55Z (l3-5c,
  `session_01FeHsbm2m3wVg8oHiPhw5tq`).
- Résultat : lancées. Kanban en mode statuts (lot 3.6) en attente de l'arbitrage du propriétaire (Q28).

2026-12-08 — **LIV-20261208-LANCE-D293 — Mandat D-288 : tranches l3-6 et ch-rd après les réponses du propriétaire (D-293)**.
- Mécanisme : `create_session`, révision exacte `288c79ef533f1393960236957bd61c49e11effad` (consignes `consignes/l3-6.md`,
  `consignes/ch-rd.md`, inscription CH-340), branches de sortie `claude/mandat-l3-6`, `claude/mandat-ch-rd`.
- Preuve : sessions créées à 13:15:44Z (l3-6, `session_01FeHsbhT89cmn5WjUdjJLj1`) et 13:15:46Z (ch-rd,
  `session_01FeHsbiq1ZGrfJxSj3ethqi`). Résultat : lancées.


2026-12-08 — **LIV-20261208-V5-RELANCE1 — Mandat D-288, vague 5 : relances 1 de l4-4b, l4-5 et l3-5b (moment C)**.
- Relectures indépendantes : l4-4b, l4-5 et l3-5b « prête avec corrections » ; l3-5c « prête à intégrer ».
- Consignes : `consignes/l4-4b-relance1.md` (`378851ee6`), `consignes/l4-5-relance1.md` (`afac2023e`),
  `consignes/l3-5b-relance1.md` (`0331f2dd2`).
- Déclencheurs liés aux sessions, tirés une fois puis supprimés : l4-4b à 13:51:40Z, l4-5 à 13:52:28Z, l3-5b à 13:53:00Z,
  `ROUTINE_RUN_STATUS_SUCCEEDED` pour les trois. Aucun incident.

2026-12-08 — **LIV-20261208-D293-RELANCE1 — Mandat D-288, après D-293 : relances 1 de ch-rd et de l3-6 (moment C)**.
- Relectures indépendantes : ch-rd (`c184a1f4c`) et l3-6 (`395f40018`) « prête avec corrections ».
- Consignes : `consignes/ch-rd-relance1.md` (`ed986c629`), `consignes/l3-6-relance1.md` (`295d8df66`, avec l'extension
  d'attribution de l3-6 inscrite en CH-341).
- Déclencheurs liés aux sessions, tirés une fois puis supprimés : ch-rd à 15:00:37Z, l3-6 à 15:05:29Z,
  `ROUTINE_RUN_STATUS_SUCCEEDED` pour les deux. Aucun incident.
- Complément à ch-rd, tiré à 15:06:05Z puis supprimé (`ROUTINE_RUN_STATUS_SUCCEEDED`) : rouge de la suite unitaire complète
  sur l'assemblage `4aad8936c`, `ui-plural-unique` (pluriel écrit à la main dans `reserve-follow.tsx`), à corriger dans la même relance.

2026-12-08 — **LIV-20261208-V5-INTEG — Mandat D-288 : intégration de la vague 5 et des tranches D-293 (CH-341)**.
- Branches intégrées : `claude/mandat-l4-5` (`cb1178170`), `claude/mandat-l4-4b` (`def69c75d`), `claude/mandat-l3-5b` (`d199e0124`),
  `claude/mandat-l3-5c` (`f07aa8546`), `claude/mandat-l3-6` (`22d3b3487`), `claude/mandat-ch-rd` (`4644eb62e`).
- Assemblage vérifié : `integ-v5b` `46995b46c` (unitaires 11 303, unit-web 5 075, intégration 10 207 + 1 échec nommé, e2e 332 + 1 course
  d'essai corrigée), puis `bc816f791` (correctif d'essai `d1a-kanban-ordre`, 10 sur 10) ; fusion dans `claude/mandat-autonomie-cp`.
- Aucune exécution GitHub, aucune branche officielle touchée, aucun fichier `.github/`.

2026-12-08 — **LIV-20261208-LANCE-D294 — Mandat D-288 : tranches ch-rd-m (D-294) et id-mono (défaut relevé à l'intégration)**.
- Mécanisme : `create_session`, révisions exactes `7238df1bebef0f2b8e8c6b92291b393b1857c333` (ch-rd-m, consigne `consignes/ch-rd-m.md`,
  CH-342) et `cb2e0d41dcd1b26483874e25a512a79d96c58bce` (id-mono, consigne `consignes/id-mono.md`, CH-343) ; branches de sortie
  `claude/mandat-ch-rd-m`, `claude/mandat-id-mono`. Fichiers disjoints.
- Preuve : sessions créées à 17:11:55Z (`session_01FeHsbhcMWyUMSFHszUVCRg`) et 17:12:56Z (`session_01FeHsbigvPBRKu8X8GBLU78`).

2026-12-08 — **LIV-20261208-ID-MONO-INTEG — Mandat D-288 : id-mono intégrée (CH-343)**.
- Branche `claude/mandat-id-mono` (`7fab3abdf`) relue par la coordination (conforme), assemblée sur `integ-v6` (`8832f16de`) : unitaires 11 308,
  unit-web 5 075, intégration 10 210 réussis, e2e 339 réussis et 1 ignoré ; fusion dans `claude/mandat-autonomie-cp`.

2026-12-08 — **LIV-20261208-CHRDM-RELANCE1 — Mandat D-288 : relance 1 de ch-rd-m (moment C, D-295)**.
- Relecture indépendante de `b9890717b` : « prête avec corrections », aucun bloquant ; D-295 posée au propriétaire (une réserve ne compte
  pas dans l'avancement : « Non, l'action suffit »).
- Consigne `consignes/ch-rd-m-relance1.md` (`8044baabf`, extension d'attribution CH-342). Déclencheur lié à la session, tiré une fois à
  22:54:49Z puis supprimé, `ROUTINE_RUN_STATUS_SUCCEEDED`. Aucun incident.

2026-12-09 — **LIV-20261209-CHRDM-INTEG — Mandat D-288 : ch-rd-m intégrée (CH-342, D-294, D-295)**.
- Branche `claude/mandat-ch-rd-m` (`b5ef4b226`, relance 1) relue par la coordination (conforme à D-295), assemblée sur `integ-v6`
  (`348054414`) avec les passages de la coordination (`103d1566f`).
- Vérification complète : typecheck 0, frontières conformes, aucun chevauchement ; unitaires 11 405, unit-web 5 082, intégration 10 273
  réussis ; e2e 388 réussis, 1 ignoré (cas manuel LibreOffice absent). Fusion dans `claude/mandat-autonomie-cp`. Aucun incident.

2026-12-09 — **LIV-20261209-LANCE-V6 — Mandat D-288 : vague 6, six tranches (CH-344 à CH-349)**.
- Mécanisme : `create_session`, révision exacte `71988ef78e8e39a89adaaefe4d6ea26b84f84088` (consignes `consignes/{x-b1,r1-sources,
  r1-regen,r1-public,s05,s24a}.md`) ; branches de sortie `claude/mandat-<code>`. Fichiers deux à deux disjoints ; un seul responsable
  par contrat (x-b1 `backup.ts`, r1-sources `recordings.ts`, r1-regen `meetings.ts`).
- Preuve : sessions créées de 06:46:59Z à 06:47:10Z (`session_01FeHsbj9u7LKtnwLKNdiEJu`, `session_01FeHsbhE8JwRUGKWTVwy47Z`,
  `session_01FeHsbgwCKEehL7N9st51r4`, `session_01FeHsbiimkz81zXZkbRd1tH`, `session_01FeHsbkg1cy14SPXDHE6YSr`,
  `session_01FeHsbj7ZDms76ofrDmeoad`). Aucun incident.

2026-12-09 — **LIV-20261209-V6-RELANCES — Mandat D-288 : moment C de la vague 6, quatre relances**.
- Relectures indépendantes (lecture seule) des six tranches : s05 et s24a « prêtes à intégrer » (assemblées sur `integ-v7`) ;
  r1-public « prête à intégrer » avec retouches ; x-b1 et r1-sources (deux bloquants) et r1-regen (deux bloquants) « prêtes avec corrections ».
- Consignes : `consignes/x-b1-relance1.md` (`8f686d8fa`), `consignes/r1-public-relance1.md` (`6655f2ac2`),
  `consignes/r1-sources-relance1.md` (`1c1c948d1`, extension CH-345 : partage du son), `consignes/r1-regen-relance1.md` (`1a4816959`,
  `meetings/index.ts:111` accepté, CH-346).
- Déclencheurs liés aux sessions, tirés une fois puis supprimés, `ROUTINE_RUN_STATUS_SUCCEEDED` : x-b1 08:30:16Z, r1-public 08:32:04Z,
  r1-sources 08:35:52Z, r1-regen vers 08:36Z. Aucun incident.

2026-12-09 — **LIV-20261209-V6-INTEG — Mandat D-288 : vague 6 intégrée (CH-344 à CH-349)**.
- Relances 1 de x-b1, r1-sources, r1-regen et r1-public relues par la coordination : conformes. Six branches assemblées sur `integ-v7`
  avec les passages de la coordination (`54b863201`, `b86abccda`).
- Vérification complète sur `54b863201` : typecheck 0, frontières conformes, aucun chevauchement ; unitaires 11 478, unit-web 5 127,
  intégration 10 328 réussis ; e2e 609 réussis, 3 ignorés ; trois échecs : deux listes fermées sans `recordings.importTranscript`
  (corrigées, 9 fichiers rejoués, 158 réussis) et `w3-3-reunion-assistee` (antérieur, reproduit sur `9c3aaf75a`, cause B-1 ; attente
  mise à jour, 2 sur 2). Fusion en avance rapide dans `claude/mandat-autonomie-cp`. Aucun incident.

2026-12-09 — **LIV-20261209-LANCE-V7 — Mandat D-288 : vague 7, cinq tranches (CH-350 à CH-354)**.
- Mécanisme : `create_session`, révision exacte `1362d06fbae6774dc3b57edd9c64d217ba79558a` (consignes `consignes/{s36a1,j4a,
  studio-suites,r2-seance,r3-micro}.md`, cadrages `cadrage/v7-*.md`, décisions D-298 à D-304) ; branches de sortie
  `claude/mandat-<code>`. Fichiers deux à deux disjoints hors une entrée par méthode nouvelle dans les fichiers des droits ; un
  seul responsable par contrat (s36a1 `backup.ts`, j4a `core.ts` et `entities.ts`, r2-seance `meetings.ts`, r3-micro
  `recordings.ts`).
- Preuve : sessions créées de 12:23:11Z à 12:23:20Z (`session_01FeHsbm2d7wcKjrH9hPVe6w`, `session_01FeHsbhvWg3diTZ1oCj6LrJ`,
  `session_01FeHsbi6xivnSJxwAK6WeeV`, `session_01FeHsbmVqE7yTv3hxXC3iUd`, `session_01FeHsbiv2BrLyHsNwW3QW3z`). Aucun incident.

2026-12-09 — **LIV-20261209-V7-RELANCES — Mandat D-288 : moment C de la vague 7, cinq relances**.
- Relectures indépendantes (lecture seule) des cinq tranches : toutes « prêtes avec corrections », aucun bloquant ; j4a : trois défauts
  de réplication (rejeu qui refait les contrôles locaux, identifiant et délégataires recalculés au rejeu) à corriger avant intégration.
- Consignes : `consignes/r3-micro-relance1.md` (`820e32f7a`, extension CH-354 : bouton « Démarrer l'enregistrement » de
  `MeetingRecordingPanel.tsx`) ; `consignes/{s36a1,j4a,studio-suites,r2-seance}-relance1.md` (`116589396`, extensions CH-350, CH-351,
  CH-353).
- Déclencheurs liés aux sessions, tirés une fois puis supprimés, `ROUTINE_RUN_STATUS_SUCCEEDED` : r3-micro 13:23:41Z, s36a1 13:26:29Z,
  j4a 13:26:30Z, studio-suites 13:26:32Z, r2-seance 13:26:34Z. Aucun incident.

2026-12-09 — **LIV-20261209-V7-INTEG — Mandat D-288 : vague 7 intégrée et vérifiée (CH-350 à CH-354)**.
- Assemblage `integ-v8` : tête du mandat, cinq branches de la vague 7 et leurs relances 1 (`origin/claude/mandat-{s36a1,j4a,
  studio-suites,r2-seance,r3-micro}`, toutes contenues), passages de la coordination `c71e3ddbd`.
- Vérification complète sur `c71e3ddbd` (Linux) : typecheck 0 ; frontières conformes ; chevauchements : aucun ; unitaire 11 567
  réussis (49 sautés) ; unit-web 5 193 ; intégration 10 380 réussis (2 échecs attendus, 81 sautés) ; e2e 627 réussis, 3 sautés,
  sur les 57 fichiers `mandat-*` et 224 voisins. Avant les passages (`1779db7bb`) : unitaire 7 échecs, intégration 2, attendus.
- Fusion en avance rapide dans `claude/mandat-autonomie-cp`. Suites ouvertes : « Vague 7 » de `mandat-autonomie/SUIVI.md`.
  Aucun incident.

2026-12-09 — **LIV-20261209-LANCE-V7B — Mandat D-288 : vague 7 bis lancée, six sessions (CH-355 à CH-360)**.
- Base : `559b783e3b3aa834a51d6d6fb51511cebd5e0da3` (tête du mandat après l'intégration de la vague 7 et l'inscription de la
  vague 7 bis). Consignes `consignes/{j4b,decision-motif,r2-source,r3-avant,s36a2,anon-intervenants}.md`.
- Fichiers deux à deux disjoints, hors une entrée par méthode nouvelle dans les fichiers des droits (modèle l3-6) ; un seul
  responsable par contrat (j4b `docReviews.ts`, r3-avant `meetings.ts`, s36a2 `backup.ts`) ; contrôle des chevauchements (statique) :
  aucun. Consigne s36a2 précisée avant le lancement : `meeting_details.access_link` n'existe pas encore sur la base (r3-avant
  l'ajoute) ; exclusion par une constante nommée, essai croisé sur la vraie colonne à l'intégration.
- Preuve : sessions créées de 16:11:50Z à 16:12:03Z (`session_01FeHsbjmxHSXUcZHQZR9y3p`, `session_01FeHsbiQ1egd39Cam1jZC35`,
  `session_01FeHsbjcsLtZKkMTk6N2FKv`, `session_01FeHsbkRgf7YhPCV8RqkkpZ`, `session_01FeHsbi3FjApjLeLqDsVyZr`,
  `session_01FeHsbi1xqNgyyCHYYTxjrF`), étiquettes `mandat-d288`, `vague-7-bis`. Aucun incident.

2026-12-09 — **LIV-20261209-V7B-RELANCES — Mandat D-288 : moment C de la vague 7 bis, contrat d'interface et six relances**.
- Relectures indépendantes (lecture seule) des six tranches : toutes « prêtes avec corrections », aucun bloquant ; un point de sécurité
  (s36a2 : aucune borne de taille avant l'extraction d'un dossier). Premier passage des essais sur l'assemblage `integ-v9`
  (`11476bd64`) : unitaire 13 échecs, unit-web 3, dont deux défauts de tranche (chemin local non déclaré de
  `backup.verifyProjectDossier` ; accès direct à l'onglet « Propositions » dans un e2e) ; les autres attendus (passages).
- Contrat d'interface de la coordination (`23b93ec19`, CH-361) : `meetingTranscriber`, `meetingPreparationPanels`,
  `projectSheetPanels` (types, registre, fournisseur du moteur du poste) ; aucune exception de frontière.
- Consignes : `consignes/{j4b,decision-motif,r2-source,r3-avant,s36a2,anon-intervenants}-relance1.md` (`fb7fb17d8`), extensions
  d'attribution au registre (CH-355, CH-356, CH-358, CH-359).
- Déclencheurs liés aux sessions, tirés une fois puis supprimés, `ROUTINE_RUN_STATUS_SUCCEEDED` : de 18:03:12Z à 18:03:20Z.
  Aucun incident.

2026-12-09 — **LIV-20261209-V7B-RELANCES2 — Mandat D-288 : relectures de conformité des relances 1 de la vague 7 bis, cinq relances 2**.
- Relectures de conformité (lecture seule, six sous-agents) : decision-motif conforme (réserves sur la note) ; j4b, r2-source,
  r3-avant, s36a2, anon-intervenants conformes avec réserves. Restes : visa reçu inscrit le jour même puis modifié (j4b) ; garde du
  brouillon ancien après le changement de choix, état figé, règle `hasTimings` recopiée, contournement au clavier dans l'e2e
  (r2-source) ; ligne « prêt » recopiée (r3-avant) ; entrées « dossier » d'une archive non contrôlées, essai du refus par la taille
  (s36a2) ; libellé générique à lettre collée (« Salles ») non relevé (anon-intervenants).
- Consignes `consignes/{j4b,r2-source,r3-avant,s36a2,anon-intervenants}-relance2.md` (`01cc7b384`) ; extensions au registre (CH-357 :
  une entrée d'`EXCEPTIONS` de la garde des onglets ; CH-358 : `components/ready-line.tsx` et `.css`).
- Déclencheurs liés aux sessions, tirés une fois puis supprimés, `ROUTINE_RUN_STATUS_SUCCEEDED` : de 19:25:29Z à 19:25:35Z.
- Incident de méthode, sans effet : les six relectures ont d'abord été lancées par l'outil d'orchestration à plusieurs agents, non
  demandé par le propriétaire ; arrêté aussitôt (aucun résultat gardé) et remplacé par six sous-agents ordinaires.
- Assemblage `integ-v9` refait depuis `0a59d934b` avec les têtes des relances 1 (`ec976d6be`) : typecheck 0, frontières conformes,
  aucun chevauchement ; à refaire avec les relances 2.

2026-12-09 — **LIV-20261209-V7B-INTEG — Mandat D-288 : vague 7 bis intégrée et vérifiée (CH-355 à CH-361)**.
- Relances 2 (j4b `c804c6479`, r2-source `9fc61de46`, r3-avant `f85a7f2ca`, s36a2 `71c62faa7`, anon-intervenants `34d16493f`) contrôlées
  conformes à leur consigne par la coordination (diffs depuis la tête relue). decision-motif : relance 1 `2187c7fc4`.
- Assemblage `integ-v9` : tête du mandat, six branches et leurs relances, passages de la coordination (`c5d45daf2`, `5219a2524`).
- Vérification complète sur `5219a2524` (Linux) : typecheck 0 ; frontières conformes ; chevauchements : aucun ; unitaire 11 635 réussis
  (49 sautés) ; unit-web 5 275 ; intégration 10 427 réussis (2 échecs attendus, 81 sautés) ; e2e 635 réussis, 1 échec, 3 sautés, sur les
  63 fichiers `mandat-*` et 225 voisins. L'échec (`mandat-l3-6-kanban-statuts`, l. 155, carte déplacée au clavier par Alt+Flèche droite, attendue « En cours ») : 8 sur 8 rejoué seul (quatre répétitions) ; la vague 7 bis ne touche pas ce chemin (hors un argument passé à `ClosureDialog` par le menu du tableau) ; instabilité sous charge, cause non établie, suite ouverte.
- Fusion dans `claude/mandat-autonomie-cp` (`9c40e49de`, fusion ordinaire : la branche portait deux commits de documents postérieurs à l'assemblage ; seuls sept fichiers de `docs/` diffèrent de la tête vérifiée). Suites ouvertes : « Vague 7 bis » de `mandat-autonomie/SUIVI.md`. Aucun
  incident.

2026-12-10 — **LIV-20261210-LANCE-V8 — Mandat D-288 : vague 8 lancée, sept sessions (CH-362 à CH-368)**.
- Inventaire en lecture seule du reste du plan (deux sous-agents) : `cadrage/v8-inventaire-lots2.md`, `cadrage/v8-inventaire-reste.md`.
  Branches distantes non intégrées : `equipe-droits-s3a-2a`, `etude-d278-heures` (en pause, D-282).
- Base : `5e40bbc290206923873307c606a75af15d54bc79`. Consignes `consignes/{anon-v2,kanban-focus,jalons-suites,doc-i,suites-libelles,
  s21-options,seance-points}.md`. Fichiers deux à deux disjoints (parties nommées dans les fichiers partagés ; chaque guide tenu par une
  seule tranche) ; un seul responsable par contrat (doc-i `documents.ts` ; seance-points `meetings.ts` si besoin ; jalons-suites
  `entities.ts`, ajout seul) ; contrôle des chevauchements (statique) : aucun.
- Preuve : sessions créées de 09:39:14Z à 09:39:28Z (`session_01FeHsbku2UC8yjHitZaK3Kz`, `session_01FeHsbkxsPWcbPs9DmTXibU`,
  `session_01FeHsbmA46Haew8ZGRN9FUo`, `session_01FeHsbhy1jmTYKPv99v13kH`, `session_01FeHsbjD3cjQLRP1YL7QcDT`,
  `session_01FeHsbhy8CBxeB6fuVXpiji`, `session_01FeHsbjdKNiB1TVcuGqu18G`), étiquettes `mandat-d288`, `vague-8`. Aucun incident.

2026-12-10 — **LIV-20261210-V8-RELANCES — Mandat D-288 : moment C de la vague 8, sept relances 1**.
- Relectures indépendantes (lecture seule, un sous-agent par tranche) : les sept « prêtes avec corrections », aucun bloquant.
  Points forts : trois parcours quadratiques sur un DOCX hostile dans le processus principal (doc-i) ; copie prête du PV reprise pour
  une autre version de méthode (suites-libelles) ; réunion en double proposée par défaut à la relance (seance-points) ; rôle
  approbateur jamais visible avec les méthodes fournies (s21-options) ; deux chemins de réplication sans essai (jalons-suites).
  Rapports : `relecture-v8-<tranche>.md` du bloc-notes de la session de coordination (non versionnés).
- Premier passage sur l'assemblage `integ-v10` (`f961e898c`) : unitaire 1 échec attendu (`migrations-frozen`, empreinte de
  `meetings.0009_minutes_speakers`, passage de la coordination) ; unit-web vert ; intégration en cours au moment de l'envoi.
- Consignes : `consignes/{anon-v2,kanban-focus,jalons-suites,doc-i,suites-libelles,s21-options,seance-points}-relance1.md`
  (`a072a5b71`) ; extensions d'attribution aux lignes CH-362 à CH-368 ; contrôle statique des chevauchements : aucun.
- Choix de la coordination, réversibles : verrou du tableau gardé, touche ignorée annoncée (kanban-focus) ; liste des intervenants
  retirée du dossier S36-a, gardée au fichier du projet (anon-v2) ; RACI « A » et statut « Rejetée » avec motif (s21-options, Q-S21-a
  et b) ; provenance du compte rendu sans empreinte (seance-points) ; lecture de `projects.closureOverview` pour une décision de
  clôture reliée (suites-libelles). Tranches à venir : P-1 du PV (liée à Q-L2.3-c) ; « Joindre un schéma au dossier ».
- Déclencheurs liés aux sessions, tirés une fois puis supprimés, `ROUTINE_RUN_STATUS_SUCCEEDED` : de 11:16:21Z à 11:16:30Z.
  Aucun incident.

2026-12-10 — **LIV-20261210-V8-RELANCES2 — Mandat D-288 : relectures de conformité des relances 1 de la vague 8, sept relances 2**.
- Relances 1 livrées de 11:30 à 11:43 (sept sessions « completed ») ; relectures de conformité (lecture seule, sept sous-agents) :
  doc-i **à reprendre** (texte d'une révision encore non borné sur un DOCX hostile : 2 000 `w:pPrChange` et un long texte, environ
  44 s) ; anon-v2, kanban-focus, jalons-suites, suites-libelles, s21-options, seance-points conformes avec réserves.
- Assemblage `integ-v10b` (mandat `3ac6a4480` et les sept têtes des relances 1, sans conflit) ; typage 0, frontières conformes ;
  passages de la coordination : empreinte `meetings.0009_minutes_speakers` ; essai EXT-D4 rendu sûr (montant cherché comme nombre
  isolé, faux rouge d'un identifiant aléatoire) ; `docs/CONTRACTS.md` § 8 (doc-i, jalons-suites) ; guides 04, 05, 08 et 15 ;
  `docs/formats/DOSSIER.md` et commentaire de `WITHHELD_NOT_CARRIED_KEY`. Vérification, partie A, en cours.
- Consignes `consignes/*-relance2.md` (`c2b323dbd`) ; choix de la coordination : repli de la réunion proposée limité aux méthodes
  sans type « comité » (seance-points) ; Q-S21-a et b ne vont pas au propriétaire ; trace durable de la pièce présentée : suite
  possible, pas une question au propriétaire. Suites à inscrire : P-1 du PV (Q-L2.3-c) ; P-3 réduit à l'annexe illisible ;
  « Joindre un schéma au dossier ».
- Déclencheurs liés aux sessions, tirés une fois puis supprimés, `ROUTINE_RUN_STATUS_SUCCEEDED` : de 12:20:12Z à 12:20:22Z.
  Aucun incident.

2026-12-10 — **LIV-20261210-V8-RELANCES3 — Mandat D-288 : contrôle des relances 2 de la vague 8, quatre relances 3**.
- Relances 2 livrées de 12:20 à 12:44. anon-v2 et kanban-focus : note seulement (aucun fichier de code), conformes. Contrôle court
  (sous-agent, lecture seule) : jalons-suites et seance-points conformes ; suites-libelles et s21-options conformes avec réserves
  (un texte chacun). Relecture de doc-i : **à reprendre** (le parcours des enfants d'un `w:t` et les entités longues échappent
  encore au budget : 7 à 30 s mesurés sous toutes les bornes ; correctif essayé par la relecture sur une copie : 0,26 s).
- Assemblage `integ-v10c` (`integ-v10b` et les sept têtes des relances 2, sans conflit) : typage 0, frontières conformes, guide
  valide ; les 11 fichiers d'essai changés par les relances 2 verts (300 essais). Partie A complète d'`integ-v10b` (relances 1) :
  unitaire 11 688, unit-web 5 332, intégration 10 479 (2 échecs attendus), tous verts. Partie B (construction et e2e) en cours.
- Consignes `consignes/{doc-i,suites-libelles,s21-options,jalons-suites}-relance3.md` (`d3107fb08`). Déclencheurs tirés une fois puis
  supprimés, `ROUTINE_RUN_STATUS_SUCCEEDED` : de 13:17:12Z à 13:17:17Z. Aucun incident.

2026-12-10 — **LIV-20261210-V8-INTEG — Mandat D-288 : vague 8 intégrée et vérifiée (CH-362 à CH-368)**.
- Relance 4 de doc-i (14:08, `00af1f893`) : en-tête et passage d'un commentaire décodés sur un préfixe borné (10 s → 0 à 1 ms mesurés),
  textes justes ; contrôle court conforme avec réserves. Restes inscrits comme suite transverse (borne des références de caractères
  par partie dans `parsePart`) : pas de relance 5.
- Assemblages : `integ-v10b` (relances 1, `51ba574ae`) et `integ-v10c` (relances 2 à 4, `71ee3ea6d`), sans conflit.
  - `integ-v10b` : unitaire 11 688, unit-web 5 332, intégration 10 479 (2 échecs attendus), e2e 654 réussis, 3 sautés, aucun échec
    (53,6 min ; 70 fichiers `mandat-*` et 227 voisins).
  - `integ-v10c` (`fc36450d0`) : unitaire 11 697, unit-web 5 335, intégration 10 482 (2 échecs attendus), e2e 654 réussis, 3 sautés,
    aucun échec (53,0 min). La commande d'intégration sort en échec sur une erreur non gérée ECONNRESET de `sync-flux` (« 413 avec
    corps laissé ouvert »), 8/8 essais verts : reproduite 1 fois sur 5 sur l'assemblage et 1 fois sur 8 sur `main` (`c08da9a7e`) ;
    antérieure au mandat, inscrite au SUIVI.
  - Après la relance 4 de doc-i (`71ee3ea6d`) : typecheck 0, frontières conformes, unitaire complet 11 699, intégration et unit-web des
    documents 169 (18 fichiers), e2e des documents et voisins 33 réussis (12 fichiers).
- Passages de la coordination : empreinte `meetings.0009_minutes_speakers` ; essai EXT-D4 rendu sûr ; `CONTRACTS.md` § 8 (doc-i, ligne
  finale de la relecture de la relance 4 ; jalons-suites) ; `DOSSIER.md` et commentaire de `WITHHELD_NOT_CARRIED_KEY` ; guides 04, 05,
  08 et 15.
- Fusion dans `claude/mandat-autonomie-cp` : avance rapide sur `71ee3ea6d` (code vérifié), puis ce commit de documents (SUIVI :
  registre V8-*, intégration, suites ouvertes ; registre des responsabilités : CH-362 à CH-368 ; fiche ; journal).
- Documents vérifiés sur la tête finale : 87 fichiers d'essai qui lisent la documentation verts (1 260 essais) ; guide valide (le
  contrôle « capture encore produite par les e2e » ne vaut qu'après la suite e2e complète : il est sauté sans `test-results`, et faux
  après un passage partiel) ; chevauchements : aucun.

2026-12-11 — **LIV-20261211-V9-INTEG — Mandat D-288 : vague 9 intégrée et vérifiée (CH-369 à CH-378)**.
- Reprise de l'orchestration dans le fil du projet « Reprendre l'orchestration après la vague 8 » ; tranches menées dans des fils du
  projet (D-292, `consignes/COMMUN.md` § 6). Inscription `6a8f3df18`, préparation de l'environnement `63b463424`.
- Moment C : une relecture indépendante par tranche ; relances 1 (rd-4g, ti-invitation, doc-f, x-e, x-b4, atelier-exigence).
- Assemblage `integ-v9` : un conflit (`meetings/service.ts`, `minutesInput`), deux côtés gardés ; passages `6e0777830` et suivants ;
  tête `d72e199c8`, puis garde des onglets `28a1b5bfe`.
- Vérification : voir « Intégration de la vague 9 » du SUIVI (e2e 994 réussis ; 3 échecs sous charge rejoués seuls, 7 sur 7 verts).

2026-12-11 — **LIV-20261211-V10-INTEG — Mandat D-288 : vague 10 intégrée (CH-379 à CH-384) ; vague 11 inscrite (CH-385 à CH-391)**.
- Six fils lancés depuis `d72e199c8` ; moment C : six relectures « prêtes avec corrections » ; relances 1 faites.
- Assemblage `integ-v10` sans conflit, passages de la coordination (voir SUIVI) ; tête `b5ab4550c` poussée sur la branche du mandat
  après typecheck, frontières, chevauchements et essais ciblés verts ; vérification complète en cours.
- Vague 11 : sept consignes et inscription ; six fils lancés depuis `b5ab4550c` (tablettes-e2e après leur intégration).

2026-12-11 — **LIV-20261211-V11-INTEG — Mandat D-288 : vague 11 intégrée (CH-385 à CH-391), dernière vague du mandat**.
- Six fils lancés depuis `b5ab4550c`, tablettes-e2e depuis `910f1b2fd` ; moment C : sept relectures « prêtes avec corrections » ;
  relances 1 faites ; élargissements accordés : heures (appel `planCalendar` de `connectors/service.ts`), r4-propositions
  (`AssistantsTab.tsx`, `ProposalsTab.tsx`), x-c-connecteurs (`imports/migrations.ts`, `failure-cause.ts`), b3-editeur (patch de passage).
- Assemblage `integ-v11` sans conflit ; `910f1b2fd` poussé après typecheck et essais ciblés ; tablettes-e2e fusionnée ensuite.
- Vague 10 : e2e complet sur `b5ab4550c` arrêté à 677 réussis, aucun échec, au profit de la vérification complète de la tête finale,
  qui couvre aussi la vague 10.
- Vérification complète de `382375867` : typecheck, frontières, chevauchements, unitaire 11 979, unit-web 5 462, construction verts ;
  intégration 10 628 réussis et 1 échec (inventaire de l'export anonymisé), corrigé en `6a24e0383` et rejoué vert ; e2e 1 016 réussis,
  9 sautés, aucun échec. Pull request de `claude/mandat-autonomie-cp` vers `main` ouverte à la suite.
