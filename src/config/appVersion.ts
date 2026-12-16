/**
 * Institutional Platform Versioning Policy:
 * - Minor updates (UI polish, small filters, tweaks): increment minor decimal (e.g., 2.0 -> 2.1 -> 2.2)
 * - Major updates (structural architecture, new core modules, hierarchy overhaul): increment major & reset minor to 0 (e.g., 2.1 -> 3.0)
 *
 * Release Log:
 * - 1.0: Initial multi-entity organizational chart platform with governance & audit trail
 * - 1.x: Live no-login Firestore sync, card cloning, fixed toolbar, 5 main departments & catalogs, affiliation analytics
 * - 2.0: 6-level official hierarchy with color coding, top-down tree ordering, direct subordinate (+) creation, acting/vacant highlights
 * - 2.1: Added header platform version badge next to last updated timestamp
 * - 2.2: Added interactive acting (المكلف) count & quick-filter chip inside the employment affiliation analytics bar
 * - 3.0: Flexible right/left/bottom card wire routing, unified editable database tables manager, top-down pyramid filter order, executive levels analytics & roster view, and fast differential cloud saving
 */
export const APP_VERSION = '3.0';

export type VersionBumpKind = 'minor' | 'major';

export function formatAppVersionLabel(version: string = APP_VERSION): string {
  return `الإصدار ${version}`;
}

export function bumpAppVersion(currentVersion: string, kind: VersionBumpKind): string {
  const match = /^\s*(\d+)\.(\d+)\s*$/.exec(currentVersion);
  const major = match ? Number(match[1]) : 1;
  const minor = match ? Number(match[2]) : 0;

  if (kind === 'major') {
    return `${major + 1}.0`;
  }
  return `${major}.${minor + 1}`;
}
