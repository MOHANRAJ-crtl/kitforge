import {useEffect, useRef} from 'react'

export function useDialogFocus(onClose) {
  const dialog = useRef(null)
  const close = useRef(onClose)
  useEffect(() => { close.current = onClose }, [onClose])
  useEffect(() => {
    const node = dialog.current
    const previous = document.activeElement
    node.focus()
    function onKey(event) {
      if (event.key === 'Escape') {
        event.preventDefault()
        close.current()
      }
      if (event.key !== 'Tab') return
      const controls = [...node.querySelectorAll('button, input, select, textarea, a[href], [tabindex="0"]')]
        .filter(control => !control.disabled && control.tabIndex >= 0 && control.getClientRects().length)
      const first = controls[0]
      const last = controls.at(-1)
      const active = document.activeElement
      if (!first || !controls.includes(active) || (event.shiftKey ? active === first : active === last)) {
        event.preventDefault()
        const next = event.shiftKey ? last : first
        next?.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      if (previous?.isConnected) previous.focus()
    }
  }, [])
  return dialog
}
