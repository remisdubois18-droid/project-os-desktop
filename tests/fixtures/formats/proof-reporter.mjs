// Rapporteur Vitest du contrôle des preuves de la matrice des formats (chantier L, relance 2, R1-L-4) : écrit, pour
// chaque test exécuté, son fichier, son titre, son état et ses options (`fails`, mode), dans le fichier désigné par
// `FORMATS_PROOF_REPORT`. Le rapport JSON standard ne distingue pas un test `it.fails` d'un test passé.
import { writeFileSync } from 'node:fs';

export default class ProofReporter {
  onTestRunEnd(testModules) {
    const tests = [];
    for (const m of testModules) {
      for (const t of m.children.allTests()) {
        tests.push({ file: m.moduleId, name: t.name, state: t.result().state, fails: !!t.options.fails, mode: t.options.mode });
      }
    }
    writeFileSync(process.env.FORMATS_PROOF_REPORT, JSON.stringify(tests));
  }
}
