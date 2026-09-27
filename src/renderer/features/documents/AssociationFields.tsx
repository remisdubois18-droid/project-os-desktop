/**
 * Choix FACULTATIF d'une méthode et d'un type de document pour un modèle. « Aucune » laisse le modèle sans
 * association (bibliothèque, préparation) : il est conservé et pourra être associé plus tard.
 */
import { useEffect, useState } from 'react';
import type { MethodVersionSummary } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import { typesWithTrait } from '../../../core/domain/method-model';
import { compareSemver } from '../../../core/domain/semver';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { FormField } from '../../components/ui';

/** Version de référence de chaque méthode : dernière en service, sinon dernière retirée (dépréciée). */
export function useReferenceMethods() {
  return useQuery(async () => {
    const all = await call('methods.list');
    const byKey = new Map<string, MethodVersionSummary>();
    for (const m of all) {
      const cur = byKey.get(m.key);
      const better =
        !cur ||
        (m.status === 'published' && cur.status !== 'published') ||
        (m.status === cur.status && compareSemver(m.version, cur.version) > 0);
      if (better) byKey.set(m.key, m);
    }
    return [...byKey.values()].sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  }, []);
}

export interface Association {
  methodKey: string;
  typeKey: string;
}

export function AssociationFields({
  idPrefix,
  value,
  onChange,
  allowNone,
}: {
  idPrefix: string;
  value: Association | null;
  onChange: (a: Association | null) => void;
  allowNone: boolean;
}) {
  const methods = useReferenceMethods();
  const [def, setDef] = useState<MethodDefinition | null>(null);
  const method = methods.data?.find((m) => m.key === value?.methodKey);

  useEffect(() => {
    setDef(null);
    if (!method) return;
    let alive = true;
    void call('methods.get', { key: method.key, version: method.version }).then((r) => {
      if (!alive) return;
      setDef(r.definition);
      const types = typesWithTrait(r.definition, 'document');
      if (value && !types.some((t) => t.key === value.typeKey)) onChange({ methodKey: value.methodKey, typeKey: types[0]?.key ?? '' });
    });
    return () => {
      alive = false;
    };
  }, [method?.key, method?.version]);

  const docTypes = def ? typesWithTrait(def, 'document') : [];
  return (
    <>
      <FormField label="Méthode" htmlFor={`${idPrefix}-method`} hint={allowNone ? 'Facultatif : le modèle est conservé sans association et pourra être associé plus tard.' : undefined}>
        <select id={`${idPrefix}-method`} value={value?.methodKey ?? ''} onChange={(e) => onChange(e.target.value ? { methodKey: e.target.value, typeKey: '' } : null)}>
          {allowNone && <option value="">— Aucune (associer plus tard) —</option>}
          {!allowNone && !value && <option value="">— Choisir —</option>}
          {(methods.data ?? []).map((m) => (
            <option key={m.key} value={m.key}>
              {m.name} ({m.version}
              {m.status === 'deprecated' ? ', retirée du catalogue' : ''})
            </option>
          ))}
        </select>
      </FormField>
      {value && (
        <FormField label="Type de document" htmlFor={`${idPrefix}-type`}>
          <select id={`${idPrefix}-type`} value={value.typeKey} onChange={(e) => onChange({ methodKey: value.methodKey, typeKey: e.target.value })} disabled={docTypes.length === 0}>
            {docTypes.map((t) => (
              <option key={t.key} value={t.key}>
                {t.label}
              </option>
            ))}
          </select>
        </FormField>
      )}
      {value && def && docTypes.length === 0 && (
        <div className="banner banner-warning" role="status">
          Cette méthode n’a aucun type de document (trait « document ») : ajoutez-en un dans le Studio, ou gardez le modèle sans association.
        </div>
      )}
    </>
  );
}
