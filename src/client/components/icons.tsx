/**
 * DSH's own icons, read by name at render time.
 *
 * The shell's primitives module is the only place these come from, and an
 * icon renamed in a later DSH must not blank the whole plugin page: a missing
 * export renders nothing, and the label beside it still says what the control
 * does.
 */
import * as primitives from '@deepseek-ai/dsh-client-ui-primitives';
import type { IconProps } from '@deepseek-ai/dsh-client-ui-primitives';
import type { ComponentType } from 'react';

function icon(name: string): ComponentType<IconProps> {
  function Icon(props: IconProps) {
    const Component = (primitives as unknown as Record<string, ComponentType<IconProps> | undefined>)[name];
    return Component ? <Component {...props} /> : null;
  }
  Icon.displayName = name;
  return Icon;
}

export const IconChevronRight = icon('IconChevronRightOutlineRegular');
export const IconPlus = icon('IconPlusOutlineRegular');
export const IconRefresh = icon('IconRefreshOutlineRegular');
export const IconTrash = icon('IconTrashOutlineRegular');
export const IconCopy = icon('IconCopyOutlineRegular');
export const IconPaperPlane = icon('IconPaperPlaneOutlineRegular');
export const IconCheck = icon('IconCheckOutlineRegular');
export const IconUser = icon('IconUserOutlineRegular');
export const IconUsers = icon('IconUsersOutlineRegular');
export const IconWarning = icon('IconWarningTriangleOutlineRegular');
export const IconOpen = icon('IconRightUpOutlineRegular');
export const IconFolder = icon('IconFolderOpenOutlineRegular');
export const IconShield = icon('IconShieldOutlineRegular');
export const IconThink = icon('IconThinkOutlineRegular');
export const IconAgentPreset = icon('IconAgentPresetOutlineRegular');

/**
 * Administrator: a person with a small star, drawn for this page (DSH has no
 * such glyph). Stroke follows `currentColor`, so a badge colors it.
 */
export function IconAdmin({ size = 14 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.2"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="6.5" cy="5.6" r="2.4" />
      <path d="M1.8 14c0-2.7 2.1-4.4 4.7-4.4 1.1 0 2.1.3 2.9.8" />
      <path d="m12.2 7.2.8 1.6 1.7.3-1.2 1.2.3 1.7-1.6-.8-1.6.8.3-1.7-1.2-1.2 1.7-.3Z" fill="currentColor" strokeWidth=".6" />
    </svg>
  );
}

/** The plugin's own mark (icon.svg), for display beside what the plugin adds to DSH's own lists. */
export function PluginMark({ size = 12 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <linearGradient id="wcb-mark-bg" x1="4" y1="4" x2="60" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#4f86ea" />
          <stop offset="1" stopColor="#07c160" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="60" height="60" rx="16" fill="url(#wcb-mark-bg)" />
      <path d="M13 27a11 11 0 0 1 11-11h16a11 11 0 0 1 11 11v2a11 11 0 0 1-11 11H22l-8 8v-8a11 11 0 0 1-1-2Z" fill="#ffffff" />
      <path d="M19 23h20" stroke="#4f86ea" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M33 18l6 5-6 5" fill="none" stroke="#4f86ea" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M45 33h-20" stroke="#07c160" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M31 28l-6 5 6 5" fill="none" stroke="#07c160" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
