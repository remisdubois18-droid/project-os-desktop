/**
 * Gestionnaire du coffre des secrets du poste (CH-87, SEC-01, décision propriétaire) : sélection du coffre
 * actif (applicatif déclaré, trousseau OS, stockage en clair sous acceptation tracée, ou refus), persistance
 * de la déclaration et de l'acceptation dans les réglages du poste (`vault.json`), migration des secrets en
 * clair, et vues scoppées (`scopedSecrets`) qui restent valides après un changement de coffre.
 */
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { isVaultLockedError, MemorySecretStore, scopedSecrets } from '../../src/backend/app/secrets';
import { AppVaultSecretStore, VaultManager } from '../../src/backend/app/vault';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});
function dir(): string {
  const d = mkdtempSync(join(tmpdir(), 'pos-vaultmgr-'));
  dirs.push(d);
  return d;
}

const PW = 'mot-de-passe-du-coffre';
const make = (settingsDir: string, osAvailable: boolean, clock?: () => Date) =>
  new VaultManager({ settingsDir, osStore: new MemorySecretStore(osAvailable), ...(clock === undefined ? {} : { clock }) });

describe('gestionnaire du coffre du poste', () => {
  it('poste avec trousseau : « os-keyring », les secrets vont au coffre du système', () => {
    const mgr = make(dir(), true);
    expect(mgr.status().status).toBe('os-keyring');
    expect(mgr.status().osKeyring).toBe(true);
    expect(mgr.store.available()).toBe(true);
    mgr.store.set('providers/openai', 'sk');
    expect(mgr.store.get('providers/openai')).toBe('sk');
  });

  it('poste sans trousseau ni choix : « none », écritures refusées, jamais en clair', () => {
    const mgr = make(dir(), false);
    const s = mgr.status();
    expect(s.status).toBe('none');
    expect(s.osKeyring).toBe(false);
    expect(s.vaultPath).toBeNull();
    expect(s.riskAcceptedAt).toBeNull();
    expect(mgr.store.available()).toBe(false);
    expect(() => mgr.store.set('providers/x', 'y')).toThrow(expect.objectContaining({ code: 'UNSUPPORTED' }));
    expect(mgr.store.get('providers/x')).toBeNull();
  });

  it('création d’un coffre applicatif : déverrouillé d’emblée, déclaré, choisi même avec trousseau', () => {
    const settings = dir();
    const mgr = make(settings, true);
    const status = mgr.create({ password: PW });
    expect(status.status).toBe('app-vault-unlocked');
    expect(status.vaultPath).toBe(join(settings, 'secrets.posvault'));
    expect(status.vaultExists).toBe(true);
    expect(mgr.store.available()).toBe(true);
    mgr.store.set('providers/openai', 'sk');
    // Le secret est dans le coffre applicatif (pas dans le coffre OS) : un second gestionnaire le relit.
    const again = make(settings, true);
    expect(again.status().status).toBe('app-vault-locked');
    expect(() => again.store.get('providers/openai')).toThrow(/verrouill/i);
    again.unlock({ password: PW });
    expect(again.store.get('providers/openai')).toBe('sk');
  });

  it('verrouillage/déverrouillage : les opérations rendent `vaultLocked`, la vue scoppée reste valide', () => {
    let t = 1_000_000;
    const mgr = make(dir(), false, () => new Date(t));
    mgr.create({ password: PW });
    // Vue capturée avant tout verrouillage : elle suit le coffre actif courant.
    const view = scopedSecrets(mgr.store, 'providers');
    view.set('providers/openai', 'sk');
    mgr.lock();
    expect(mgr.status().status).toBe('app-vault-locked');
    expect(mgr.state()).toEqual({ usable: false, locked: true, riskAccepted: false });
    let thrown: unknown;
    try {
      view.get('providers/openai');
    } catch (e) {
      thrown = e;
    }
    expect(isVaultLockedError(thrown)).toBe(true);
    // Mot de passe faux : VALIDATION, toujours verrouillé.
    expect(() => mgr.unlock({ password: 'faux-mot-de-passe' })).toThrow(/Mot de passe incorrect|endommagé/);
    expect(mgr.status().status).toBe('app-vault-locked');
    t += 600; // fenêtre d'attente CH-95 (0,5 s) passée : la tentative suivante est vérifiée.
    mgr.unlock({ password: PW });
    expect(mgr.status().status).toBe('app-vault-unlocked');
    expect(mgr.state().usable).toBe(true);
    expect(view.get('providers/openai')).toBe('sk');
  });

  it('déclaration d’un coffre existant : verrouillé jusqu’au mot de passe ; `forget` retire la déclaration', () => {
    const settings = dir();
    // Coffre créé ailleurs (autre dossier, autre installation).
    const elsewhere = mkdtempSync(join(tmpdir(), 'pos-vault-ailleurs-'));
    dirs.push(elsewhere);
    const file = join(elsewhere, 'mon-coffre.posvault');
    const src = new AppVaultSecretStore(file);
    src.create(PW);
    src.set('connectors/agenda', 'jeton');
    const mgr = make(settings, false);
    const declared = mgr.declare({ path: file });
    expect(declared.status).toBe('app-vault-locked');
    expect(declared.vaultPath).toBe(file);
    mgr.unlock({ password: PW });
    expect(mgr.store.get('connectors/agenda')).toBe('jeton');
    expect(mgr.forget().status).toBe('none');
    // Le fichier n'est pas touché par `forget`.
    expect(existsSync(file)).toBe(true);
    expect(new AppVaultSecretStore(file)).toBeTruthy();
  });

  it('déclaration d’un fichier qui n’est pas un coffre : refus VALIDATION, rien n’enregistré', () => {
    const d = dir();
    const mgr = make(d, false);
    const notVault = join(d, 'fichier.txt');
    writeFileSync(notVault, 'pas un coffre');
    expect(() => mgr.declare({ path: notVault })).toThrow(expect.objectContaining({ code: 'VALIDATION' }));
    expect(() => mgr.declare({ path: join(d, 'absent.posvault') })).toThrow(expect.objectContaining({ code: 'NOT_FOUND' }));
    expect(mgr.status().status).toBe('none');
  });

  it('acceptation du risque : tracée dans vault.json, secrets gardés en clair lisibles, refusée avec un coffre', () => {
    const settings = dir();
    const mgr = make(settings, false);
    const accepted = mgr.acceptRisk();
    expect(accepted.recorded).toBe(true);
    expect(mgr.status().status).toBe('risk-accepted');
    expect(mgr.status().riskAcceptedAt).not.toBeNull();
    expect(mgr.state()).toEqual({ usable: false, locked: false, riskAccepted: true });
    // Sous acceptation : les secrets sont gardés (non chiffrés) — le poste reste utilisable.
    mgr.store.set('providers/openai', 'sk');
    expect(mgr.store.get('providers/openai')).toBe('sk');
    expect(mgr.status().plaintextKeys).toBe(1);
    // Idempotent : une seconde acceptation ne réécrit pas la trace.
    expect(mgr.acceptRisk().recorded).toBe(false);
    // Persistante : un autre gestionnaire sur les mêmes réglages revoit l'acceptation et le secret.
    const again = make(settings, false);
    expect(again.status().status).toBe('risk-accepted');
    expect(again.store.get('providers/openai')).toBe('sk');
    // Refusée quand un coffre chiffré est utilisable ou déclaré.
    expect(() => make(dir(), true).acceptRisk()).toThrow(expect.objectContaining({ code: 'VALIDATION' }));
    const withVault = make(dir(), false);
    withVault.create({ password: PW });
    expect(() => withVault.acceptRisk()).toThrow(expect.objectContaining({ code: 'VALIDATION' }));
  });

  it('révocation « migrate » : secrets en clair migrés vers le coffre, fichier en clair supprimé, trace retirée', () => {
    const settings = dir();
    const mgr = make(settings, false);
    mgr.acceptRisk();
    mgr.store.set('providers/openai', 'sk');
    mgr.store.set('connectors/agenda', 'jeton');
    // Coffre créé ensuite : l'acceptation reste enregistrée mais inactive ; la migration la termine.
    mgr.create({ password: PW });
    expect(mgr.status().status).toBe('app-vault-unlocked');
    expect(mgr.status().riskAcceptedAt).not.toBeNull();
    const revoked = mgr.revokeRisk({ plaintext: 'migrate' });
    expect(revoked.migratedKeys).toBe(2);
    expect(mgr.status().status).toBe('app-vault-unlocked');
    expect(mgr.status().riskAcceptedAt).toBeNull();
    expect(mgr.status().plaintextKeys).toBe(0);
    expect(mgr.store.get('providers/openai')).toBe('sk');
    expect(mgr.store.get('connectors/agenda')).toBe('jeton');
    // Une seconde révocation sans acceptation en vigueur : refusée.
    expect(() => mgr.revokeRisk({ plaintext: 'delete' })).toThrow(expect.objectContaining({ code: 'VALIDATION' }));
  });

  it('révocation « delete » : secrets en clair supprimés sans migration', () => {
    const settings = dir();
    const mgr = make(settings, false);
    mgr.acceptRisk();
    mgr.store.set('providers/openai', 'sk');
    const revoked = mgr.revokeRisk({ plaintext: 'delete' });
    expect(revoked.migratedKeys).toBe(0);
    expect(mgr.status().status).toBe('none');
    expect(mgr.status().plaintextKeys).toBe(0);
    expect(mgr.store.get('providers/openai')).toBeNull();
  });

  it('révocation « migrate » sans coffre déverrouillé : refusée, rien ne bouge', () => {
    const settings = dir();
    const mgr = make(settings, false);
    mgr.acceptRisk();
    mgr.store.set('providers/openai', 'sk');
    expect(() => mgr.revokeRisk({ plaintext: 'migrate' })).toThrow(expect.objectContaining({ code: 'VALIDATION' }));
    expect(mgr.status().status).toBe('risk-accepted');
    expect(mgr.store.get('providers/openai')).toBe('sk');
  });

  it('migration à la création : `migratePlaintext` copie les secrets en clair et supprime leur fichier', () => {
    const settings = dir();
    const mgr = make(settings, false);
    mgr.acceptRisk();
    mgr.store.set('providers/openai', 'sk');
    mgr.store.set('connectors/agenda', 'jeton');
    const created = mgr.create({ password: PW, migratePlaintext: true });
    expect(created.migratedKeys).toBe(2);
    expect(mgr.store.get('providers/openai')).toBe('sk');
    expect(mgr.status().plaintextKeys).toBe(0);
  });

  it('création à un emplacement choisi ; un fichier existant n’est jamais écrasé', () => {
    const settings = dir();
    const other = mkdtempSync(join(tmpdir(), 'pos-vault-choix-'));
    dirs.push(other);
    const mgr = make(settings, false);
    const chosen = join(other, 'mon-coffre.posvault');
    const status = mgr.create({ path: chosen, password: PW });
    expect(status.vaultPath).toBe(chosen);
    expect(existsSync(chosen)).toBe(true);
    // Coffre déjà déclaré : la création est refusée tant qu'il n'est pas retiré (pas d'écrasement en route).
    expect(() => mgr.create({ path: chosen, password: PW })).toThrow(expect.objectContaining({ code: 'VALIDATION' }));
    // Sur un autre poste (autres réglages) : le fichier existant n'est jamais écrasé par une création.
    const elsewhere = make(dir(), false);
    expect(() => elsewhere.create({ path: chosen, password: PW })).toThrow(expect.objectContaining({ code: 'CONFLICT' }));
  });

  it('changement de coffre en cours de session : les vues scoppées suivent le coffre actif', () => {
    const settings = dir();
    const mgr = make(settings, true);
    const providers = scopedSecrets(mgr.store, 'providers');
    providers.set('providers/openai', 'sk-os');
    expect(providers.get('providers/openai')).toBe('sk-os');
    // Nouveau coffre applicatif : la même vue écrit désormais dedans (les clés anciennes restent dans l'ancien coffre).
    mgr.create({ password: PW });
    providers.set('providers/mistral', 'sk-app');
    expect(providers.get('providers/mistral')).toBe('sk-app');
    expect(providers.keys()).toEqual(['providers/mistral']);
    // Retour au trousseau après `forget` : les secrets du coffre applicatif ne sont plus dans la vue.
    mgr.forget();
    expect(providers.get('providers/openai')).toBe('sk-os');
    expect(providers.keys()).toEqual(['providers/openai']);
  });

  it('réglage du coffre endommagé (`vault.json` illisible) : traité comme absent, jamais un plantage', () => {
    const settings = dir();
    writeFileSync(join(settings, 'vault.json'), '{ pas du json');
    const mgr = make(settings, false);
    expect(mgr.status().status).toBe('none');
  });
});

describe('vault.json illisible : fail-closed, jamais en silence (revue du 2026-10-14 zone 1 m-7)', () => {
  it('déclaration ignorée, motif dans l’état du coffre, copie du fichier gardée avant toute réécriture', () => {
    const settingsDir = dir();
    const original = '{"vault":{"kind":"app-vault","path":"/coffres/essai.posvault"},"risk":nul';
    writeFileSync(join(settingsDir, 'vault.json'), original);
    const vault = make(settingsDir, false, () => new Date('2026-10-14T21:00:00.000Z'));
    const status = vault.status();
    expect(status).toMatchObject({ status: 'none', vaultPath: null, riskAcceptedAt: null });
    expect(status.storageWarnings).toHaveLength(1);
    expect(status.storageWarnings![0]).toMatch(/déclaration du coffre .* est illisible/);
    const kept = readdirSync(settingsDir).filter((n) => n.startsWith('vault.json.illisible-'));
    expect(kept).toEqual(['vault.json.illisible-2026-10-14T21-00-00-000Z']);
    expect(readFileSync(join(settingsDir, kept[0]!), 'utf8')).toBe(original);
    expect(status.storageWarnings![0]).toContain(kept[0]!);
    // Une écriture ultérieure (acceptation du risque) remplace vault.json : la copie gardée reste intacte.
    vault.acceptRisk();
    expect(readFileSync(join(settingsDir, kept[0]!), 'utf8')).toBe(original);
  });

  it('vault.json conforme ou absent : aucun avertissement', () => {
    expect(make(dir(), true).status()).not.toHaveProperty('storageWarnings');
  });
});
