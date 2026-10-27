// Corpus de mutants déterministe du lecteur ONE (graine fixe) : les octets sont recréés à chaque exécution, jamais stockés.
// Utilisé par les essais de parité natif/module et par les qualifications ; aucune lecture de fichier ni de réseau ici.
export const FUZZ_SEEDS = Object.freeze([123456789, 987654321]);

/** mulberry32 : générateur 32 bits publié, entièrement déterminé par sa graine. */
export function prng(seed) {
  let state = seed >>> 0;
  const next = () => {
    state = (state + 0x6D2B79F5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return (bound) => Math.floor(next() * bound);
}

/**
 * Quatre formes de corruption : 1 à 8 octets tirés au hasard, troncature, quatre octets inversés, trois plages de
 * huit octets à 0x00 ou 0xFF. `sources` : sections valides `{ name, bytes }` ; `perFile` mutants par section.
 */
export function* mutants(seed, sources, perFile) {
  const random = prng(seed);
  for (const { name, bytes } of sources) {
    for (let index = 0; index < perFile; index += 1) {
      const out = Buffer.from(bytes);
      const kind = random(4);
      let result = out;
      if (kind === 0) {
        for (let n = 1 + random(8); n > 0; n -= 1) out[random(out.length)] = random(256);
      } else if (kind === 1) {
        result = out.subarray(0, random(out.length));
      } else if (kind === 2) {
        const at = random(out.length - 3);
        for (let k = 0; k < 4; k += 1) out[at + k] ^= 0xff;
      } else {
        const fill = random(2) ? 0xff : 0x00;
        for (let r = 0; r < 3; r += 1) { const at = random(out.length - 7); out.fill(fill, at, at + 8); }
      }
      yield { name: `${name}-${seed}-${index}`, kind, bytes: Buffer.from(result) };
    }
  }
}
