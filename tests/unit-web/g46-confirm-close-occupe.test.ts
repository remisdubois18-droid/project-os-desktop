/**
 * g46 (revue de V2-6) — pendant « Enregistrer et fermer » (`busy`), la fenêtre « Quitter sans enregistrer ? » ne se
 * referme ni par Échap, ni par la croix, ni par le fond, ni par « Continuer la saisie » : sinon la personne croit rester
 * et la fenêtre se ferme quand l'enregistrement aboutit. Hors de `busy`, tout reste possible.
 */
import { isValidElement, type ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { ConfirmClose } from '../../src/renderer/components/ui';

type Props = { onClose?: () => void; footer?: ReactElement };
const buttons = (el: ReactElement<Props>): ReactElement<{ children: unknown; disabled?: boolean; onClick?: () => void }>[] => {
  const kids = (el.props.footer as ReactElement<{ children: unknown }>).props.children;
  return (Array.isArray(kids) ? kids : [kids]).filter(isValidElement) as never;
};

describe('g46 : ConfirmClose pendant l’enregistrement', () => {
  it('busy : la fermeture (Échap, croix, fond) et « Continuer la saisie » ne font rien', () => {
    const onContinue = vi.fn();
    const el = ConfirmClose({ busy: true, onContinue, onDiscard: () => undefined, onSave: () => undefined }) as ReactElement<Props>;
    el.props.onClose?.();
    const cont = buttons(el).find((b) => b.props.children === 'Continuer la saisie');
    expect(cont?.props.disabled).toBe(true);
    expect(onContinue).not.toHaveBeenCalled();
  });
  it('hors enregistrement : Échap et « Continuer la saisie » ramènent au formulaire', () => {
    const onContinue = vi.fn();
    const el = ConfirmClose({ busy: false, onContinue, onDiscard: () => undefined }) as ReactElement<Props>;
    el.props.onClose?.();
    expect(onContinue).toHaveBeenCalledTimes(1);
    const cont = buttons(el).find((b) => b.props.children === 'Continuer la saisie');
    expect(cont?.props.disabled).toBeFalsy();
  });
  it('fiche devenue non modifiable : y revenir ou fermer, sans parler de continuer', () => {
    const el = ConfirmClose({ isLost: true, onContinue: () => undefined, onDiscard: () => undefined }) as ReactElement<Props>;
    expect(buttons(el).map((b) => b.props.children)).toEqual(['Revenir à la fiche', 'Fermer sans enregistrer']);
  });
});
