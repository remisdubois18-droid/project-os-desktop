# Correcteur orthographique sans connexion sortante (SEC-03)

Constat d'audit du 2026-12-11 (SEC-03, P2) : à chaque lancement, Chromium tentait de télécharger ses dictionnaires
Hunspell depuis `redirector.gvt1.com` (Google).

## Correction (2026-12-11, fil « Corriger les points bloquants de l'audit »)

- Dictionnaires français et anglais livrés dans `resources/dictionaries` (provenance, empreintes et licences :
  `NOTICE.txt`), copiés dans `resources/dictionaries` de l'application installée (`electron-builder.yml`).
- `src/main/spellcheck.ts` : avant toute fenêtre, recopie des fichiers dans `<userData>/Dictionaries` (où Chromium les
  cherche), adresse de téléchargement dirigée vers ce dossier local, langues `fr` puis `en-US`.
- macOS : correcteur du système, sans téléchargement (API sans effet).

## Vérification exécutée

- Journal réseau de Chromium (`electron . --log-net-log=…`, 25 s, profil neuf), Linux :
  avant : 9 requêtes vers `https://redirector.gvt1.com` (refusées par le proxy) ; après : **aucune requête sortante**.
- e2e `tests/e2e/correcteur-hors-ligne.spec.ts` : fichiers en place, langues `['fr', 'en-US']`, « maizon » marqué avec la
  suggestion « maison » (preuve que le dictionnaire livré est chargé).

## Limite

Non vérifié sous Windows (recette sur poste réel, hors de ce fil).
