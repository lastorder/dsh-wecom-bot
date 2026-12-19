/**
 * Building blocks shared by the page sections, modelled on DSH's own Plugin
 * Manager and Settings pages: a section is a title over whitespace, an object
 * is a settings card, a list is hairline rows, an edit happens in a recessed
 * editor, and details open in DSH's Modal with its own header and footer.
 */
import { useEffect, useRef, useState } from 'react';
import type { ReactNode, SelectHTMLAttributes } from 'react';
import { Button, Input, Modal, writeClipboard } from '@deepseek-ai/dsh-client-ui-primitives';
import type { BindingKind, ContextUsage, PermissionCatalogView, PermissionMode } from '../../shared/protocol.ts';
import { FULL_ACCESS_MODE } from '../../shared/protocol.ts';
import {
  BINDING_KIND_LABEL, contextLabel, contextLevel, formatTokens, needsRiskAcknowledgement, permissionLabel,
  type GroupFact,
} from '../model.ts';
import {
  IconAdmin, IconAgentPreset, IconCheck, IconChevronRight, IconCopy, IconFolder, IconShield, IconThink, IconUser, IconUsers, IconWarning,
} from './icons.tsx';

export function Section({ id, title, count, description, actions, children }: {
  /** Stable hook for tests and the preview script: `data-section`. */
  id: string;
  title: ReactNode;
  count?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section className="wcb-section" data-section={id}>
      <div className="wcb-section-head">
        <h4 className="wcb-section-title">{title}</h4>
        {count !== undefined && count !== '' && <span className="wcb-section-count">{count}</span>}
        {actions && <div className="wcb-section-actions">{actions}</div>}
      </div>
      {description && <p className="wcb-section-desc">{description}</p>}
      {children}
    </section>
  );
}

export function Notice({ tone, children }: { tone?: 'warning' | 'error'; children: ReactNode }) {
  return (
    <p className="wcb-notice" data-tone={tone ?? 'warning'} role="status">
      <span className="wcb-notice-icon" aria-hidden="true"><IconWarning size={14} /></span>
      <span>{children}</span>
    </p>
  );
}

/** Native select styled like DSH's settings selects; `compact` is the in-table size. */
export function Select({ className, compact, ...rest }: SelectHTMLAttributes<HTMLSelectElement> & { compact?: boolean }) {
  return <select {...rest} data-compact={compact ? '' : undefined} className={['wcb-select', className].filter(Boolean).join(' ')} />;
}

/** One stacked field: label above, control, then an error or a hint. */
export function Field({ label, hint, error, children }: {
  label: ReactNode;
  hint?: ReactNode;
  error?: string;
  children: ReactNode;
}) {
  return (
    <label className="wcb-field" data-invalid={error ? '' : undefined}>
      <span className="wcb-field-label">{label}</span>
      {children}
      {error ? <span className="wcb-error" role="alert">{error}</span> : hint && <span className="wcb-hint">{hint}</span>}
    </label>
  );
}

/** The recessed panel an inline edit happens in. */
export function Editor({ children }: { children: ReactNode }) {
  return <div className="wcb-editor">{children}</div>;
}

/** An editor's last line: a status message, an optional leading action, then the buttons. */
export function FormFooter({ message, tone, start, children }: {
  message?: ReactNode;
  tone?: 'error' | 'success' | 'dirty';
  start?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="wcb-footer">
      {start}
      <p className="wcb-footer-message" data-tone={tone} role="status">{message}</p>
      {children}
    </div>
  );
}

/** Labelled facts on one wrapping line, label quiet and value a step stronger. */
const FACT_ICON = { workspace: IconFolder, permission: IconShield, model: IconThink, preset: IconAgentPreset } as const;

/**
 * A group's facts on one line: an icon names each (the label is for screen
 * readers and the tooltip), the values sit side by side and the longest one
 * gives way with an ellipsis; the tooltip always carries the whole fact.
 */
export function FactLine({ facts }: { facts: readonly GroupFact[] }) {
  return (
    <span className="wcb-fact-line">
      {facts.map(fact => {
        const Icon = FACT_ICON[fact.key];
        return (
          <span className="wcb-fact" key={fact.key} data-fact={fact.key} data-tone={fact.tone} title={fact.title}>
            <span className="wcb-fact-icon" aria-hidden="true"><Icon size={13} /></span>
            <span className="wcb-sr">{fact.label}</span>
            <span className="wcb-fact-value">{fact.value}</span>
          </span>
        );
      })}
    </span>
  );
}

/**
 * A private chat and a group chat at a glance: blue person, amber group. An
 * administrator is the person's own avatar with the admin glyph in it — one
 * icon, not a person plus a badge; its name is the tooltip and the accessible
 * name.
 */
export function KindAvatar({ kind, admin }: { kind: BindingKind; admin?: boolean }) {
  if (admin && kind === 'user') {
    return (
      <span className="wcb-avatar" data-kind="user" data-admin="" role="img" aria-label="管理员" title="管理员">
        <IconAdmin size={15} />
      </span>
    );
  }
  return (
    <span className="wcb-avatar" data-kind={kind} aria-hidden="true">
      {kind === 'group' ? <IconUsers size={14} /> : <IconUser size={14} />}
    </span>
  );
}

/** A person's badge and name as one button that opens their details. */
export function PersonButton({ kind, name, label, admin, disabled, onClick }: {
  kind: BindingKind;
  name: string;
  /** Accessible name, e.g. `爱丽丝 的详情`. */
  label: string;
  /** An administrator's avatar carries the admin glyph. */
  admin?: boolean;
  disabled?: boolean;
  onClick(): void;
}) {
  return (
    <button type="button" className="wcb-person" aria-label={label} title={name} disabled={disabled} onClick={onClick}>
      <KindAvatar kind={kind} admin={admin} />
      <span className="wcb-person-name">{name}</span>
      <span className="wcb-person-chevron" aria-hidden="true"><IconChevronRight size={12} /></span>
    </button>
  );
}

/** Where no avatar is shown (the share picker): an administrator is the admin glyph alone, named for screen readers and as a tooltip. */
export function AdminBadge() {
  return (
    <span className="wcb-admin-badge" role="img" aria-label="管理员" title="管理员">
      <IconAdmin size={14} />
    </span>
  );
}

/** The ring's geometry is DSH's composer meter: a 14px viewBox, 2px stroke, radius 5.5. */
const RING_RADIUS = 5.5;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

/**
 * Context occupancy as DSH's own ring and percentage (the meter under its
 * composer); amber from 70%, red from 90%. The tooltip has `used / window`.
 */
export function ContextMeter({ context }: { context?: ContextUsage }) {
  if (!context) return null;
  const level = contextLevel(context);
  if (!context.window || !level) return <span className="wcb-meter-text" title={`上下文 ${contextLabel(context)}`}>{formatTokens(context.used)}</span>;
  const percent = Math.min(100, Math.round((context.used / context.window) * 100));
  return (
    <span className="wcb-meter" data-level={level} title={`上下文 ${contextLabel(context)}`}>
      <svg className="wcb-ring" viewBox="0 0 14 14" width="14" height="14" aria-hidden="true">
        <circle className="wcb-ring-track" cx="7" cy="7" r={RING_RADIUS} />
        <circle
          className="wcb-ring-fill" cx="7" cy="7" r={RING_RADIUS}
          strokeDasharray={`${(RING_CIRCUMFERENCE * percent) / 100} ${RING_CIRCUMFERENCE}`} transform="rotate(-90 7 7)"
        />
      </svg>
      <span className="wcb-meter-text">{percent}%</span>
    </span>
  );
}

export function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const copy = async (): Promise<void> => {
    if (!await writeClipboard(text)) return;
    setCopied(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 1500);
  };
  return (
    <button type="button" className="wcb-icon-button" aria-label={copied ? '已复制' : label} title={copied ? '已复制' : label}
      onClick={() => { void copy(); }}>
      {copied ? <IconCheck size={14} /> : <IconCopy size={14} />}
    </button>
  );
}

/**
 * DSH's Modal with this page's content conventions: the children stack with a
 * common gap, the actions go to the Modal's own footer, and the dialog keeps
 * DSH's padding (only its width is the page's).
 */
export function Dialog({ open, onClose, title, children, footer }: {
  open: boolean;
  onClose(): void;
  title: string;
  children?: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <Modal open={open} onClose={onClose} title={title} closeLabel="关闭" className="wcb-dialog" footer={footer}>
      <div className="wcb-dialog-body">{children}</div>
    </Modal>
  );
}

/**
 * DSH's Full access gate: a warning, and a box that has to be ticked before the
 * confirming button does anything. Cancelling (or closing) changes nothing.
 */
function RiskDialog({ open, scope, busy, onCancel, onConfirm }: {
  open: boolean;
  /** Whose access is widened, e.g. `本组的所有会话` or `这个会话`. */
  scope: string;
  busy?: boolean;
  onCancel(): void;
  onConfirm(): void;
}) {
  const [acknowledged, setAcknowledged] = useState(false);
  useEffect(() => { if (!open) setAcknowledged(false); }, [open]);
  return (
    <Dialog
      open={open} onClose={onCancel} title="确认启用完全权限？"
      footer={<>
        <Button variant="outline" size="sm" disabled={busy} onClick={onCancel}>取消</Button>
        <Button variant="primary" size="sm" className="wcb-danger-solid" disabled={busy || !acknowledged} onClick={onConfirm}>
          启用完全权限
        </Button>
      </>}
    >
      <Notice tone="warning">
        启用完全权限后，{scope}将减少确认步骤，并且可以直接执行更多操作，包括敏感操作、文件修改或外部命令。企业微信里的消息也会以这个权限运行。仅建议在你信任这些任务时使用。
      </Notice>
      <label className="wcb-check">
        <input type="checkbox" checked={acknowledged} disabled={busy} onChange={event => setAcknowledged(event.target.checked)} />
        <span>我已了解风险，并愿意继续</span>
      </label>
    </Dialog>
  );
}

/**
 * The group editor's Workspace-access select. Picking Full access never takes
 * effect on its own: the risk dialog opens first, and only its confirmation
 * calls `onChange`.
 */
export function PermissionSelect({ value, catalog, scope, disabled, label, onChange }: {
  /** The mode in effect; `custom`, `auto` and unknown presets are shown but never chosen. */
  value: string | undefined;
  catalog: PermissionCatalogView | undefined;
  /** What Full access would widen, for the risk dialog. */
  scope: string;
  disabled?: boolean;
  label: string;
  onChange(mode: PermissionMode): void;
}) {
  const [asking, setAsking] = useState<PermissionMode>();
  const modes = catalog?.modes ?? [];
  const known = value !== undefined && (modes as readonly string[]).includes(value);
  const choose = (next: string): void => {
    const mode = modes.find(item => item === next);
    if (!mode || mode === value) return;
    if (needsRiskAcknowledgement(mode)) setAsking(mode);
    else onChange(mode);
  };
  return (
    <>
      <Select
        value={value ?? ''}
        disabled={disabled || !catalog?.available || !modes.length}
        aria-label={label}
        title={catalog && !catalog.available ? '当前 DSH 没有权限模式服务，无法设置' : undefined}
        onChange={event => choose(event.target.value)}
      >
        {!value && <option value="" disabled>未知</option>}
        {value && !known && <option value={value} disabled>{permissionLabel(value)}（当前）</option>}
        {modes.map(mode => <option key={mode} value={mode}>{permissionLabel(mode)}</option>)}
      </Select>
      <RiskDialog
        open={asking === FULL_ACCESS_MODE}
        scope={scope}
        onCancel={() => setAsking(undefined)}
        onConfirm={() => { const mode = asking; setAsking(undefined); if (mode) onChange(mode); }}
      />
    </>
  );
}

/**
 * One setting as DSH's Settings pages lay it out: what it is (and one line on
 * what it does) on the left, its control on the right, never wrapping under it.
 */
export function SettingRow({ title, description, error, children }: {
  title: ReactNode;
  description?: ReactNode;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div className="wcb-setting" data-invalid={error ? '' : undefined}>
      <div className="wcb-setting-text">
        <span className="wcb-setting-title">{title}</span>
        {description && <span className="wcb-setting-desc">{description}</span>}
        {error && <span className="wcb-error" role="alert">{error}</span>}
      </div>
      <div className="wcb-setting-control">{children}</div>
    </div>
  );
}

/** One row of a dialog's facts list: label left, value or control right. */
export function FactRow({ label, mono, children }: { label: string; mono?: boolean; children: ReactNode }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd className={mono ? 'wcb-mono' : undefined}>{children}</dd>
    </div>
  );
}

/**
 * One person's details: what kind of principal it is, its WeCom id, and the
 * editable 备注 that replaces the id everywhere else. The note saves on blur
 * or Enter — it is Host state, applied at once like every routing edit.
 */
export function PersonDialog({
  open, onClose, title, kind, typeLabel, id, note, noteLabel, disabled, onNote, children, hint, error, footer,
}: {
  open: boolean;
  onClose(): void;
  title: string;
  kind: BindingKind;
  typeLabel?: string;
  id: string;
  note: string;
  noteLabel: string;
  disabled?: boolean;
  onNote(next: string): void;
  /** Extra fact rows (所属分组, …). */
  children?: ReactNode;
  hint?: ReactNode;
  error?: string;
  footer?: ReactNode;
}) {
  return (
    <Dialog open={open} onClose={onClose} title={title} footer={footer}>
      <dl className="wcb-facts">
        <FactRow label="类型">{typeLabel ?? BINDING_KIND_LABEL[kind]}</FactRow>
        <FactRow label="企业微信 ID" mono>{id}<CopyButton text={id} label="复制企业微信 ID" /></FactRow>
        <FactRow label="备注">
          <Input
            key={note}
            className="wcb-input"
            defaultValue={note}
            placeholder={id}
            disabled={disabled}
            aria-label={noteLabel}
            onBlur={event => {
              const next = event.target.value.trim();
              if (next !== note) onNote(next);
            }}
            onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); }}
          />
        </FactRow>
        {children}
      </dl>
      {hint && <p className="wcb-hint">{hint}</p>}
      {error && <p className="wcb-error" role="alert">{error}</p>}
    </Dialog>
  );
}

/** A confirmation step for a destructive edit that has no dialog of its own. */
export function ConfirmDialog({ open, title, children, confirmLabel, busy, error, onCancel, onConfirm }: {
  open: boolean;
  title: string;
  children?: ReactNode;
  confirmLabel: string;
  busy?: boolean;
  error?: string;
  onCancel(): void;
  onConfirm(): void;
}) {
  return (
    <Dialog
      open={open} onClose={onCancel} title={title}
      footer={<>
        <Button variant="outline" size="sm" disabled={busy} onClick={onCancel}>取消</Button>
        <Button variant="primary" size="sm" className="wcb-danger-solid" disabled={busy} onClick={onConfirm}>
          {busy ? '处理中…' : confirmLabel}
        </Button>
      </>}
    >
      {children}
      {error && <p className="wcb-error" role="alert">{error}</p>}
    </Dialog>
  );
}
