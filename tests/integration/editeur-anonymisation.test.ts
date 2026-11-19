/**
 * EDITEUR, étape 6 — CONSTATS de l'export anonymisé (EC-61 bis) sur une description avec souligné et liens. `anonymize.ts` n'est
 * pas modifié par ce chantier (zone SAV). Une attente ci-dessous est une LIMITE CONNUE, écrite pour être retournée quand
 * SAV corrigera : un nom coupé par une marque. L'adresse de courriel d'un lien `mailto:` est remplacée par une adresse fictive
 * depuis SAV-ANON-COURRIELS (CH-130, demande D2 versée à l'intégration D-260) : constat retourné.
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { decryptPayload } from '../../src/backend/modules/backup/crypto';
import { maskText } from '../../src/core/providers/anonymize';
import { testEnv, type TestEnv } from '../helpers/backend';

const PW = 'mot-de-passe-de-test';
const decryptedText = async (path: string) => (await decryptPayload(path, { password: PW })).plain.toString('utf8');
let env: TestEnv;
afterEach(() => env?.cleanup());

const DESCRIPTIONS = {
  souligne: 'Vu avec ++Jean Dupont++ hier',
  lien: 'Fiche de [Jean Dupont](https://annuaire.example/fiche) à relire',
  gras: 'Décidé par **Jean Dupont**',
  coupe: 'Relancer ++Jean++ Dupont lundi',
  courriel: 'Écrire à [Jean Dupont](mailto:jean.dupont@structure.example) avant jeudi',
};

async function exported(): Promise<{ raw: string; descriptions: Record<string, string> }> {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace éditeur' });
  const project = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const status = await app.call('access.enableTeam', { confirm: true });
  await app.call('access.createAccount', { name: 'Jean Dupont' });
  await app.call('access.selectAccount', { accountId: status.currentAccount!.id });
  const ids: Record<string, string> = {};
  for (const [key, description] of Object.entries(DESCRIPTIONS)) {
    ids[key] = (await app.call('items.create', { projectId: project.id, typeKey: 'action', title: `Carte ${key}`, fields: { description } })).id as string;
  }
  const out = join(env.root, 'sorties');
  mkdirSync(out, { recursive: true });
  const dest = join(out, 'export.json');
  const res = await app.call('backup.exportData', { destination: dest, password: PW, privacy: { anonymizeOthers: true } });
  expect(res.anonymized).toBe(true);
  const raw = await decryptedText(dest);
  // Les cartes sont cherchées par leur titre, où qu'elles soient rangées dans le document exporté.
  const descriptions: Record<string, string> = {};
  const walk = (value: unknown): void => {
    if (Array.isArray(value)) return value.forEach(walk);
    if (!value || typeof value !== 'object') return;
    const row = value as Record<string, unknown>;
    const key = typeof row.title === 'string' && row.title.startsWith('Carte ') ? row.title.slice('Carte '.length) : null;
    if (key && key in DESCRIPTIONS && row.fields !== undefined) {
      const fields = (typeof row.fields === 'string' ? JSON.parse(row.fields) : row.fields) as Record<string, unknown>;
      descriptions[key] = String(fields.description);
    }
    Object.values(row).forEach(walk);
  };
  walk(JSON.parse(raw));
  expect(Object.keys(descriptions).sort()).toEqual(Object.keys(DESCRIPTIONS).sort());
  // L'espace n'est pas modifié par l'export.
  for (const [key, id] of Object.entries(ids)) expect((await app.call('items.get', { id })).fields.description).toBe(DESCRIPTIONS[key as keyof typeof DESCRIPTIONS]);
  return { raw, descriptions };
}

describe('export anonymisé : description avec souligné et liens (constats)', () => {
  it('un nom entièrement souligné, en gras ou porté par un lien est remplacé ; les marques restent', async () => {
    const { descriptions } = await exported();
    expect(descriptions.souligne).toMatch(/^Vu avec \+\+Personne \d+\+\+ hier$/);
    expect(descriptions.gras).toMatch(/^Décidé par \*\*Personne \d+\*\*$/);
    expect(descriptions.lien).toMatch(/^Fiche de \[Personne \d+\]\(https:\/\/annuaire\.example\/fiche\) à relire$/);
  }, 60_000);

  it('LIMITE CONNUE (demande à SAV-ANON-COURRIELS) : un nom coupé par une marque n’est pas remplacé', async () => {
    const { descriptions } = await exported();
    // À retourner quand SAV corrigera : l'attente deviendra « ne contient plus “Jean” ni “Dupont” ».
    expect(descriptions.coupe).toBe('Relancer ++Jean++ Dupont lundi');
  }, 60_000);

  it('lien de courriel : le nom est remplacé, et son adresse devient une adresse fictive (SAV-ANON-COURRIELS, D2)', async () => {
    const { raw, descriptions } = await exported();
    expect(descriptions.courriel).toMatch(/^Écrire à \[Personne \d+\]\(mailto:personne-\d+@anonyme\.invalid\) avant jeudi$/);
    expect(raw).not.toContain('jean.dupont@structure.example');
  }, 60_000);
});

describe('envoi à l’IA : constat (aucun changement)', () => {
  it('le masquage d’IA-ANON reconnaît le nom et le courriel d’un lien mailto:', () => {
    const mask = maskText(DESCRIPTIONS.courriel, { people: [['Jean Dupont']], amounts: [] });
    expect(mask.text).not.toContain('Jean Dupont');
    expect(mask.text).not.toContain('jean.dupont@structure.example');
    expect(mask.text).toContain('](mailto:');
  });
  it('un nom souligné est masqué, ses marques restent', () => {
    const mask = maskText(DESCRIPTIONS.souligne, { people: [['Jean Dupont']], amounts: [] });
    expect(mask.text).not.toContain('Jean Dupont');
    expect(mask.text).toMatch(/\+\+[^+]+\+\+/);
  });
});
