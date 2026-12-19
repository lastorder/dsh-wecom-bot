import { useEffect, useState } from 'react';
import { Button, Input, Switch } from '@deepseek-ai/dsh-client-ui-primitives';
import type { JournalInfo, StoreSettings } from '../../shared/protocol.ts';
import { useStoreSettingsSave } from '../hooks.ts';
import { advancedSlice, settingsPatch, validateAdvanced } from '../model.ts';
import { IconChevronRight } from './icons.tsx';
import { CopyButton, Field, FormFooter, SettingRow } from './ui.tsx';

/**
 * 高级设置 (folded): the private-deployment endpoint and the JSONL journal.
 *
 * Both live in the store's settings block, laid out as DSH's settings rows. The endpoint is half of the
 * connection, so saving it is the one edit on the page that reconnects the
 * Bot; the journal fields are adopted by the running Bot in place. The section
 * therefore keeps an explicit 保存 and writes one patch for the fields that moved.
 */
/** 1800000 → 30 分钟, 5400000 → 90 分钟, 90000 → 1.5 分钟. */
function minutesText(ms: number): string {
  return `${Math.round(ms / 600) / 100} 分钟`;
}

/** A number with its unit after it, as the control of a setting row. */
function NumberInput({ label, value, unit, min, max, disabled, onChange }: {
  label: string; value: number | ''; unit: string; min: number; max: number; disabled: boolean; onChange(value: number): void;
}) {
  return (
    <span className="wcb-number-row">
      <Input
        className="wcb-number"
        type="number" min={min} max={max} step={1}
        value={value}
        disabled={disabled}
        aria-label={label}
        onChange={event => onChange(Number(event.target.value))}
      />
      <span>{unit}</span>
    </span>
  );
}

/** Milliseconds shown as minutes (two decimals at most). */
const toMinutes = (ms: number): number | '' => (Number.isFinite(ms) ? Math.round(ms / 600) / 100 : '');

export function AdvancedSection({ settings, journal, disabled, onChanged }: {
  settings: StoreSettings | undefined;
  journal: JournalInfo | undefined;
  disabled: boolean;
  onChanged(): void;
}) {
  const stored = advancedSlice(settings);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(() => advancedSlice(settings));
  const [attempted, setAttempted] = useState(false);
  const save = useStoreSettingsSave(onChanged);
  const patch = settingsPatch(draft, stored);
  const dirty = Object.keys(patch).length > 0;
  const errors = attempted ? validateAdvanced(draft) : {};

  // Rebase on the store's copy whenever its values move, keyed by the values so
  // a poll repeating what this section already shows leaves the draft alone.
  const storedKey = JSON.stringify(stored);
  useEffect(() => { setDraft(advancedSlice(settings)); }, [storedKey]);

  const summary = [
    stored.wsUrl ? '自定义接入地址' : '默认接入地址',
    `审批 ${minutesText(stored.approvalTimeoutMs)}内有效`,
    `提问 ${minutesText(stored.answerTimeoutMs)}内有效`,
    stored.logEnabled ? `对话日志保留 ${stored.logRetentionDays} 天` : '对话日志已关闭',
  ].join(' · ');
  const message = save.error ?? (dirty ? '有未保存的更改' : save.saved ? '已保存。' : undefined);
  const tone = save.error ? 'error' : dirty ? 'dirty' : save.saved ? 'success' : undefined;

  return (
    <section className="wcb-section" data-section="advanced">
      <div className="wcb-section-head">
        <button type="button" className="wcb-section-toggle" aria-expanded={open} onClick={() => setOpen(value => !value)}>
          <span className="wcb-chevron" aria-hidden="true"><IconChevronRight size={14} /></span>
          <h4 className="wcb-section-title">高级设置</h4>
          <span className="wcb-section-summary">{summary}</span>
        </button>
      </div>
      {open && (
        <div className="wcb-card">
          <div className="wcb-card-body">
            <Field
              label="WebSocket 地址"
              error={errors.wsUrl}
              hint="留空使用企业微信默认地址，仅私有化部署需要填写（wss://）。保存这一项会重新连接机器人。"
            >
              <Input
                className="wcb-input"
                value={draft.wsUrl}
                placeholder="wss://openws.work.weixin.qq.com"
                spellCheck={false}
                disabled={disabled}
                aria-label="WebSocket 地址"
                onChange={event => setDraft(current => ({ ...current, wsUrl: event.target.value }))}
              />
            </Field>
          </div>
          <SettingRow
            title="审批有效期"
            description="企业微信里的审批卡片多久内可以点「批准 / 拒绝」；超时后仍可在 DSH 页面处理。"
            error={errors.approvalTimeoutMs}
          >
            <NumberInput label="审批有效期（分钟）" unit="分钟" min={1} max={1440} value={toMinutes(draft.approvalTimeoutMs)} disabled={disabled}
              onChange={minutes => setDraft(current => ({ ...current, approvalTimeoutMs: Math.round(minutes * 60_000) }))} />
          </SettingRow>
          <SettingRow
            title="提问有效期"
            description="Agent 提问后，企业微信里可以回答多久；超时后退回 DSH 页面回答。"
            error={errors.answerTimeoutMs}
          >
            <NumberInput label="提问有效期（分钟）" unit="分钟" min={1} max={1440} value={toMinutes(draft.answerTimeoutMs)} disabled={disabled}
              onChange={minutes => setDraft(current => ({ ...current, answerTimeoutMs: Math.round(minutes * 60_000) }))} />
          </SettingRow>
          <SettingRow
            title="对话日志"
            description="每条企业微信消息写一行 JSONL，Secret 等敏感字段已脱敏。"
          >
            <Switch checked={draft.logEnabled} disabled={disabled} label="记录对话日志"
              onChange={next => setDraft(current => ({ ...current, logEnabled: next }))} />
          </SettingRow>
          {draft.logEnabled && (
            <SettingRow title="日志保留" description={journal?.directory && (
              <span className="wcb-path" title={journal.file}>
                <span className="wcb-path-text">{journal.directory}</span>
                <CopyButton text={journal.directory} label="复制日志目录" />
              </span>
            )} error={errors.logRetentionDays}>
              <NumberInput label="日志保留天数" unit="天" min={1} max={365} value={draft.logRetentionDays} disabled={disabled}
                onChange={days => setDraft(current => ({ ...current, logRetentionDays: days }))} />
            </SettingRow>
          )}
          <div className="wcb-card-body">
            <FormFooter message={message} tone={tone}>
              {dirty && <Button variant="ghost" size="sm" disabled={save.saving}
                onClick={() => { setDraft(advancedSlice(settings)); setAttempted(false); }}>放弃</Button>}
              <Button variant="primary" size="sm" disabled={disabled || save.saving || !dirty}
                onClick={() => {
                  setAttempted(true);
                  if (Object.keys(validateAdvanced(draft)).length) return;
                  void save.save(patch);
                }}>
                {save.saving ? '保存中…' : '保存'}
              </Button>
            </FormFooter>
          </div>
        </div>
      )}
    </section>
  );
}
