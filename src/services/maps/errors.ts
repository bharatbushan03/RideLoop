export type MapsErrorCode =
  | 'not_configured'
  | 'network'
  | 'api_error'
  | 'zero_results'
  | 'invalid_coordinates'
  | 'mock_disabled';

export class MapsApiError extends Error {
  readonly code: MapsErrorCode;
  readonly status?: string;

  constructor(code: MapsErrorCode, message: string, status?: string) {
    super(message);
    this.name = 'MapsApiError';
    this.code = code;
    this.status = status;
  }
}

export function mapsErrorMessage(error: unknown): string {
  if (error instanceof MapsApiError) {
    return error.message;
  }
  if (error instanceof Error) {
    return error.message;
  }
  return 'Maps request failed.';
}
