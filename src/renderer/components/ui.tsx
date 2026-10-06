/** Composants d'interface partagés (responsable : coordination). Les modules les réutilisent. */
import { cloneElement, isValidElement, useEffect, useId, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import type { ApiError } from '../api/client';
import { StatusIcon } from './icons';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';

export function Button({
  variant = 'secondary',
  size,
  className,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' }) {
  return <button type="button" className={['btn', `btn-${variant}`, size === 'sm' ? 'btn-sm' : '', className ?? ''].join(' ').trim()} {...rest} />;
}

export function Badge({ children, tone, title }: { children: ReactNode; tone?: string; title?: string }) {
  return (
    <span className={`badge ${tone ? `badge-${tone}` : ''}`} title={title}>
      {children}
    </span>
  );
}

export function Spinner({ label = 'Chargement…' }: { label?: string }) {
  return (
    <div className="spinner" role="status" aria-live="polite">
      <span className="spinner-dot" aria-hidden="true" />
      {label}
    </div>
  );
}

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty">
      <StatusIcon kind="empty" size="md" />
      <p className="empty-title">{title}</p>
      {children && <div className="empty-text">{children}</div>}
      {action && <div className="empty-action">{action}</div>}
    </div>
  );
}

export function ErrorBanner({ error, title }: { error: ApiError | { message: string } | null | undefined; title?: string }) {
  if (!error) return null;
  const issues = 'issues' in error ? error.issues : [];
  const reasons = 'reasons' in error ? error.reasons : [];
  const list = [...issues.map((i) => i.message), ...reasons];
  return (
    <div className="banner banner-error" role="alert">
      <StatusIcon kind="error" />
      <strong>{title ?? error.message}</strong>
      {title && <div>{error.message}</div>}
      {list.length > 0 && (
        <ul>
          {list.map((m, i) => (
            <li key={i}>{m}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function FormField({
  label,
  hint,
  error,
  required,
  children,
  htmlFor,
}: {
  label: string;
  hint?: string | undefined;
  error?: string | undefined;
  required?: boolean | undefined;
  children: ReactNode;
  htmlFor: string;
}) {
  // L'aide ou l'erreur est reliée au champ (`aria-describedby`) quand l'enfant est le champ lui-même (MC73-P-2) ;
  // une description déjà donnée par l'appelant est gardée en tête.
  const describedBy = error ? `${htmlFor}-error` : hint ? `${htmlFor}-hint` : undefined;
  let field = children;
  if (describedBy && isValidElement<{ id?: string; 'aria-describedby'?: string }>(children) && children.props.id === htmlFor) {
    const own = children.props['aria-describedby'];
    field = cloneElement(children, { 'aria-describedby': own ? `${own} ${describedBy}` : describedBy });
  }
  return (
    <div className={`form-field ${error ? 'has-error' : ''}`}>
      <label htmlFor={htmlFor}>
        {label}
        {required && <span className="required" aria-hidden="true"> *</span>}
      </label>
      {field}
      {hint && !error && (
        <div className="hint" id={`${htmlFor}-hint`}>
          {hint}
        </div>
      )}
      {error && (
        <div className="field-error" role="alert" id={`${htmlFor}-error`}>
          {error}
        </div>
      )}
    </div>
  );
}

export function Modal({
  title,
  onClose,
  children,
  footer,
  wide,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  const titleId = useId();
  const ref = useRef<HTMLDivElement>(null);
  const previous = useRef<Element | null>(null);

  useEffect(() => {
    previous.current = document.activeElement;
    const first = ref.current?.querySelector<HTMLElement>('input, textarea, select, button:not(.modal-close)');
    first?.focus();
    return () => (previous.current as HTMLElement | null)?.focus?.();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
      if (e.key === 'Tab' && ref.current) {
        const focusables = [...ref.current.querySelectorAll<HTMLElement>('button, input, select, textarea, a[href], [tabindex]:not([tabindex="-1"])')].filter(
          (el) => !el.hasAttribute('disabled'),
        );
        if (focusables.length === 0) return;
        const first = focusables[0]!;
        const last = focusables[focusables.length - 1]!;
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal ${wide ? 'modal-wide' : ''}`} role="dialog" aria-modal="true" aria-labelledby={titleId} ref={ref}>
        <header className="modal-header">
          <h2 id={titleId}>{title}</h2>
          <button type="button" className="modal-close" aria-label="Fermer" onClick={onClose}>
            ×
          </button>
        </header>
        <div className="modal-body">{children}</div>
        {footer && <footer className="modal-footer">{footer}</footer>}
      </div>
    </div>
  );
}

export function Tabs<K extends string>({
  tabs,
  active,
  onChange,
  label,
}: {
  tabs: { key: K; label: string }[];
  active: K;
  onChange: (key: K) => void;
  label: string;
}) {
  return (
    <div className="tabs" role="tablist" aria-label={label}>
      {tabs.map((t) => (
        <button
          key={t.key}
          type="button"
          role="tab"
          aria-selected={t.key === active}
          className={t.key === active ? 'tab active' : 'tab'}
          onClick={() => onChange(t.key)}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

/**
 * Onglets regroupés sous des intitulés visibles, sans défilement horizontal : une seule liste d'onglets qui passe
 * à la ligne si nécessaire ; les intitulés de groupe sont décoratifs (le nom de chaque onglet reste explicite).
 * Les groupes vides ne sont pas affichés.
 */
export function TabGroups<K extends string>({
  groups,
  active,
  onChange,
  label,
}: {
  groups: { key: string; label: string; tabs: { key: K; label: string }[] }[];
  active: K;
  onChange: (key: K) => void;
  label: string;
}) {
  return (
    <div className="tabs tab-groups" role="tablist" aria-label={label}>
      {groups
        .filter((g) => g.tabs.length > 0)
        .flatMap((g, i) => [
          <span key={`label:${g.key}`} className={i === 0 ? 'tab-group-label' : 'tab-group-label tab-group-next'} data-group={g.key} aria-hidden="true">
            {g.label}
          </span>,
          ...g.tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={t.key === active}
              className={t.key === active ? 'tab active' : 'tab'}
              onClick={() => onChange(t.key)}
            >
              {t.label}
            </button>
          )),
        ])}
    </div>
  );
}

/** Encart du tableau de bord d'un projet (noyau et modules, `FeatureModule.cockpitCards`). */
export function DashboardCard({
  title,
  count,
  tone,
  children,
  testId,
}: {
  title: string;
  count?: number | undefined;
  tone?: 'danger' | 'warning' | undefined;
  children: ReactNode;
  testId: string;
}) {
  return (
    <section className={`card cockpit-card ${tone ? `cockpit-${tone}` : ''}`} aria-labelledby={`${testId}-title`} data-cockpit={testId}>
      <h2 id={`${testId}-title`}>
        {title}
        {count !== undefined && <span className="cockpit-count">{count}</span>}
      </h2>
      {children}
    </section>
  );
}

export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' });
}
