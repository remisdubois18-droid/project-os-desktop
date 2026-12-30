# Images du guide : comment les refaire

Toutes les images du guide sont prises dans l'application par des parcours d'écran. Personne ne les fait à la main.

## Une seule commande

```bash
npm ci
node scripts/guide-captures.mjs            # construit l'application, joue les parcours, réduit les images et contrôle le guide
node scripts/guide-captures.mjs --liste    # dit quel parcours prend chaque image, sans rien lancer
node scripts/guide-captures.mjs --sans-construire --seulement img-kanban,img-gantt    # quelques images seulement
```

`CHROMIUM=<navigateur>` si celui de Playwright n'est pas installé. **Ouvrez ensuite chaque image avant de l'enregistrer** : l'écran et la
légende doivent être d'accord, les noms d'exemple neutres.

## Où sont les parcours

- `tests/e2e/guide-depart-rapide.spec.ts` : les images `dr-…` et `eq-…` du [Départ rapide](00-depart-rapide.md) ;
- `tests/e2e/guide-images-<thème>.spec.ts` : les images `img-…` des chapitres et du guide du Studio ;
- `tests/e2e/d….spec.ts` et quelques autres : les images d'une fonction que son propre essai montre déjà (D-1180). `--liste` dit lequel ;
- `tests/e2e/helpers/guide-exemple.ts` : l'exemple commun, avec les mêmes personnes et le même Espace de travail partout ;
- `tests/e2e/helpers/photo-guide.ts` : la prise d'une image. Les blocs que les essais ouvrent d'office y sont refermés.

## Ajouter une image

1. Dans le parcours du thème, amenez l'écran au moment utile, puis appelez `photoGuide(page, 'img-<sujet>')`.
2. Citez `images/img-<sujet>.webp` dans le chapitre, juste après la phrase qu'elle illustre, avec une légende qui dit ce qu'on voit.
3. Lancez `node scripts/guide-captures.mjs --seulement img-<sujet>`, puis ouvrez l'image.

Règles : un écran rempli de façon crédible, le sujet visible, aucun message de passage, et **jamais de nom réel** (commune, organisme,
personne). Project OS sert à tout le monde.
