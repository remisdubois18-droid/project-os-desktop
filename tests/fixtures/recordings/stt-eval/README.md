# Évaluation des moteurs de transcription locale (chantier M, mission 3)

Prototype de mesure pour la décision R-34 du propriétaire. Rien ici n'est exécuté par `npm run verify` ; aucun modèle,
binaire ni audio n'est versionné. Résultats et conditions : fiche `docs/chantiers/M-fournisseurs.md`, section
« Évaluation des moteurs de transcription locale — pour le propriétaire ».

- `corpus-reunion.txt` : 48 phrases de réunion rédigées pour le projet (licence du projet).
- `build_corpus.py` : lecture des phrases par des voix de synthèse Piper (sherpa-onnx), versions bruitées,
  enregistrement long ; ajoute les extraits Common Voice FR (CC0) livrés avec le modèle zipformer-fr.
- `run_model.py` : un modèle par processus ; temps de chargement, facteur temps réel, pic de mémoire, texte produit ;
  enregistrement long découpé par la détection de parole Silero.
- `score.py` : taux d'erreur sur les mots après normalisation (minuscules, ponctuation, apostrophes, nombres en lettres).

Reproduction (hors du dépôt) :

```sh
python3 -m venv venv && ./venv/bin/pip install sherpa-onnx==1.13.8 numpy soundfile
# modèles : https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/<nom>.tar.bz2 (+ silero_vad.onnx)
# voix :    https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/vits-piper-fr_FR-<voix>.tar.bz2
./venv/bin/python build_corpus.py <voix> <modèles> <corpus>
./venv/bin/python run_model.py parakeet-v3 4 <modèles> <corpus>/manifest.json runs/parakeet-v3-t4.json
./venv/bin/python score.py runs
```

**Mesure sous Windows** (précision R-34 du 2026-09-29) : trousse `windows/` (mode d'emploi `windows/LISEZMOI.md`),
qui réutilise `build_corpus.py`, les fonctions de `run_model.py` (construction, décodage, découpage `vad_segments` et
`vad_segments_flux`), la normalisation de `score.py` et `reechantillonnage.py` (lecture en flux et rééchantillonnage
filtré vers 16 kHz, utilisé aussi par `run_model.load` et `build_corpus.py` depuis la revue de la trousse, TW-10). Les mesures Linux ci-dessus restent une première mesure.

Outils de mesure seulement : sherpa-onnx (Apache-2.0), numpy (BSD-3-Clause), soundfile (BSD-3-Clause), installés hors
du dépôt ; aucune dépendance du produit.
