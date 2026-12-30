'use client'

import { createContext, useContext, useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useLoadingActions } from '@/components/providers/loading'
import { restoreDeletedEvent } from '@/helpers/indexedDB'
import { takePendingDeleteUndo } from '@/lib/pendingDeleteUndo'

const DEFAULT_TOAST_DURATION = 5000

interface ToastAction {
  label: string
  onClick: () => void | Promise<void>
  keepLoading?: boolean
  dismissible?: boolean
}

interface ToastData {
  message: string
  action?: ToastAction
  durationMs: number
}

interface ToastContextValue {
  showToast: (
    message: string,
    action?: ToastAction,
    durationMs?: number,
  ) => void
}

const ToastContext = createContext<ToastContextValue | undefined>(undefined)

export const ToastProvider = ({ children }: { children: React.ReactNode }) => {
  const [toast, setToast] = useState<ToastData | null>(null)
  const [actionPending, setActionPending] = useState(false)
  const { startLoading, stopLoading } = useLoadingActions()

  useEffect(() => {
    if (!toast?.action?.keepLoading && !actionPending) return
    startLoading()
    return stopLoading
  }, [actionPending, startLoading, stopLoading, toast?.action])

  useEffect(() => {
    if (!toast) return
    const timeout = window.setTimeout(() => setToast(null), toast.durationMs)
    return () => window.clearTimeout(timeout)
  }, [toast])

  useEffect(() => {
    const pending = takePendingDeleteUndo()
    if (!pending) return

    // Restore the one-shot undo notice read from session storage after navigation.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setToast({
      message: 'Event deleted',
      durationMs: Math.min(
        DEFAULT_TOAST_DURATION,
        pending.expiresAt - Date.now(),
      ),
      action: {
        label: 'Undo',
        keepLoading: true,
        dismissible: true,
        onClick: async () => {
          try {
            await restoreDeletedEvent(pending.snapshot)
            setToast({
              message: 'Event restored',
              durationMs: DEFAULT_TOAST_DURATION,
            })
          } catch {
            setToast({
              message: 'Unable to restore event',
              durationMs: DEFAULT_TOAST_DURATION,
            })
          }
        },
      },
    })
  }, [])

  const showToast = (
    message: string,
    action?: ToastAction,
    durationMs = DEFAULT_TOAST_DURATION,
  ) =>
    setToast({
      message,
      action,
      durationMs,
    })

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      {toast && (
        <div className="fixed bottom-[max(0.5rem,env(safe-area-inset-bottom))] left-1/2 z-50 h-14 w-[calc(100%-1rem)] max-w-[1184px] -translate-x-1/2 overflow-hidden rounded-full border bg-background/95 p-1 text-sm shadow-lg backdrop-blur supports-[backdrop-filter]:bg-background/85">
          <div className="flex h-full items-center justify-between gap-2 px-3">
            <span role="status">{toast.message}</span>
            {toast.action && (
              <div className="flex shrink-0 items-center gap-1">
                <Button
                  type="button"
                  variant="link"
                  className="h-11 px-2"
                  onClick={async () => {
                    const action = toast.action
                    if (!action) return
                    setActionPending(action.keepLoading === true)
                    setToast(null)
                    try {
                      await action.onClick()
                    } finally {
                      setActionPending(false)
                    }
                  }}
                >
                  {toast.action.label}
                </Button>
                {toast.action.dismissible && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-11 rounded-full text-muted-foreground"
                    aria-label="Dismiss notification"
                    onClick={() => setToast(null)}
                  >
                    <X aria-hidden="true" />
                  </Button>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </ToastContext.Provider>
  )
}

export const useToast = () => {
  const context = useContext(ToastContext)
  if (!context) throw new Error('useToast must be used within ToastProvider')
  return context
}
