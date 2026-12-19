import { useEffect, useRef } from 'react'

export default function Dialog({ title, children, onClose }) {
  const ref = useRef(null)
  useEffect(() => {
    const element = ref.current
    const priorFocus = document.activeElement
    element.showModal()
    return () => {
      element.close()
      if (priorFocus instanceof HTMLElement && priorFocus.isConnected) priorFocus.focus()
    }
  }, [])

  return (
    <dialog ref={ref} className="dialog" aria-labelledby="modal-title"
      onCancel={(event) => { event.preventDefault(); onClose() }}
    >
      <h2 id="modal-title">{title}</h2>
      {children}
    </dialog>
  )
}
