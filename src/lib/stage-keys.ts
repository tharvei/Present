/** Shared stage keyboard helpers — avoid tool buttons eating nav keys. */

export function isEditableKeyTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable) return true
  const tag = target.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT'
}

/**
 * Space/Enter on a focused <button> would both activate that control and, if we
 * also advance the deck, feel like a “double press” or a mystery slide jump
 * when Draw/Laser is focused after enabling the tool.
 */
export function shouldIgnoreStageNavKey(e: KeyboardEvent): boolean {
  if (isEditableKeyTarget(e.target)) return true
  if (e.key !== ' ' && e.key !== 'Enter') return false
  if (!(e.target instanceof HTMLElement)) return false
  return Boolean(e.target.closest('button, [role="button"], a[href]'))
}
