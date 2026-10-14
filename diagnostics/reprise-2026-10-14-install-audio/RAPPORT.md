# Chantier #8 — construction de l’installateur et témoin audio réel

Date : 14 octobre 2026. Base applicative : `132e18f3004fd6b19712db7f6cad5f50e7263595`.
Branche : `reprise/2026-10-14-installateur-audio`.
**Verdict : candidat testé localement ; chantier NON clôturé, non intégré.**

## Travail réalisé

Le script existant `scripts/dist-win.mjs` a été corrigé, sans remplacer electron-builder,
NSIS ou l’inspecteur de paquet. L’encodeur audio existant `src/core/recordings/wav.ts`
a été exécuté sans modification. Aucun moteur de transcription, bibliothèque, modèle,
installation Office ou machine distante supplémentaire n’a été ajouté.

### Défauts reproduits et correction candidate

| Référence | Défaut ou faiblesse observé | Traitement |
|---|---|---|
| INST-01 | Une exception synchrone après la création du faux installateur par le lanceur injecté, ou pendant l’inspection injectée, laissait les sorties non acceptées présentes. | Capture de l’exception ; retrait des deux sorties courantes avant journalisation ; sortie non nulle. Une véritable exception de validation d’arguments de `spawnSync` fait aussi partie des tests. |
| INST-02 | Une erreur de retrait sur le premier fichier empêchait la tentative sur le second. | Chaque retrait est tenté ; un nettoyage incomplet est explicitement en échec, sans message affirmant que l’installateur a été retiré. La construction est refusée si le nettoyage initial est incomplet. |
| INST-03 | La version lue dans package.json était interpolée dans les chemins de suppression sans contrôle préalable. | Version de forme attendue et caractères bornés ; JSON invalide, version absente, non textuelle ou contenant un séparateur sont refusés avant toute suppression. Aucun défaut de la version normale `0.8.0` ni exploitation distante n’est revendiqué. |
| INST-04 | Un résultat incohérent d’un effet de lancement pouvait être pris pour un succès. | Statut nul/absent, erreur ou signal ne sont jamais acceptés ; normalisation des codes d’échec. Les cas contradictoires sont des injections de robustesse, pas un incident Windows observé. |

La séquence build → nettoyage → electron-builder → inspection est conservée pour
le cas nominal ; les commandes Wine/xvfb et Windows, les options NSIS, la configuration
de packaging et l’inspecteur de contenu ne changent pas. Les installateurs d’autres
versions et des données audio témoins sont conservés dans les tests.

### Ce que les tests d’installateur exécutent réellement

Ils importent et exécutent la vraie fonction `distWin` avec son interface d’effets
existante. Les créations/suppressions et la conservation des témoins se font sur de
vrais fichiers temporaires. Les résultats de build, de NSIS et d’inspection sont
injectés : les fichiers produits par ces effets sont expressément factices et non
exécutables. Le seul import isolé renvoie `false` pour `isEntryPoint`, afin de ne pas
charger l’inspecteur lourd et ses dépendances dans ce checkout partiel. Ce n’est ni
une inspection ASAR réelle, ni un installateur NSIS construit, ni un essai Windows.

La même nouvelle suite révèle **11 réussites et 22 échecs** sur le code d’origine,
puis **33 réussites et zéro échec** sur le candidat. Ce sont 33 tests, pas 22 bugs.
Les 22 résultats rouges sont conservés ; aucun test n’a été retiré pour les masquer.
La suite Vitest historique `tests/unit/dist-dossier-perime.test.ts` a été consultée,
mais elle n’a pas été exécutée, faute de checkout complet et de dépendances verrouillées.

### Audio : fichiers PCM réellement encodés et relus

L’encodeur TypeScript du produit, inchangé et vérifié par son blob Git, est exécuté
après effacement natif des annotations de types par Node. Ce chargement n’effectue
pas de typage complet. Aucun double d’encodeur ni deuxième implémentation n’est utilisé.

Neuf fichiers WAV synthétiques sont réellement produits : vide, silence, valeurs
signées de référence, écrêtage existant, vue décalée d’un tableau et quatre signaux
440 Hz à 8 000, 16 000, 44 100 et 48 000 Hz. Un processus Python distinct les relit
avec le module standard `wave` et vérifie canal mono, PCM 16 bits, fréquence,
nombre d’échantillons, durée, valeurs de référence, erreur de quantification et
stabilité des octets. Un dixième test fait rejeter un fichier volontairement tronqué.
**10 tests réussis.** Aucun son personnel ni fichier de police n’est utilisé ou livré.

Cela qualifie uniquement ce corpus de l’encodeur PCM. Le microphone, les permissions
Electron, `decodeAudioData`, le rééchantillonnage, le VAD, la transcription, la
persistance des réunions et leur politique de conservation ne sont PAS testés.

## Recette reproduite

```bash
node --test tests/install-audio/dist-recovery.node.mjs tests/install-audio/wav-roundtrip.node.mjs
```

Résultat : **43 réussis, 0 échoué, 0 ignoré**, Linux x64, Node 22.16.0 et Python 3.13.5.
La même suite a été rejouée depuis une copie propre de six fichiers : même résultat.
Python 3 est nécessaire au témoin WAV ; il n’est pas ajouté au produit.
Les journaux, les résultats rouges de la base, les empreintes et les bornes de la
recette sont conservés dans le dossier de livraison. `validation.json` décrit sa portée.

## Rapprochement des autres candidats — limité et sans fusion

Les listes de fichiers des deltas ONE `132e18f..cd48bf0`, X4 `848c76f..bddf242`,
ODB `132e18f..f056750` et Formats `132e18f..f547abe` ont été relues via GitHub.
Aucun de ces quatre deltas ne touche `scripts/dist-win.mjs` ou les nouveaux tests
`tests/install-audio/**`. En revanche, X4, ODB et Formats ajoutent chacun le fichier
racine de suivi : une fusion naïve entraînerait un conflit documentaire ou un risque
d’écrasement. La présente édition reprend le suivi complet de `f547abe` et conserve
les critères non satisfaits. Aucun code des autres candidats n’est fusionné.

Ce contrôle de chemins sur quatre deltas n’est PAS le contrôle multi-branches complet,
ni une fusion à blanc, ni la revue indépendante A/B/C. Les attributions et registres
restent à rapprocher avant toute intégration de ce candidat. Le rapport est une
auto-revue ; aucune approbation indépendante n’est prétendue.

## Points ouverts et limites

- Construire puis inspecter le paquet Windows réel, y compris les composants audio et ONE/XLSB ; le fichier de configuration lu ne prévoit explicitement ONE que dans son volet Linux. Ne pas ajouter un binaire Windows non qualifié pour satisfaire un contrôle de présence.
- Installer/désinstaller sur une machine jetable, vérifier les données préexistantes, le compte standard, les raccourcis, le lancement et le redémarrage.
- Rejouer permissions/refus audio, capture/pause/reprise/arrêt/abandon, sauvegarde et restauration, VAD/transcription ; qualifier le microphone physique séparément.
- Qualifier les erreurs de fichiers verrouillés réelles sous Windows. L’EACCES injecté sous Linux ne reproduit pas le verrouillage natif Windows.
- Rejouer l’ensemble Vitest, types et Electron avec les dépendances du projet ; valider la vraie entrée CLI et l’inspection de paquet. Les scripts de qualification présents ici ne sont pas encore raccordés à `npm run verify`.
- Conserver l’hypothèse historique d’un seul build par checkout de confiance, sans redirection de `release`. Un arrêt brutal du processus hôte ou un build concurrent n’est pas couvert par ce correctif synchrone.
- L’échec de la construction applicative avant packaging conserve les anciennes sorties, comme auparavant ; elles ne sont pas présentées comme une nouvelle livraison.
- Résoudre les dépendances #4/#5/#6, le délai ODB et le SIGSEGV historique de #7 ; aucune de ces anomalies n’est corrigée par cette passe.
- Actualiser les anciennes procédures Windows : `docs/VERIFICATION_WINDOWS.md` commence encore par une indisponibilité de GitHub Actions et contient une recette 0.7.0 historique. Ces instructions anciennes ne remplacent pas l’autorisation plus récente de runners temporaires sans installation sur le poste du propriétaire.

Aucun `src/**`, workflow, dépendance, licence, paramètre de sécurité ou activation
Windows modifié. Aucun job, achat, VM, installation sur le poste utilisateur ni fusion.
**FONC-002 reste partielle ; FONC-004 et #8 restent ouverts.**

## Références de méthode

Documentation Node 22.16.0 : `https://nodejs.org/download/release/v22.16.0/docs/api/module.html`
et `https://nodejs.org/download/release/v22.16.0/docs/api/child_process.html`.
Documentation Python : `https://docs.python.org/3.13/library/wave.html`.
Ces références expliquent les API ; les nombres ci-dessus proviennent des exécutions,
pas des documentations. Les empreintes prouvent l’intégrité des copies, pas une signature externe.
