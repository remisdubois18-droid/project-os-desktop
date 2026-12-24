/**
 * Présentation commune d'un compte, d'un dossier, d'un agenda ou d'un canal relié (page « Connecteurs ») : le nom et l'état à
 * gauche, les gestes courants à droite, les gestes rares dans un menu « … », le reste dessous. Un trait sépare deux comptes,
 * aucun cadre (connectors-frise.css).
 */
import type { ReactNode } from 'react';
import type { ConnectorRemoteTest } from '../../../core/contracts/api/connectors';
import { CheckSign, Sign } from '../../components/icons';
import { MenuButton } from '../../components/Menu';

export interface RareGesture {
  label: string;
  onSelect: () => void;
}

export function AccountHead({ name, state, busy = false, rare = [], children }: { name: string; state?: ReactNode; busy?: boolean; rare?: readonly RareGesture[]; children?: ReactNode }) {
  return (
    <div className="connectors-account-head">
      <h3>
        {name} {state}
      </h3>
      <div className="connectors-actions">
        {children}
        {rare.length > 0 && (
          <MenuButton
            size="sm"
            bare
            floating
            label={<Sign kind="more" />}
            ariaLabel={`Autres gestes pour « ${name} »`}
            entries={rare.map((g) => ({ key: g.label, label: g.label, onSelect: g.onSelect, ...(busy ? { disabled: 'Un geste est en cours.' } : {}) }))}
          />
        )}
      </div>
    </div>
  );
}

/** Résultat d'un test : une ligne par étape, avec son signe. `mark` : repère des essais (`data-mail-test`, `data-m365-test`). */
export function TestResult({ test, mark }: { test: ConnectorRemoteTest; mark?: 'mail' | 'm365' }) {
  return (
    <ul className="connectors-lines small" aria-label="Résultat du test">
      {test.steps.map((s) => (
        <li key={s.label} {...(mark ? { [`data-${mark}-test`]: s.ok ? 'oui' : 'non' } : {})}>
          <CheckSign ok={s.ok} /> {s.label} : {s.detail}
        </li>
      ))}
    </ul>
  );
}
