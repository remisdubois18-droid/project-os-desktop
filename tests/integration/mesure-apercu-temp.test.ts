// Mesure temporaire (à retirer avant fusion) : temps réel de l'aperçu d'un .docx par le chemin du produit sous Windows.
// Après correction : la détection doit passer de ~33 s à quelques secondes.
import { appendFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { it } from 'vitest';
import { convertFile, converterStatus, resetConverterCache } from '../../src/backend/modules/documents/converter';

const out = resolve('mesure-apercu.txt');
const note = (s: string) => appendFileSync(out, `${s}\n`);

it('mesure', async () => {
  for (let i = 1; i <= 2; i++) {
    resetConverterCache();
    let t = Date.now();
    const s = await converterStatus(true);
    note(`[mesure] état du convertisseur ${i} : ${((Date.now() - t) / 1000).toFixed(1)} s (${s.state}, ${s.path})`);
    t = Date.now();
    for (let k = 1; k <= 3; k++) {
      t = Date.now();
      const pdf = await convertFile(s.path!, resolve('tests/fixtures/documents/modele-word.docx'), 'pdf', 'Mesure');
      note(`[mesure] conversion ${i}.${k} : ${((Date.now() - t) / 1000).toFixed(1)} s (${pdf.length} octets)`);
    }
  }
}, 900_000);
