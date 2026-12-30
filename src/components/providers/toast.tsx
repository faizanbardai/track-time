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
}

interface ToastOptions {
  action?: ToastAction
  dismissible?: boolean
  durationMs?: number
}

interface ToastData extends ToastOptions {
  message: string
  durationMs: number
}

interface ToastContextValue {
  showToast: (message: string, options?: ToastOptions) => void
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
      dismissible: true,
      durationMs: Math.min(
        DEFAULT_TOAST_DURATION,
        pending.expiresAt - Date.now(),
      ),
      action: {
        label: 'Undo',
        keepLoading: true,
        onClick: async () => {
          try {
            await restoreDeletedEvent(pending.snapshot)
            setToast({
              message: 'Event restored',
              dismissible: true,
              durationMs: DEFAULT_TOAST_DURATION,
            })
          } catch {
            setToast({
              message: 'Unable to restore event',
              dismissible: true,
              durationMs: DEFAULT_TOAST_DURATION,
            })
          }
        },
      },
    })
  }, [])

  const showToast = (
    message: string,
    { durationMs = DEFAULT_TOAST_DURATION, ...options }: ToastOptions = {},
  ) =>
    setToast({
      ...options,
      message,
      durationMs,
    })

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      {toast && (
        <div className="fixed bottom-[max(0.5rem,env(safe-area-inset-bottom))] left-1/2 z-50 flex min-h-14 w-[calc(100%-1rem)] max-w-[1184px] -translate-x-1/2 items-center overflow-hidden rounded-[1.75rem] border bg-background/95 p-1 text-sm shadow-lg backdrop-blur supports-[backdrop-filter]:bg-background/85">
          <div className="flex w-full items-center justify-between gap-2 px-3">
            <span role="status" className="min-w-0 wrap-anywhere">
              {toast.message}
            </span>
            {(toast.action || toast.dismissible) && (
              <div className="flex shrink-0 items-center gap-1">
                {toast.action && (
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
                )}
                {toast.dismissible && (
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
