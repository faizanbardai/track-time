// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LoadingProvider, GlobalLoader } from './loading'
import { ToastProvider, useToast } from './toast'
import { storePendingDeleteUndo } from '@/lib/pendingDeleteUndo'
import type { DeletedEventSnapshot } from '@/helpers/indexedDB'

const restoreDeletedEventMock = vi.hoisted(() => vi.fn())

vi.mock('@/helpers/indexedDB', () => ({
  restoreDeletedEvent: restoreDeletedEventMock,
}))

const ToastTrigger = ({
  keepLoading = false,
  onUndo = () => undefined,
}: {
  keepLoading?: boolean
  onUndo?: () => void
}) => {
  const { showToast } = useToast()

  return (
    <button
      type="button"
      onClick={() =>
        showToast('Event deleted', {
          dismissible: true,
          durationMs: 5000,
          action: {
            label: 'Undo',
            keepLoading,
            onClick: onUndo,
          },
        })
      }
    >
      Show toast
    </button>
  )
}

const ToastTestApp = ({
  keepLoading,
  onUndo,
  showTrigger = true,
}: {
  keepLoading?: boolean
  onUndo?: () => void
  showTrigger?: boolean
}) => (
  <LoadingProvider>
    <ToastProvider focusFallbackId="app-content">
      <GlobalLoader />
      <main id="app-content" tabIndex={-1}>
        {showTrigger && (
          <ToastTrigger keepLoading={keepLoading} onUndo={onUndo} />
        )}
      </main>
    </ToastProvider>
  </LoadingProvider>
)

const renderToast = (keepLoading = false, onUndo?: () => void) =>
  render(<ToastTestApp keepLoading={keepLoading} onUndo={onUndo} />)

const isGlobalLoading = () =>
  document.querySelector('[aria-busy="true"]') !== null

const deletedEvent: DeletedEventSnapshot = {
  event: {
    id: 'event-1',
    title: 'Event',
    datetime: '2025-01-01',
    seconds: true,
    minutes: false,
    hours: false,
    days: false,
    months: false,
    years: false,
    createdAt: '2025-01-01',
    updatedAt: '2025-01-01',
  },
  orders: [],
}

describe('ToastProvider', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    restoreDeletedEventMock.mockClear()
  })

  afterEach(() => {
    cleanup()
    sessionStorage.clear()
    vi.useRealTimers()
  })

  it('keeps the global loader active for the actionable toast duration', () => {
    renderToast(true)

    fireEvent.click(screen.getByRole('button', { name: 'Show toast' }))
    expect(isGlobalLoading()).toBe(true)

    act(() => {
      vi.advanceTimersByTime(4999)
    })
    expect(isGlobalLoading()).toBe(true)

    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(isGlobalLoading()).toBe(false)
  })

  it('does not activate the global loader for an opt-out action', () => {
    renderToast()

    fireEvent.click(screen.getByRole('button', { name: 'Show toast' }))
    expect(isGlobalLoading()).toBe(false)
  })

  it('announces Undo in the status region that was present before deletion', () => {
    renderToast()
    const announcement = screen
      .getAllByRole('status')
      .find((status) => status.getAttribute('aria-atomic') === 'true')
    expect(announcement?.textContent).toBe('')

    fireEvent.click(screen.getByRole('button', { name: 'Show toast' }))

    expect(announcement?.textContent).toBe('Event deleted Undo available.')
  })

  it('pauses expiry while either toast button has focus and resumes with the remaining time', () => {
    renderToast()
    const trigger = screen.getByRole('button', { name: 'Show toast' })
    fireEvent.click(trigger)

    act(() => {
      vi.advanceTimersByTime(1000)
      screen.getByRole('button', { name: 'Undo' }).focus()
      vi.advanceTimersByTime(5000)
    })
    expect(screen.getByRole('button', { name: 'Undo' })).toBe(
      document.activeElement,
    )

    act(() => {
      screen.getByRole('button', { name: 'Dismiss notification' }).focus()
      vi.advanceTimersByTime(5000)
    })
    expect(screen.getByRole('button', { name: 'Dismiss notification' })).toBe(
      document.activeElement,
    )

    act(() => {
      trigger.focus()
      vi.advanceTimersByTime(3999)
    })
    expect(screen.getByText('Event deleted')).toBeTruthy()

    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(screen.queryByText('Event deleted')).toBeNull()
    expect(document.activeElement).toBe(trigger)
  })

  it('dismisses the delete notification immediately without undoing', () => {
    const undo = vi.fn()
    renderToast(true, undo)
    const trigger = screen.getByRole('button', { name: 'Show toast' })
    const dismiss = () =>
      screen.getByRole('button', { name: 'Dismiss notification' })
    act(() => {
      trigger.focus()
    })
    fireEvent.click(trigger)
    expect(isGlobalLoading()).toBe(true)

    act(() => {
      dismiss().focus()
    })
    fireEvent.click(dismiss())

    expect(screen.queryByText('Event deleted')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull()
    expect(isGlobalLoading()).toBe(false)
    expect(undo).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(trigger)
  })

  it('focuses the page content when the previous control was removed', () => {
    const { rerender } = renderToast()
    const trigger = screen.getByRole('button', { name: 'Show toast' })
    act(() => {
      trigger.focus()
    })
    fireEvent.click(trigger)
    const dismiss = screen.getByRole('button', { name: 'Dismiss notification' })
    act(() => {
      dismiss.focus()
    })

    rerender(<ToastTestApp showTrigger={false} />)
    fireEvent.click(dismiss)

    expect(document.activeElement).toBe(screen.getByRole('main'))
  })

  it('keeps loading until an opted-in action completes', async () => {
    let resolveAction: (() => void) | undefined
    const action = new Promise<void>((resolve) => {
      resolveAction = resolve
    })

    const ActionTrigger = () => {
      const { showToast } = useToast()
      return (
        <button
          type="button"
          onClick={() =>
            showToast('Event deleted', {
              action: {
                label: 'Undo',
                keepLoading: true,
                onClick: () => action,
              },
            })
          }
        >
          Show undo toast
        </button>
      )
    }

    render(
      <LoadingProvider>
        <ToastProvider>
          <GlobalLoader />
          <ActionTrigger />
        </ToastProvider>
      </LoadingProvider>,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Show undo toast' }))
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    expect(isGlobalLoading()).toBe(true)

    await act(async () => {
      resolveAction?.()
    })
    expect(isGlobalLoading()).toBe(false)
  })

  it.each(['dismissed', 'expired'])(
    'restores an offline deletion and clears the success notification when %s',
    async (end) => {
      restoreDeletedEventMock.mockResolvedValue(undefined)
      storePendingDeleteUndo(deletedEvent, Date.now() + 5000)

      renderToast()

      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
      })
      expect(restoreDeletedEventMock).toHaveBeenCalledWith(deletedEvent)
      expect(screen.getByText('Event restored')).toBeTruthy()

      if (end === 'dismissed') {
        fireEvent.click(
          screen.getByRole('button', { name: 'Dismiss notification' }),
        )
      } else {
        act(() => {
          vi.advanceTimersByTime(4999)
        })
        expect(screen.getByText('Event restored')).toBeTruthy()
        act(() => {
          vi.advanceTimersByTime(1)
        })
      }

      expect(screen.queryByText('Event restored')).toBeNull()
      expect(restoreDeletedEventMock).toHaveBeenCalledTimes(1)
    },
  )

  it('dismisses the error notification after an offline restore fails', async () => {
    restoreDeletedEventMock.mockRejectedValueOnce(new Error('Restore failed'))
    storePendingDeleteUndo(deletedEvent, Date.now() + 5000)
    renderToast()

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    })
    expect(screen.getByText('Unable to restore event')).toBeTruthy()

    fireEvent.click(
      screen.getByRole('button', { name: 'Dismiss notification' }),
    )

    expect(screen.queryByText('Unable to restore event')).toBeNull()
    expect(isGlobalLoading()).toBe(false)
    expect(restoreDeletedEventMock).toHaveBeenCalledTimes(1)
  })

  it('dismisses the offline delete notification after navigation', () => {
    storePendingDeleteUndo(deletedEvent, Date.now() + 5000)
    const { unmount } = renderToast()

    fireEvent.click(
      screen.getByRole('button', { name: 'Dismiss notification' }),
    )

    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull()
    expect(isGlobalLoading()).toBe(false)
    expect(restoreDeletedEventMock).not.toHaveBeenCalled()

    unmount()
    renderToast()
    expect(screen.queryByText('Event deleted')).toBeNull()
  })
})
