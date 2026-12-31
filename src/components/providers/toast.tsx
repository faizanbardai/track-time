'use client'

import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useLoadingActions } from '@/components/providers/loading'
import { restoreDeletedEvent } from '@/helpers/indexedDB'
import {
  queueDeletedEventExit,
  takePendingDeleteUndo,
} from '@/lib/pendingDeleteUndo'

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

export const ToastProvider = ({
  children,
  focusFallbackId,
}: {
  children: React.ReactNode
  focusFallbackId?: string
}) => {
  const [toast, setToast] = useState<ToastData | null>(null)
  const [actionPending, setActionPending] = useState(false)
  const toastRef = useRef<HTMLDivElement>(null)
  const previousFocus = useRef<HTMLElement | null>(null)
  const { startLoading, stopLoading } = useLoadingActions()

  useEffect(() => {
    if (!toast?.action?.keepLoading && !actionPending) return
    startLoading()
    return stopLoading
  }, [actionPending, startLoading, stopLoading, toast?.action])

  useEffect(() => {
    const element = toastRef.current
    if (!toast || !element) return

    let remainingMs = toast.durationMs
    let startedAt = 0
    let timeout: number | undefined
    const resume = () => {
      if (timeout !== undefined) return
      startedAt = performance.now()
      timeout = window.setTimeout(() => {
        setToast((current) => (current === toast ? null : current))
      }, remainingMs)
    }
    const handleFocusIn = (event: FocusEvent) => {
      const from = event.relatedTarget
      if (from instanceof Node && element.contains(from)) return
      previousFocus.current = from instanceof HTMLElement ? from : null

      if (timeout === undefined) return
      window.clearTimeout(timeout)
      timeout = undefined
      remainingMs = Math.max(0, remainingMs - (performance.now() - startedAt))
    }
    const handleFocusOut = (event: FocusEvent) => {
      const to = event.relatedTarget
      if (to instanceof Node && element.contains(to)) return
      resume()
    }

    element.addEventListener('focusin', handleFocusIn)
    element.addEventListener('focusout', handleFocusOut)
    if (!element.contains(document.activeElement)) resume()

    return () => {
      element.removeEventListener('focusin', handleFocusIn)
      element.removeEventListener('focusout', handleFocusOut)
      window.clearTimeout(timeout)
    }
  }, [toast])

  useEffect(() => {
    const pending = takePendingDeleteUndo()
    if (!pending) return
    queueDeletedEventExit(pending.snapshot)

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

  const closeToast = () => {
    const element = toastRef.current
    if (element?.contains(document.activeElement)) {
      const previous = previousFocus.current
      if (previous?.isConnected) previous.focus({ preventScroll: true })
      if (focusFallbackId && element.contains(document.activeElement)) {
        document.getElementById(focusFallbackId)?.focus({ preventScroll: true })
      }
    }
    setToast(null)
  }

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div
        ref={toastRef}
        className={
          toast
            ? 'fixed bottom-[max(0.5rem,env(safe-area-inset-bottom))] left-1/2 z-50 flex min-h-14 w-[calc(100%-1rem)] max-w-[1184px] -translate-x-1/2 items-center overflow-hidden rounded-[1.75rem] border bg-background/95 p-1 text-sm shadow-lg backdrop-blur supports-[backdrop-filter]:bg-background/85'
            : 'sr-only'
        }
      >
        <div className="flex w-full items-center justify-between gap-2 px-3">
          <span
            role="status"
            aria-atomic="true"
            className="min-w-0 wrap-anywhere"
          >
            {toast?.message}
            {toast?.action && (
              <span className="sr-only"> {toast.action.label} available.</span>
            )}
          </span>
          {toast && (toast.action || toast.dismissible) && (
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
                    closeToast()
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
                  onClick={closeToast}
                >
                  <X aria-hidden="true" />
                </Button>
              )}
            </div>
          )}
        </div>
      </div>
    </ToastContext.Provider>
  )
}

export const useToast = () => {
  const context = useContext(ToastContext)
  if (!context) throw new Error('useToast must be used within ToastProvider')
  return context
}
