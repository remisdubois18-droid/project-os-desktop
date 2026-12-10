# Relance 3 de la tranche doc-i (relecture de conformité, CH-365)

Consigne de la coordination, après la relecture de conformité de ta relance 2 (tête `848da0b84`). Verdict : **à reprendre (court)**.
R2 à R4 faits (tabulations et repère « … » comptés, `nativePdfObstacle` unique, `Object.hasOwn`, page juste, matrice, guide 08).
Les formes nommées par B1 sont réglées, mais le texte d'une révision n'est pas encore borné quel que soit le DOCX.

Travaille sur ta branche, dans ta session, avec les règles de `consignes/COMMUN.md` et de tes consignes doc-i (relances 1 et 2).
Commence par fusionner `origin/claude/mandat-autonomie-cp` (fusion, jamais de réécriture). Un commit par point au moins. Rejoue ce que
chaque point touche, M1 à M12, tes essais hostiles, tout le § 5 de ta consigne, `npm run lint:boundaries` et tout `tests/unit/`.

## R1. Bloquant : `take` hors du budget (B1')

`take` (`wordml.ts:1457-1463`) parcourt tous les enfants d'un `w:t` sans les compter dans `budget`. Et `decodePrefix` (l. 1439-1447)
rend `''` quand le préfixe coupe une entité longue placée en tête (`&#000…065;`) : `s` ne grandit pas (la phrase « une entité fait au
plus 10 caractères », l. 1438, est fausse). La mémoire ne protège qu'une même cible : des `w:ins` imbriqués relisent le même `w:t`.
Mesuré par la relecture sur ton code, sous toutes les bornes : 248 `w:ins` autour d'un `w:t` de 1 990 000 enfants → 7,4 s ;
5 000 entités à zéros (100 Mo) → 16,3 s ; 190 Mo → 29,9 s.
- Compte chaque enfant parcouru dans `budget` (`if (s.length >= max || --budget < 0) return;`).
- Avant chaque `decodePrefix`, impute la longueur examinée (`min(n.raw.length, (max − s.length) × 10)`) à un budget de caractères
  bruts de `max × 10` par appel ; arrête-toi quand il est épuisé. Une entité trop longue n'est jamais « avalée » sans compte.
- Deux essais hostiles (enfants d'un `w:t` ; entités à zéros) sous environ 250 `w:ins`, budget de temps de 2 s, et une mutation qui
  retire le compte : rouge. Correctif essayé par la relecture sur une copie : 0,26 s au pire.

## R2. La mémoire par cible est une borne : la garder (A1)

Sans la mémoire, 100 révisions visant un `w:t` de 1,98 M enfants prennent 3 s (2 000 : environ 60 s, estimé). La note (l. 332, M12
« économie, pas une borne ») et le commentaire `wordml.ts:1452` disent le contraire. Corrige-les, et ajoute un essai que la mutation
« mémoire retirée » fait rougir.

## R3. Marges des essais (A2)

Essai C2 (`couts.test.ts:46-54`) : budget de 1 s pour 0,26 s mesurées seul (environ 0,8 s en charge) : passe à 4 s. En-tête et titre
de C1 (« 1 s », « en moins d'une seconde ») : au budget réel.

## R4. En-tête fait de texte supprimé seulement

Un en-tête qui ne porte que du texte supprimé fait refuser l'export, alors que l'écran annonce « Imprimés sur chaque page »
(`service.ts:4253-4254`, `NativeReviewNotes.tsx:58`). La règle unique `nativePdfObstacle` doit dire ce cas à l'écran comme au service ;
essai.

## R5. Note (A3)

l. 11 (statut), l. 48-49 (marges), l. 95 (deux paragraphes du guide 08 sont à la tranche), ligne du § 8 avec la borne `name` et « auteur,
date et identifiant coupés à 200 caractères » ; la copie de la borne dans `cssString` (`timeline-print.ts`, hors attribution) : écris
pourquoi elle reste (échappement général, borne propre) au lieu de demander un passage.

Fin : note à jour, branche poussée, message court : branche, hash complet de la tête, statut.
