/**
 * FINITIONS-D280 F3, point 4 (BAO-9-D2) — une seule copie de la découpe des adresses saisies : `recipientsOf` du noyau
 * (`src/core/connectors/send-choice.ts`). `features/connectors/microsoft/shared.ts` ne la définit plus ; le panneau Microsoft l'importe du noyau.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { recipientsOf } from '../../src/core/connectors/send-choice';

const src = (p: string) => readFileSync(join(__dirname, '../../src', p), 'utf8');

describe('F3 point 4 : découpe des adresses en une seule copie', () => {
  it('shared.ts ne définit plus splitAddresses ; MicrosoftMeetingPanel appelle recipientsOf du noyau', () => {
    expect(src('renderer/features/connectors/microsoft/shared.ts')).not.toMatch(/splitAddresses/);
    const panel = src('renderer/features/connectors/microsoft/MicrosoftMeetingPanel.tsx');
    expect(panel).not.toMatch(/splitAddresses/);
    expect(panel).toMatch(/import \{[^}]*\brecipientsOf\b[^}]*\} from '..\/..\/..\/..\/core\/connectors\/send-choice';/);
    expect(panel.match(/recipientsOf\(/g)).toHaveLength(2);
  });

  it('règle inchangée : virgule, point-virgule, retour à la ligne ; blancs autour retirés ; vides ignorés ; un blanc seul ne coupe pas', () => {
    expect(recipientsOf(' alice@exemple.test, bruno@exemple.test;\nchloe@exemple.test ,, ')).toEqual(['alice@exemple.test', 'bruno@exemple.test', 'chloe@exemple.test']);
    expect(recipientsOf('a@x.test b@x.test')).toEqual(['a@x.test b@x.test']);
    expect(recipientsOf('')).toEqual([]);
  });
});
