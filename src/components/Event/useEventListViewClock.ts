import { useEffect, useState } from 'react'
import dayjs from 'dayjs'
import type { EventWithTags } from '@/types/event'
import { getNextEventViewTransition } from '@/helpers/eventViews'

export const useEventListViewClock = (
  events: EventWithTags[],
  {
    upcoming = false,
    anniversary = false,
    trackDay = false,
  }: { upcoming?: boolean; anniversary?: boolean; trackDay?: boolean },
) => {
  const [transitionVersion, setTransitionVersion] = useState(0)
  const [now, setNow] = useState(() => dayjs())

  useEffect(() => {
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') {
        setTransitionVersion((version) => version + 1)
      }
    }

    document.addEventListener('visibilitychange', refreshWhenVisible)
    return () =>
      document.removeEventListener('visibilitychange', refreshWhenVisible)
  }, [])

  useEffect(() => {
    const current = dayjs().add(transitionVersion > 0 ? 1 : 0, 'millisecond')
    // Resync the clock when event boundaries or the selected view changes.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setNow(current)

    const nextEventTransition = getNextEventViewTransition(
      events,
      { upcoming, anniversary },
      current,
    )
    const nextDay =
      trackDay && events.length > 0
        ? current.add(1, 'day').startOf('day')
        : null
    const nextTransition =
      nextDay && (!nextEventTransition || nextDay.isBefore(nextEventTransition))
        ? nextDay
        : nextEventTransition
    if (!nextTransition) return

    const delay = Math.min(
      Math.max(nextTransition.valueOf() - Date.now(), 0),
      2_147_483_647,
    )
    const timeout = setTimeout(() => {
      setTransitionVersion((version) => version + 1)
    }, delay)

    return () => clearTimeout(timeout)
  }, [anniversary, events, trackDay, transitionVersion, upcoming])

  return now
}
