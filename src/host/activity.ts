/**
 * Which side currently drives one Session's conversation.
 *
 * `部分接收` uses this only for result-like notices: while the person is
 * working in WeCom, the result goes back to the WeCom chat that prompted it;
 * after a prompt from the DSH page (or another desktop-side prompt), their
 * WeCom chats stop receiving duplicate results until they speak from there
 * again. Questions and approvals ignore this hint and keep the existing rules.
 *
 * This is live routing state, not a user preference: it is deliberately kept
 * beside the running Host rather than in settings.json. After a restart a
 * Session is simply not known to be WeCom-active until the next WeCom prompt
 * or interaction answer marks it again.
 */
export interface ChannelActivity {
  readonly channel: 'wecom' | 'desktop';
  /** The WeCom chat that most recently took over; present only for `wecom`. */
  readonly chat?: string;
}

export interface ActivityTracker {
  /** A WeCom prompt or answer entered this Session from `chat`. */
  markWeCom(sessionId: string, chat: string): void;
  /** A prompt entered this Session from DSH itself, not from this plugin. */
  markDesktop(sessionId: string): void;
  /** Whether `chat` is the current WeCom-side owner of this Session. */
  activeFor(sessionId: string, chat: string): boolean;
  /** The current owner, or undefined for a Session untouched since startup. */
  current(sessionId: string): ChannelActivity | undefined;
}

export function createActivityTracker(): ActivityTracker {
  const active = new Map<string, ChannelActivity>();
  return {
    markWeCom(sessionId, chat) {
      active.set(sessionId, { channel: 'wecom', chat });
    },
    markDesktop(sessionId) {
      active.set(sessionId, { channel: 'desktop' });
    },
    activeFor(sessionId, chat) {
      const state = active.get(sessionId);
      return state?.channel === 'wecom' && state.chat === chat;
    },
    current(sessionId) {
      return active.get(sessionId);
    },
  };
}
