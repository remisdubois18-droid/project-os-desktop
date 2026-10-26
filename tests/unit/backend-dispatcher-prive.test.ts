/**
 * Garde d'étanchéité (SEC-D1) : `BackendApp.dispatcher` n'est pas une porte publique.
 *
 * Ce que la garde établit : aucun fichier de `src/` autre que `backend-app.ts` n'écrit d'accès au répartiteur d'une
 * application, et la déclaration n'est plus publique (le compilateur refuse alors tout accès direct).
 * Ce qu'elle n'établit pas : une barrière contre du code déjà exécuté dans le processus principal (il possède de toute
 * façon l'application et peut contourner un champ `private` de TypeScript).
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = join(__dirname, '../../src');
const BACKEND_APP = join(SRC, 'backend/app/backend-app.ts');

/** Accès au répartiteur d'une application (même motif que la garde des modules, `capture-declarations.test.ts`). */
const DISPATCHER_ACCESS: readonly RegExp[] = [
  /\.dispatcher\b/,
  /\[\s*['"`]dispatcher['"`]\s*\]/,
  /\{[^}]*\bdispatcher\b[^}]*\}\s*=/,
];

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : /\.(ts|tsx)$/.test(f) ? [p] : [];
  });
}

describe('BackendApp.dispatcher : confidentialité (SEC-D1)', () => {
  it('aucun fichier de src/ autre que backend-app.ts n’accède au dispatcher d’une application', () => {
    const offenders: string[] = [];
    for (const file of walk(SRC)) {
      if (file === BACKEND_APP) continue;
      const code = readFileSync(file, 'utf8');
      for (const re of DISPATCHER_ACCESS) if (re.test(code)) offenders.push(`${file}: ${re}`);
    }
    expect(offenders).toEqual([]);
  });

  it('la déclaration du dispatcher dans BackendApp est privée (jamais publique)', () => {
    const code = readFileSync(BACKEND_APP, 'utf8');
    expect(code).toMatch(/^\s*(private\s+readonly\s+|readonly\s+#|#)dispatcher\b/m);
    expect(code).not.toMatch(/^\s*(public\s+)?readonly\s+dispatcher\b/m);
  });

  it('aucun fichier de src/ ne dépend de l’assistant d’essai', () => {
    const offenders = walk(SRC).filter((f) => /backend-internals/.test(readFileSync(f, 'utf8')));
    expect(offenders).toEqual([]);
  });

  it('la liste appliquée voit les contournements connus et laisse passer les commentaires', () => {
    const samples = [
      'app.dispatcher.replay(op)',
      "ctx.app['dispatcher'].replay(x)",
      'const { dispatcher } = app;',
      'const { microphone, dispatcher: d } = app;',
    ];
    for (const code of samples) expect(DISPATCHER_ACCESS.some((re) => re.test(code)), code).toBe(true);
    expect(DISPATCHER_ACCESS.some((re) => re.test('// Appels imbriqués par le dispatcher (contrôles compris)'))).toBe(false);
  });
});
