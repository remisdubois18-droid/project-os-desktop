/**
 * Les versions fournies déjà diffusées sont figées : leur empreinte ne doit jamais changer.
 * Pour faire évoluer une méthode fournie, créer une nouvelle version (voir simple.ts).
 * Les versions courantes sont aussi épinglées : elles sont composées de configurations recommandées de modules,
 * dont toute modification doit donner lieu à une nouvelle version (et non modifier une version déjà diffusée).
 */
import { METHODES_EN_PREPARATION } from '../fixtures/methodes-en-preparation';
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { canonicalJson } from '../../src/core/domain/canonical';
import { compareSemver } from '../../src/core/domain/semver';
import { BUILTIN_METHODS } from '../../src/core/methods/builtin';

const FROZEN: Record<string, string> = {
  'builtin.simple@1.0.0': '2c24eeeb63af8aa2891374a4bb721ab79610986a16799174cf4c1c0c1df0cfc7',
  'builtin.simple@1.1.0': '060c3c3e6d9af7934fd85b2b22a337bd240ab73e0e06c0e07b9e6dbfba117506',
  'builtin.simple@1.2.0': '3071d59028d89d3a605133020989176a53691339362c2d8e5a9542711282b4fc',
  'builtin.simple@1.3.0': 'bf95f8736bef0c60f3b81fe857a4d49577ee3cfc56f7a370b832ef2ac1e5b171',
  // Audit du 2026-12-11 (FUN-01) : la 1.6.0 devient figée, la 1.7.0 (registre des risques) est la version courante.
  'builtin.simple@1.6.0': 'ccdcc7dcdf711cccaead6185afdefc54c2ba3c182fb03191a3bbe0a8335e16ec',
  'builtin.phases@1.0.0': '22a5bce0acc729e2ac64252f50261f50fabc195c42f798c32f08cdb622889e72',
  // CH-RD-M (D-294) : la 1.3.0 devient figée, la 1.4.0 (type « Réserve ») est la version courante.
  'builtin.phases@1.3.0': 'dc820aa5d818b2bdbcb9298cc185b23f4347221a517ed643b0e8aa44e9c3c251',
  // Audit du 2026-12-11 (FUN-01, FUN-04) : la 1.4.0 devient figée, la 1.5.0 (cadrage et risques) est la version courante.
  'builtin.phases@1.4.0': '5285ce3562d8c5f7664d2356472b93cb788bf3a91c39f69a106e15db382cc698',
  // Audit US-035 et US-037 (D-335) : la 1.7.0 de « simple » et la 1.5.0 de « par phases » deviennent figées.
  'builtin.simple@1.7.0': 'cabebe90f0d837ff26e7113836dcae286f88fae391e17c4e47aedff4e493b8b9',
  'builtin.phases@1.5.0': 'b9e4461b6dc1e681427ca70e175fa5462fc393e25a657a60313d0ac34038a722',
  // Audit US-026 et US-027 (D-352) : la 1.8.0 de « simple » et la 1.6.0 de « par phases » deviennent figées.
  'builtin.simple@1.8.0': '24a90a361b0801500ab1dd294d59d7878359d5d59f8a62c23878cccc497d7859',
  'builtin.phases@1.6.0': '1dc003a9c1350aaf33bbab91a61cbda3889a51e213c2ea342abf18429326b92f',
  // D-362 (mots de la navigation en cinq parties) : la 1.9.0 de « simple » et la 1.7.0 de « par phases » deviennent figées.
  'builtin.simple@1.9.0': '2f97e3c9143a3d531ee6433c6949657e8a14f089a78fee4eb2311f2046e434b1',
  'builtin.phases@1.7.0': '338f8856568d2951702d618729e897b4849664fc1dea045bd72d810c94b6bcdd',
  // Audit du 2026-12-16, chantier F3 (FUN-N19, FUN-N21, FUN-N27) : la 1.10.0 de « simple » et la 1.8.0 de « par phases » deviennent figées.
  'builtin.simple@1.10.0': 'de9a33fa1f3cea8c36ac0c71c248893e31fe0eb3d3419ed7b0553c5fea192cca',
  'builtin.phases@1.8.0': '81fce3c6b26525c723874e5e563d4b81dd6326abbfe64798f7fb401337b15fcb',
  // Audit du 2026-12-16, chantier C7 (FUN-N17, budget générique) : la 1.11.0 de « simple » et la 1.9.0 de « par phases » deviennent figées.
  'builtin.simple@1.11.0': '21fa472c283b18bad3e1f65c8e9ff78004d9b7cdd0cf474496553178f22e3f53',
  'builtin.phases@1.9.0': '0669339a9fd0ae899fae061d0079be91d4c50c968e8204082bbd3b9729d55667',
  // Audit de simplicité, lot S6 (D-443, menu du projet en huit espaces) : la 1.12.0 de « simple » et la 1.10.0 de « par phases » deviennent figées.
  'builtin.simple@1.12.0': 'f51511387d6e7ae1d3c2bfb06104427adc7701acd815fffd1a378ea4c653408d',
  'builtin.phases@1.10.0': 'dca9f96a67bf3abd75576ae9a7b257ea5f10b3eaa63c280ddd19ce6cd16bf112',
  'builtin.blank@1.0.0': '266b9e025006d32fc30ba5a03b56c9ad7171a74f204f85269c6166da0b309023',
  // TL1 : la 1.0.0 du Tableau libre est figée (la 1.3.0 est la version courante).
  'builtin.board@1.0.0': '3b356150ba189c5c5cc2ac3b921a2028f3359006377a2fc25ff26c79c2ea6d20',
  // TL1 (2026-10-30) : « Tableau libre » 1.2.0 = 1.0.0 + responsable, début, échéance (1.1.0 jamais diffusée).
  'builtin.board@1.2.0': 'da59472c59cc6bee0903c7ba2960e3d64563b7ca009de3a60fa5b999fa4b7eda',
  // Audit du 2026-12-21, chantier studio-assistant (STU-08) : la 1.13.0 de « simple » devient figée.
  'builtin.simple@1.13.0': '922ad4004d46673065a7661380d1ed22b5ad6fd71895abf0da4d0c0d033d47f9',
  // Audit du 2026-12-21, chantier documents-types (STU-08) : la 1.11.0 de « par phases » devient figée.
  'builtin.phases@1.11.0': 'd1f30f330fa0f1c14cd83f30e32fa1104bd4acc7f9633b4083ebd3df907b5420',
  // Audit du 2026-12-21, chantier mots-finaux : la 1.14.0 de « simple » et la 1.12.0 de « par phases » deviennent figées.
  'builtin.simple@1.14.0': '28e8a6ccae517f247af7aaf9ba57889fd79d350c9c1200ad13094d73f1239914',
  'builtin.phases@1.12.0': 'd2dc19daba3bede04690b411d37cf9ff80f53ce581f428ab4b0e3cdda19fa8bc',
  // Suite de STU-08 (2026-12-23) : la 1.1.0 de la méthode vierge devient figée.
  'builtin.blank@1.1.0': 'a5b8e7a648eab9df11b7c77c5f5b208f4c239c37c61ccb11a3b10002723d9126',
  // Version 2 (D-570) : la 1.15.0 de « simple » et la 1.13.0 de « par phases » deviennent figées.
  'builtin.simple@1.15.0': 'a061dd2b2d6ac98a9a80c2ca8b2e28c793f94dca98f89f3bc2934cc8a1b38262',
  'builtin.phases@1.13.0': 'd238fd1765392910d1627d0ad13c83cd2c53d16c476d88249e40fb0d266cdad9',
  // Audit du 2026-12-27 (D-674, charge et durées conseillées) : la 1.16.0 de « simple » et la 1.14.0 de « par phases » deviennent figées.
  'builtin.simple@1.16.0': 'ad999e4de6248ad87e6a66dd3295273c4f11ce68a5e5d2ccf4665ea2fc17fd17',
  'builtin.phases@1.14.0': '7096513d3fd0ef5732288fddd12e1ba0ced555113413533d3f54cf5fc20a4b25',
  // Revue par type de projet (28/12) : la 1.17.0 de « simple » et la 1.15.0 de « par phases », livrées de la 0.10.1 à la 0.10.4, deviennent figées.
  'builtin.simple@1.17.0': '477f8e0b49deade12d797a79b5447c438e24259ac2b085a0852b729fcbb480eb',
  'builtin.phases@1.15.0': '268ad180da34723b5deaefaf320a9f367a16d8a8b019f6ca62f212274c387930',
  // D-870 : la 1.16.0 de « par phases », livrée de la 0.10.5 à la 0.10.7, devient figée.
  'builtin.phases@1.16.0': '52dd5efa41547a63ba5b62ef8437c6cd234eda70eec4c4bfe733f19b8462e2ff',
};

/** Versions courantes (empreinte mise à jour uniquement en même temps que le numéro de version). */
const CURRENT: Record<string, string> = {
  // Remise de la 0.10.5 (revue par type de projet, 28/12).
  'builtin.simple@1.18.0': '2e977623d5aa1c630b8db951334917de4f119674fc8244112af9e5e31e02bae6',
  // D-870 : exigences et matrice de traçabilité dans la recette.
  'builtin.phases@1.17.0': '09ff3b31cde330aa5076a3448b50631077d9b7bacd74315367f7c1446d193eb1',
  // Suite de STU-08 (2026-12-23) : mêmes champs pour la méthode vierge.
  'builtin.blank@1.2.0': '0b21fce9735d307803e976c02761a7e0f20677e5b3b2176f97c39220761526cf',
  // D-1231 : la carte refuse une échéance avant son début.
  'builtin.board@1.3.0': '4e0d93c90f8296ee55362990602f728ef7bbfb9234f5d954a57cd7c2977ef006',
};

/**
 * Versions proposées puis retirées avant toute diffusion (exemples non validés : registre de décisions). Leurs
 * numéros ne doivent jamais être réutilisés : un espace de test peut contenir l'ancienne définition.
 */
const RETIRED = ['builtin.simple@1.4.0', 'builtin.simple@1.5.0', 'builtin.phases@1.1.0', 'builtin.phases@1.2.0'];
/** Pour chaque méthode concernée : version courante au moment du retrait et plus haut numéro retiré. */
const RETRACTION: Record<string, { current: string; maxRetired: string }> = {
  'builtin.simple': { current: '1.3.0', maxRetired: '1.5.0' },
  'builtin.phases': { current: '1.0.0', maxRetired: '1.2.0' },
};

describe('méthodes fournies figées', () => {
  it('chaque version figée garde son empreinte', () => {
    for (const [id, expected] of Object.entries(FROZEN)) {
      const def = BUILTIN_METHODS.find((m) => `${m.key}@${m.version}` === id);
      expect(def, id).toBeDefined();
      expect(createHash('sha256').update(canonicalJson(def)).digest('hex'), id).toBe(expected);
    }
  });

  it('chaque version courante garde son empreinte tant que son numéro ne change pas', () => {
    for (const [id, expected] of Object.entries(CURRENT)) {
      const def = BUILTIN_METHODS.find((m) => `${m.key}@${m.version}` === id);
      expect(def, id).toBeDefined();
      expect(createHash('sha256').update(canonicalJson(def)).digest('hex'), id).toBe(expected);
    }
  });

  it('aucun numéro retiré n’est réutilisé ; les prochaines versions les dépassent', () => {
    const ids = BUILTIN_METHODS.map((m) => `${m.key}@${m.version}`);
    for (const id of RETIRED) expect(ids, id).not.toContain(id);
    for (const m of BUILTIN_METHODS) {
      const r = RETRACTION[m.key];
      if (!r) continue;
      const ok = compareSemver(m.version, r.current) <= 0 || compareSemver(m.version, r.maxRetired) > 0;
      expect(ok, `${m.key}@${m.version} : utiliser un numéro supérieur à ${r.maxRetired}`).toBe(true);
    }
  });

  it('toutes les versions fournies sont épinglées', () => {
    const pinned = new Set([...Object.keys(FROZEN), ...Object.keys(CURRENT), ...METHODES_EN_PREPARATION]);
    expect(BUILTIN_METHODS.map((m) => `${m.key}@${m.version}`).filter((id) => !pinned.has(id))).toEqual([]);
  });

  it('aucune version fournie en double', () => {
    const ids = BUILTIN_METHODS.map((m) => `${m.key}@${m.version}`);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
