# AUD-3 — Audit avant diffusion du domaine « pilotage »

**Statut** : actif. **Décision** : D-216 (tête `1404b236`). **Branche** : `claude/aud-3-pilotage`.

## Étape 0 — Périmètre

Fichiers corrigeables : modules backend `portfolio`, `finance`, `risks`, `comments`, `communications`, `search` ;
`src/core/{portfolio,finance,risks,reminders,communications}/**` ; `src/renderer/features/{portfolio,finance,risks,reminders,my-work,search,communications,history}/**` ;
essais neufs `tests/**/aud-3-*` et essais existants du domaine (rendus exacts, jamais affaiblis).

Hors périmètre (jamais touché) : grille des droits, équipe complète (SD), connecteurs par familles (CF), méthodes fournies figées,
`src/core/contracts/**` (sauf ajout indispensable annoncé), migrations, fichiers des autres domaines AUD, de FIN-A (synchronisation, enregistrements) et de FIN-D (documents, formats).

## Parcours à éprouver

Portefeuille et indicateurs ; budget et coûts ; risques ; rappels ; « mon travail » ; recherche globale ; commentaires ;
communications à copier-coller ; historique.

## Angles (D-216)

1. Lecture du code des parcours et des cas limites (valeur vide, très longue, accents, doublons, suppression puis annulation, projet clos ou archivé, compte en lecture, coffre verrouillé, espace rouvert, relance).
2. Essais existants du domaine : trous (preuve par mutation).
3. Parcours à l’écran en e2e (Electron réel).
4. Mots à l’écran (anglais, clé technique, « Phase », « (s) », « dérogation », apostrophe droite), erreurs muettes, refus faits à l’écran mais pas au serveur, données perdues.

Arrêt : deux passes de recherche de suite sans rien de neuf.

## Méthode par défaut

Essai rouge commité → correctif minimal → essai vert → mutation (correctif retiré : rouge) → `npm run typecheck` à 0 → commit « AUD-n : <défaut> » → push.

## Journal

(un défaut par ligne : preuve, essai, commit, mutation)

## Demandes

(aucune pour l’instant)

## Restitution

(à compléter en fin de lot)
