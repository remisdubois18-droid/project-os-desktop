/**
 * BAO-3, relance 1 (I4, passage borné accordé dans `scripts/licences-lib.mjs`) : les sept paquets `@svar-ui/*` livrés sans fichier de licence
 * reçoivent, dans l'avis livré, le texte MIT de XB Software lu dans `@svar-ui/react-gantt/license.txt`. Liste fermée (nom et version) ; tout autre
 * paquet sans fichier garde la mention d'absence.
 */
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error script JavaScript de la coordination, sans déclaration de types
import { noticesText, shippedClosure, SVAR_WITHOUT_LICENSE } from '../../scripts/licences-lib.mjs';

const LIST = SVAR_WITHOUT_LICENSE as readonly string[];

const gantt = 'node_modules/@svar-ui/react-gantt';
const mit = readFileSync(join(gantt, 'license.txt'), 'utf8').trim();
const block = (text: string, key: string) => text.split(/\n-{78}\n/).map((b) => b.slice(Math.max(0, b.search(/^\S+@\S+ — /m)))).find((b) => b.startsWith(`${key} — `));

describe('avis livré des paquets SVAR sans fichier de licence', () => {
  it('le texte repris est celui lu dans le paquet, empreinte vérifiée', () => {
    expect(createHash('sha256').update(readFileSync(join(gantt, 'license.txt'))).digest('hex')).toBe('fea7a9fb3122f697765242e0e61c9313024b10c82f5cc1ea8d67e7f63de899d6');
    expect(mit).toContain('Copyright (c) 2025 XB Software Sp. z o.o');
  });

  it('liste fermée exacte : les sept nom@version installés sans fichier et regroupés', () => {
    expect([...LIST].sort()).toEqual([
      '@svar-ui/core-locales@2.6.2',
      '@svar-ui/grid-locales@2.7.6',
      '@svar-ui/lib-dom@0.12.2',
      '@svar-ui/lib-dom@0.14.2',
      '@svar-ui/lib-react@1.3.0',
      '@svar-ui/lib-react@1.3.1',
      '@svar-ui/lib-state@1.10.1',
    ]);
  });

  it('chacun reçoit le texte MIT de XB Software ; un paquet hors liste garde la mention d’absence', () => {
    const empty = mkdtempSync(join(tmpdir(), 'bao3-avis-'));
    writeFileSync(join(empty, 'package.json'), '{}');
    const entries = [
      ...LIST.map((key) => {
        const at = key.lastIndexOf('@');
        return { name: key.slice(0, at), version: key.slice(at + 1), license: 'MIT', dir: empty };
      }),
      { name: '@svar-ui/grid-data-provider', version: '2.7.6', license: 'MIT', dir: empty },
      { name: '@svar-ui/lib-state', version: '9.9.9', license: 'MIT', dir: empty },
      { name: '@svar-ui/react-gantt', version: '2.8.3', license: 'MIT', dir: join(process.cwd(), gantt) },
    ];
    const text = noticesText(entries);
    for (const key of LIST) {
      const b = block(text, key)!;
      expect(b, key).toContain(mit);
      expect(b, key).toContain('texte MIT de XB Software repris de @svar-ui/react-gantt@2.8.3/license.txt');
    }
    expect(block(text, '@svar-ui/grid-data-provider@2.7.6')).toContain('(aucun fichier de licence dans le paquet)');
    expect(block(text, '@svar-ui/grid-data-provider@2.7.6')).not.toContain('Permission is hereby granted');
    expect(block(text, '@svar-ui/lib-state@9.9.9')).not.toContain('Permission is hereby granted');
  });

  it('chaque nom@version de la liste est réellement installé dans la fermeture livrée, sans fichier de licence, MIT', () => {
    const closure = [...(shippedClosure() as Map<string, { name: string; version: string; license: string; dir: string }>).values()];
    for (const key of LIST) {
      const copies = closure.filter((e) => `${e.name}@${e.version}` === key);
      expect(copies.length, key).toBeGreaterThan(0);
      for (const c of copies) expect(c.license, key).toBe('MIT');
      const text = noticesText(copies);
      expect(text, key).toContain(mit);
    }
  });
});
