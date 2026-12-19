/** Session-list decoration: the operator's note for whoever owns the Session. */
import { useSyncExternalStore } from 'react';
import type { SessionOwnerStore } from '../session-owners.ts';
import { PluginMark } from './icons.tsx';

export interface SessionOwnerSlotProps {
  readonly sessionId: string;
  readonly owners: SessionOwnerStore;
}

function useOwnerLabel(owners: SessionOwnerStore, sessionId: string): string | undefined {
  const view = useSyncExternalStore(owners.subscribe, owners.getSnapshot, owners.getSnapshot);
  return view.owners[sessionId];
}

/**
 * Compact trailing pill in a sidebar Session row: the plugin's mark, then the
 * note. Display only — DSH gives a plugin no way to open its own Settings
 * section from here, so the mark is not a link.
 */
export function SessionOwnerRowMark({ sessionId, owners }: SessionOwnerSlotProps) {
  const label = useOwnerLabel(owners, sessionId);
  if (!label) return null;
  return (
    <span className="wcb-session-owner" title={`标记：${label}`} aria-label={`会话标记：${label}`}>
      <span className="wcb-session-owner-icon"><PluginMark size={12} /></span>
      <span className="wcb-session-owner-text">{label}</span>
    </span>
  );
}

/** Full note in the Session hover card, where a truncated pill can be read in full. */
export function SessionOwnerHoverMark({ sessionId, owners }: SessionOwnerSlotProps) {
  const label = useOwnerLabel(owners, sessionId);
  if (!label) return null;
  return (
    <div className="wcb-session-owner-hover">
      <span className="wcb-session-owner-icon"><PluginMark size={12} /></span>
      <span>用户：{label}</span>
    </div>
  );
}
