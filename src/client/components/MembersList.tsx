import { useRef, useState } from 'react';
import { Button, StateDot } from '@deepseek-ai/dsh-client-ui-primitives';
import type { BridgeStateView, GroupMemberView, GroupView, NotifyMode, StoreOp } from '../../shared/protocol.ts';
import { useStoreApply } from '../hooks.ts';
import {
  SESSION_STATE_LABEL, effortLabel, modelName, permissionLabel, presetLabel, removeMember, sessionActivity, setLabel,
  setNotifyMode, updateMember,
} from '../model.ts';
import type { OpenSession } from '../types.ts';
import { IconAgentPreset, IconOpen, IconShield, IconThink } from './icons.tsx';
import { ContextMeter, FactRow, PersonButton, PersonDialog, Select } from './ui.tsx';

/**
 * A group's members as read-only one-line rows, aligned in columns: who, the
 * Session they talk to (a dot says whether it is running), then — right
 * beside it — the model it runs, the access it runs under and how full its
 * context is; a Session that has not run yet says so once instead. Clicking the Session opens it in DSH, where
 * its model, reasoning effort and permission are changed; the name opens the
 * person (note, group, notices). Long names and titles give way with an
 * ellipsis (the tooltip has them whole), so nothing scrolls sideways in the
 * Settings panel.
 */
export function MembersList({ group, groups, state, disabled, onChanged, onOpenSession }: {
  group: GroupView;
  groups: readonly GroupView[];
  state: BridgeStateView | undefined;
  disabled: boolean;
  onChanged(): void;
  onOpenSession?: OpenSession;
}) {
  return (
    <ul className="wcb-members" aria-label={`${group.name} 的成员`}>
      {group.members.map(member => (
        <MemberRow
          key={`${member.key}:${member.sessionId}`}
          member={member}
          group={group}
          groups={groups}
          state={state}
          disabled={disabled}
          onChanged={onChanged}
          onOpenSession={onOpenSession}
        />
      ))}
    </ul>
  );
}

const MEMBER_FACT_ICON = { permission: IconShield, model: IconThink, preset: IconAgentPreset } as const;

/**
 * One fact about a member's Session, in the order and with the icons of the
 * group's own fact line (权限, 模型, Agent 预设). The label is for screen
 * readers; a value the Host could not read says 未记录 instead of vanishing.
 */
function MemberFact({ kind, text, title, differs }: {
  kind: keyof typeof MEMBER_FACT_ICON;
  text: string;
  title: string;
  differs?: boolean;
}) {
  const Icon = MEMBER_FACT_ICON[kind];
  const label = { permission: '工作区权限', model: '模型', preset: 'Agent 预设' }[kind];
  return (
    <span className={`wcb-member-fact wcb-member-${kind}`} data-fact={kind} data-differs={differs ? '' : undefined} title={title}>
      <span className="wcb-member-icon" aria-hidden="true"><Icon size={12} /></span>
      <span className="wcb-sr">{label}</span>
      <span className="wcb-member-text" data-empty={text ? undefined : ''}>{text || '未记录'}</span>
    </span>
  );
}

/** What a member without a usable Session will get, in words. */
function pendingSessionText(member: GroupMemberView): string {
  return member.sessionState === 'auto'
    ? '下一条消息时新建会话'
    : `${SESSION_STATE_LABEL[member.sessionState]}，下一条消息时新建`;
}

function MemberRow({ member, group, groups, state, disabled, onChanged, onOpenSession }: {
  member: GroupMemberView;
  group: GroupView;
  groups: readonly GroupView[];
  state: BridgeStateView | undefined;
  disabled: boolean;
  onChanged(): void;
  onOpenSession?: OpenSession;
}) {
  const [details, setDetails] = useState(false);
  const [navigationError, setNavigationError] = useState<string>();
  const pending = useRef(false);
  const write = useStoreApply(onChanged);
  const blocked = disabled || Boolean(write.busy);
  const usable = Boolean(member.sessionId) && (member.sessionState === 'bound' || member.sessionState === 'blank');
  const name = member.displayName;
  const title = member.sessionTitle || '未命名会话';
  const catalog = state?.models;
  const activity = sessionActivity(member);
  // What the Session runs with: the model (and effort) of its last or next
  // request, the Workspace access it runs under, and how full its context is.
  // A Session that has not run yet has none of them, and says so once.
  const model = [modelName(catalog, member.sessionModel), effortLabel(catalog, member.sessionModel)].filter(Boolean).join(' · ');
  const permission = member.sessionPermission ? permissionLabel(member.sessionPermission) : '';
  const differs = Boolean(member.sessionPermission) && member.sessionPermission !== group.permission;
  const preset = member.sessionPreset ? presetLabel(state?.presets, member.sessionPreset) : '';
  const unused = member.sessionState === 'blank' && !member.sessionContext;

  const apply = async (ops: StoreOp[]): Promise<unknown> => {
    if (disabled || pending.current) return undefined;
    pending.current = true;
    try { return await write.apply(member.key, ops); }
    finally { pending.current = false; }
  };

  const open = async (): Promise<void> => {
    setNavigationError(undefined);
    try {
      if (!onOpenSession) throw new Error('DSH 会话导航暂不可用，请刷新页面后重试。');
      await onOpenSession(member.sessionId);
    } catch (cause) {
      setNavigationError(cause instanceof Error ? cause.message : String(cause));
    }
  };

  const error = details ? undefined : write.error ?? navigationError;

  return (
    <li className="wcb-member" aria-busy={Boolean(write.busy)}>
      <span className="wcb-identity">
        <PersonButton kind={member.kind} name={name} label={`${name} 的详情`} admin={member.admin} disabled={blocked} onClick={() => setDetails(true)} />
      </span>
      {usable ? (
        <>
          <button
            type="button" className="wcb-session-link" data-running={member.sessionRunning ? '' : undefined}
            title={`${activity} · 在 DSH 中打开「${title}」\n会话 ID：${member.sessionId}`}
            aria-label={`打开 ${name} 的会话「${title}」`}
            onClick={() => { void open(); }}
          >
            <StateDot state={member.sessionRunning ? 'ongoing' : 'idle'} size={8} />
            <span className="wcb-sr">{activity}</span>
            <span className="wcb-session-title">{title}</span>
            <span className="wcb-session-open" aria-hidden="true"><IconOpen size={12} /></span>
          </button>
          <span className="wcb-member-facts">
          {unused ? (
            <span className="wcb-member-unused" title="会话还没有运行过；第一条消息之后这里会显示权限、模型、Agent 预设和上下文占用。">尚未运行</span>
          ) : (
            <>
              <MemberFact
                kind="permission" text={permission} differs={differs}
                title={permission ? `工作区权限：${permission}${differs ? `（与分组的「${permissionLabel(group.permission)}」不同）` : ''}` : '没有读取到这个会话的权限'}
              />
              <MemberFact kind="model" text={model} title={model ? `模型：${model}` : '没有读取到这个会话的模型记录'} />
              <MemberFact kind="preset" text={preset} title={preset ? `Agent 预设：${preset}` : '没有读取到这个会话的 Agent 预设'} />
              <span className="wcb-member-context">{member.sessionContext && <ContextMeter context={member.sessionContext} />}</span>
            </>
          )}
          </span>
        </>
      ) : <span className="wcb-member-pending">{pendingSessionText(member)}</span>}
      {error && <p className="wcb-error" role="alert">{error}</p>}
      <PersonDialog
        open={details}
        onClose={() => { if (!pending.current) setDetails(false); }}
        title={name}
        kind={member.kind}
        id={member.id}
        note={member.label}
        noteLabel={`${member.id} 的备注`}
        disabled={blocked}
        onNote={next => { void apply([setLabel(member.key, next)]); }}
        hint="备注会代替企业微信 ID 显示，也会标在 DSH 会话列表里；移出分组后仍保留。切换分组时，目标分组里有 TA 之前的会话就恢复，否则下一条消息新建。"
        error={write.error}
        footer={<>
          <RemoveMember member={member} disabled={blocked} onApply={apply} />
          <Button variant="primary" size="sm" onClick={() => { if (!pending.current) setDetails(false); }}>完成</Button>
        </>}
      >
        {member.kind === 'user' && (
          <FactRow label="企业微信通知">
            <NotifySelect
              value={member.notifyMode ?? 'all'} disabled={blocked} label={`${member.id} 的企业微信通知偏好`}
              onChange={mode => { void apply([setNotifyMode(member.id, mode)]); }}
            />
          </FactRow>
        )}
        <FactRow label="所属分组">
          <Select
            value={group.id} disabled={blocked} aria-label={`${member.id} 的所属分组`}
            onChange={event => {
              const groupId = event.target.value;
              if (!groupId || groupId === group.id) return;
              void apply([updateMember(member.key, { groupId })]);
            }}
          >
            {groups.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </Select>
        </FactRow>
      </PersonDialog>
    </li>
  );
}

/** One person's automatic-notice preference; the same three choices as `/notify`. */
export function NotifySelect({ value, disabled, label, compact, onChange }: {
  value: NotifyMode;
  disabled?: boolean;
  label: string;
  compact?: boolean;
  onChange(mode: NotifyMode): void;
}) {
  return (
    <Select
      compact={compact} value={value} disabled={disabled} aria-label={label}
      onChange={event => {
        const mode = event.target.value as NotifyMode;
        if (mode !== value) onChange(mode);
      }}
    >
      <option value="all">全部接收</option>
      <option value="interactive">部分接收（企业微信接管时收结果）</option>
      <option value="none">完全不接收</option>
    </Select>
  );
}

/** 移出分组, confirmed in place inside the person dialog's footer. */
function RemoveMember({ member, disabled, onApply }: {
  member: GroupMemberView;
  disabled: boolean;
  onApply(ops: StoreOp[]): Promise<unknown>;
}) {
  const [confirming, setConfirming] = useState(false);
  return confirming ? (
    <span className="wcb-footer-start">
      <Button variant="ghost" size="sm" disabled={disabled} onClick={() => setConfirming(false)}>取消</Button>
      <Button variant="outline" size="sm" className="wcb-danger" disabled={disabled}
        onClick={() => { void onApply([removeMember(member.key)]); }}>
        确认移出「{member.displayName}」
      </Button>
    </span>
  ) : (
    <Button variant="outline" size="sm" className="wcb-danger wcb-footer-start" disabled={disabled} onClick={() => setConfirming(true)}>
      移出分组
    </Button>
  );
}
