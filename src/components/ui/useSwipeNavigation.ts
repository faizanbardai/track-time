import {
  type MouseEvent as ReactMouseEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { type SwipeEventData, useSwipeable } from 'react-swipeable'

const TRACKING_DELTA = 8
const HORIZONTAL_INTENT_RATIO = 1.25
const COMMIT_DISTANCE_RATIO = 0.22
const MAX_COMMIT_DISTANCE = 120
const MIN_FLING_DISTANCE = 24
const COMMIT_VELOCITY = 0.45
const EDGE_RESISTANCE = 0.18
const SETTLE_DURATION = 260
const CLICK_SUPPRESSION_DURATION = 500
const INTERACTIVE_TARGET_SELECTOR =
  'a, button, input, label, select, textarea, [role="button"]:not([data-swipe-navigation-drag-surface]), [data-swipe-navigation-ignore]'

type SwipeDirection = 'next' | 'previous'

const prefersReducedMotion = () =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

export const hasHorizontalSwipeIntent = (absX: number, absY: number) =>
  absX >= absY * HORIZONTAL_INTENT_RATIO

export const shouldCompleteSwipe = (
  absX: number,
  absY: number,
  velocityX: number,
  viewportWidth: number,
) => {
  if (!hasHorizontalSwipeIntent(absX, absY)) return false

  const distanceThreshold = Math.min(
    viewportWidth * COMMIT_DISTANCE_RATIO,
    MAX_COMMIT_DISTANCE,
  )
  return (
    absX >= distanceThreshold ||
    (absX >= MIN_FLING_DISTANCE && Math.abs(velocityX) >= COMMIT_VELOCITY)
  )
}

export const getAdjacentKey = <T extends string>(
  keys: readonly T[],
  activeKey: T,
  direction: SwipeDirection,
) => {
  const activeIndex = keys.indexOf(activeKey)
  if (activeIndex === -1) return null

  const nextIndex = activeIndex + (direction === 'next' ? 1 : -1)
  return keys[nextIndex] ?? null
}

export const useSwipeNavigation = <T extends string>({
  activeKey,
  keys,
  onSelect,
  onSwipeCommit,
  disabled = false,
}: {
  activeKey: T
  keys: readonly T[]
  onSelect: (key: T) => void
  onSwipeCommit?: (key: T) => void
  disabled?: boolean
}) => {
  const pagerRef = useRef<HTMLElement | null>(null)
  const trackRef = useRef<HTMLDivElement>(null)
  const suppressClickRef = useRef(false)
  const clickSuppressionTimerRef = useRef<ReturnType<typeof setTimeout>>(null)
  const settleTimerRef = useRef<ReturnType<typeof setTimeout>>(null)
  const [isSettling, setIsSettling] = useState(false)

  const clearClickSuppressionTimer = useCallback(() => {
    if (clickSuppressionTimerRef.current !== null) {
      clearTimeout(clickSuppressionTimerRef.current)
      clickSuppressionTimerRef.current = null
    }
  }, [])

  useEffect(() => clearClickSuppressionTimer, [clearClickSuppressionTimer])

  const clearSettleTimer = useCallback(() => {
    if (settleTimerRef.current !== null) {
      clearTimeout(settleTimerRef.current)
      settleTimerRef.current = null
    }
  }, [])

  useEffect(() => clearSettleTimer, [clearSettleTimer])

  const updateTrack = useCallback(
    (offset: number | string, animate: boolean) => {
      const track = trackRef.current
      if (!track) return

      track.style.transition = animate
        ? `transform ${SETTLE_DURATION}ms cubic-bezier(0.22, 1, 0.36, 1)`
        : 'none'
      track.style.transform = `translate3d(${typeof offset === 'number' ? `${offset}px` : offset}, 0, 0)`
    },
    [],
  )

  useLayoutEffect(() => {
    clearSettleTimer()
    updateTrack(0, false)
    // Reset the gesture state when controlled navigation changes externally.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIsSettling(false)
  }, [activeKey, clearSettleTimer, disabled, updateTrack])

  const suppressNextClick = useCallback(() => {
    clearClickSuppressionTimer()
    suppressClickRef.current = true
    clickSuppressionTimerRef.current = setTimeout(() => {
      suppressClickRef.current = false
      clickSuppressionTimerRef.current = null
    }, CLICK_SUPPRESSION_DURATION)
  }, [clearClickSuppressionTimer])

  const isIgnoredTarget = useCallback((swipe: SwipeEventData) => {
    const target = swipe.event.target
    return (
      target instanceof Element &&
      Boolean(target.closest(INTERACTIVE_TARGET_SELECTOR))
    )
  }, [])

  const settleAtCenter = useCallback(() => {
    clearSettleTimer()
    if (prefersReducedMotion()) {
      updateTrack(0, false)
      setIsSettling(false)
      return
    }

    setIsSettling(true)
    updateTrack(0, true)
    settleTimerRef.current = setTimeout(() => {
      settleTimerRef.current = null
      updateTrack(0, false)
      setIsSettling(false)
    }, SETTLE_DURATION)
  }, [clearSettleTimer, updateTrack])

  const handleSwiping = useCallback(
    (swipe: SwipeEventData) => {
      if (disabled || isSettling || isIgnoredTarget(swipe)) return

      if (!hasHorizontalSwipeIntent(swipe.absX, swipe.absY)) {
        updateTrack(0, false)
        return
      }

      const direction: SwipeDirection = swipe.deltaX < 0 ? 'next' : 'previous'
      const adjacentKey = getAdjacentKey(keys, activeKey, direction)
      const offset = adjacentKey ? swipe.deltaX : swipe.deltaX * EDGE_RESISTANCE
      updateTrack(offset, false)
    },
    [activeKey, disabled, isIgnoredTarget, isSettling, keys, updateTrack],
  )

  const handleSwiped = useCallback(
    (swipe: SwipeEventData) => {
      if (disabled || isIgnoredTarget(swipe)) {
        updateTrack(0, false)
        return
      }

      if (!hasHorizontalSwipeIntent(swipe.absX, swipe.absY)) {
        updateTrack(0, false)
        return
      }

      suppressNextClick()
      const direction: SwipeDirection = swipe.deltaX < 0 ? 'next' : 'previous'
      const adjacentKey = getAdjacentKey(keys, activeKey, direction)
      const viewportWidth = pagerRef.current?.clientWidth ?? 0
      const shouldComplete =
        adjacentKey !== null &&
        viewportWidth > 0 &&
        shouldCompleteSwipe(
          swipe.absX,
          swipe.absY,
          swipe.vxvy[0],
          viewportWidth,
        )

      if (!shouldComplete || !adjacentKey) {
        settleAtCenter()
        return
      }

      if (prefersReducedMotion()) {
        updateTrack(0, false)
        onSwipeCommit?.(adjacentKey)
        onSelect(adjacentKey)
        return
      }

      clearSettleTimer()
      setIsSettling(true)
      // SwipePager defines the same CSS step for panel placement and settling.
      updateTrack(
        direction === 'next'
          ? 'calc(-1 * var(--swipe-step))'
          : 'var(--swipe-step)',
        true,
      )
      onSwipeCommit?.(adjacentKey)
      settleTimerRef.current = setTimeout(() => {
        settleTimerRef.current = null
        updateTrack(0, false)
        setIsSettling(false)
        onSelect(adjacentKey)
      }, SETTLE_DURATION)
    },
    [
      activeKey,
      clearSettleTimer,
      disabled,
      isIgnoredTarget,
      keys,
      onSelect,
      onSwipeCommit,
      settleAtCenter,
      suppressNextClick,
      updateTrack,
    ],
  )

  const swipeHandlers = useSwipeable({
    delta: TRACKING_DELTA,
    onSwiped: handleSwiped,
    onSwiping: handleSwiping,
    preventScrollOnSwipe: false,
    trackMouse: false,
    trackTouch: true,
  })
  const swipeRef = swipeHandlers.ref
  const cancelSwipe = useCallback(() => {
    clearSettleTimer()
    updateTrack(0, false)
    setIsSettling(false)
  }, [clearSettleTimer, updateTrack])
  const setPagerRef = useCallback(
    (element: HTMLElement | null) => {
      pagerRef.current = element
      swipeRef(element)
    },
    [swipeRef],
  )

  const onClickCapture = useCallback(
    (event: ReactMouseEvent<HTMLElement>) => {
      if (!suppressClickRef.current) return

      event.preventDefault()
      event.stopPropagation()
      suppressClickRef.current = false
      clearClickSuppressionTimer()
    },
    [clearClickSuppressionTimer],
  )

  return {
    bind: {
      ...swipeHandlers,
      ref: setPagerRef,
      onClickCapture,
      onTouchCancel: cancelSwipe,
    },
    cancel: cancelSwipe,
    isSettling,
    trackRef,
  }
}
