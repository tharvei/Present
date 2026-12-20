/**
 * Privileged IPC must come from the Present main window — not a stray
 * webContents, subframe, or swapped renderer.
 */
export function isTrustedIpcSender(
  sender: unknown,
  mainWebContents: unknown,
  mainDestroyed: boolean,
): boolean {
  if (mainDestroyed || !mainWebContents || !sender) return false
  return sender === mainWebContents
}
