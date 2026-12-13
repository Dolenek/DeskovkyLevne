export function collectDistinctImages(
  sources: (string | null | undefined)[],
  sanitize: (source?: string | null) => string | null,
): string[];
