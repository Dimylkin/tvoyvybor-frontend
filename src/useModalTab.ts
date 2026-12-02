import { useEffect, type RefObject } from 'react'

const focusable = 'a[href], button, input:not([type="hidden"]), select, textarea, summary, [tabindex], [contenteditable="true"]'

export function isTopModal(root: HTMLElement | null): root is HTMLElement {
  return !!root && !root.closest('[hidden], [inert]') && !root.querySelector('[aria-modal="true"]')
}

export function useModalTab(dialog: RefObject<HTMLElement | null>, enabled = true) {
  useEffect(() => {
    if (!enabled) return
    const handle = (event: KeyboardEvent) => {
      const root = dialog.current
      if (event.key !== 'Tab' || event.defaultPrevented || !isTopModal(root)) return
      const controls = Array.from(root.querySelectorAll<HTMLElement>(focusable)).filter(element => {
        if (element.tabIndex < 0 || element.matches(':disabled') || element.closest('[hidden], [inert]')) return false
        const details = element.closest('details:not([open])')
        if (details && element !== details.querySelector(':scope > summary')) return false
        return element.checkVisibility?.({ visibilityProperty: true }) ?? true
      })
      const stops = controls.filter(element => {
        if (!(element instanceof window.HTMLInputElement) || element.type !== 'radio' || !element.name) return true
        const group = controls.filter((item): item is HTMLInputElement => item instanceof window.HTMLInputElement && item.type === 'radio' && item.name === element.name && item.form === element.form)
        return element === (group.find(item => item.checked) ?? group[0])
      })
      const index = stops.indexOf(document.activeElement as HTMLElement)
      const next = index < 0 ? (event.shiftKey ? stops.at(-1) : stops[0]) : stops[(index + (event.shiftKey ? -1 : 1) + stops.length) % stops.length]
      event.preventDefault()
      const target = next ?? root
      target.focus()
    }
    const keepFocus = (event: FocusEvent) => {
      const root = dialog.current
      if (isTopModal(root) && event.target instanceof window.Node && !root.contains(event.target)) root.focus()
    }
    window.addEventListener('keydown', handle)
    window.addEventListener('focusin', keepFocus)
    return () => {
      window.removeEventListener('keydown', handle)
      window.removeEventListener('focusin', keepFocus)
    }
  }, [dialog, enabled])
}
