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

/** Overlay chrome (Cameo / Draw) may call a narrow IPC set; the HTML guest may not. */
export function isTrustedUiIpcSender(
  sender: unknown,
  mainWebContents: unknown,
  overlayWebContents: unknown,
  mainDestroyed: boolean,
): boolean {
  if (isTrustedIpcSender(sender, mainWebContents, mainDestroyed)) return true
  if (!sender || !overlayWebContents) return false
  return sender === overlayWebContents
}
