/**
 * Direction labels for the organization-centered ride model.
 * Stored values stay `to_miet` / `from_miet`; the screen shows the member's organization name.
 */

export type RideDirection = 'to_miet' | 'from_miet';

export function organizationDirectionName(organizationName?: string | null): string {
  const name = organizationName?.trim();
  return name ? (name.split(/\s+/)[0] ?? 'your organization') : 'your organization';
}

export function directionLabel(direction: RideDirection, organizationName?: string | null): string {
  const name = organizationDirectionName(organizationName).toUpperCase();
  return direction === 'from_miet' ? `FROM ${name}` : `TO ${name}`;
}

export function directionDescription(
  direction: RideDirection,
  organizationName?: string | null,
): string {
  const name = organizationDirectionName(organizationName);
  return direction === 'from_miet' ? `Going FROM ${name}` : `Going TO ${name}`;
}
