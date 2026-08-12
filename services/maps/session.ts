/** Session token groups Places Autocomplete + Details for billing. */
export function createPlacesSessionToken(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 11)}`;
}
