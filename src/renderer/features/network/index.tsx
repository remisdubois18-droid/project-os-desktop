/** Module d'interface « network » (D-749, D-750) : bandeau du proxy qui attend une identification. Sa carte est dans « Protection et mots de passe ». */
import type { FeatureModule } from '../types';
import { ProxyBanner } from '../../components/proxy-login';

export const networkFeature: FeatureModule = {
  id: 'network',
  moduleBanners: [{ key: 'proxy-login', order: 4, render: () => <ProxyBanner /> }],
};
