export function formatPilotLabel(pilotName: string): string {
  return pilotName.trim().length > 0 ? pilotName.trim() : 'GREENCOMMUTE Closed Pilot';
}

export function initialsFromName(name: string | null | undefined): string {
  if (!name || name.trim().length === 0) {
    return 'RL';
  }

  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] ?? '';
  const second = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? '') : '';
  const initials = `${first}${second}`.toUpperCase();
  return initials.length > 0 ? initials : 'RL';
}
