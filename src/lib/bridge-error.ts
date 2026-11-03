/** Strip Electron invoke wrapper so banners show the underlying message. */
export function formatBridgeError(err: unknown, fallback = 'Something went wrong.'): string {
  const raw = err instanceof Error ? err.message : typeof err === 'string' ? err : fallback
  return raw
    .replace(/^Error invoking remote method '[^']+':\s*/i, '')
    .replace(/^Error:\s*/i, '')
    .trim() || fallback
}

export function isKeynoteFileName(fileName: string): boolean {
  return /\.key$/i.test(fileName)
}
