import type { WorkspaceEntity, WorkspaceRegistry } from './dsh.js';

/**
 * The main directory of one registry Workspace, or undefined when it has none.
 *
 * DSH ≥ 0.4 no longer stores a directory on the Workspace: it owns an
 * Environment (`defaultEnvironmentId`) whose first `dir` resource is the main
 * directory, read through `registry.environments.mainDirectory(id)`. An older
 * registry still carries `path` and wins when present. Nothing here throws: a
 * Workspace whose directory cannot be read is simply not usable by the plugin.
 */
export function workspacePath(
  registry: Pick<WorkspaceRegistry, 'environments'> | undefined,
  workspace: Pick<WorkspaceEntity, 'path' | 'defaultEnvironmentId'>,
): string | undefined {
  if (typeof workspace.path === 'string' && workspace.path) return workspace.path;
  const environmentId = workspace.defaultEnvironmentId;
  if (!environmentId) return undefined;
  try {
    const path = registry?.environments?.mainDirectory(environmentId);
    return typeof path === 'string' && path ? path : undefined;
  } catch {
    return undefined;
  }
}
