// @vitest-environment jsdom

import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ListEvent } from './ListEvent'
import { LiveCounter } from '@/components/Counter'
import { calculateDuration } from '@/helpers/datetime/calculateTimeDiff'
import { EventListClock } from '@/components/Event/EventListClock'
import { PreviewPanel } from '@/components/Event/ListEvents'
import {
  ALL_TAG_ID,
  ANNIVERSARY_TAG_ID,
  UPCOMING_TAG_ID,
} from '@/helpers/indexedDB'
import type { Event, EventWithTags } from '@/types/event'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
}))

const counterText = (text: string) => (_: string, element: Element | null) =>
  element?.textContent === text &&
  Array.from(element.children).every((child) => child.textContent !== text)

const createEvent = (
  id: string,
  datetime: string,
  endDate?: string,
): Event => ({
  id,
  title: `Event ${id}`,
  datetime,
  ...(endDate ? { endDate } : {}),
  seconds: true,
  minutes: false,
  hours: false,
  days: false,
  months: false,
  years: false,
  createdAt: datetime,
  updatedAt: datetime,
})

const createEventWithTags = (id: string): EventWithTags => ({
  ...createEvent(id, '2025-01-01T00:00:00.000Z'),
  tags: [],
})

const ClockedCounters = () => {
  return (
    <>
      <LiveCounter event={createEvent('one', '2024-12-31T23:59:59.000Z')} />
      <LiveCounter event={createEvent('two', '2024-12-31T23:59:59.000Z')} />
    </>
  )
}

const ClockedCounter = () => {
  return (
    <LiveCounter event={createEvent('future', '2025-01-01T00:00:02.000Z')} />
  )
}

describe('EventListClock', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2025-01-01T00:00:00.000Z'))
  })

  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('uses one interval for multiple counters and updates them together', () => {
    render(
      <EventListClock>
        <ClockedCounters />
      </EventListClock>,
    )

    expect(vi.getTimerCount()).toBe(1)
    expect(screen.getAllByText(counterText('1s'))).toHaveLength(2)

    act(() => {
      vi.advanceTimersByTime(1000)
    })

    expect(screen.getAllByText(counterText('2s'))).toHaveLength(2)
  })

  it('updates a counter after a future datetime is reached', () => {
    render(
      <EventListClock>
        <ClockedCounter />
      </EventListClock>,
    )

    expect(screen.getByText(counterText('2s'))).toBeTruthy()

    act(() => {
      vi.advanceTimersByTime(3000)
    })

    expect(screen.getByText(counterText('1s'))).toBeTruthy()
  })

  it('counts time since completion after the event ends', () => {
    render(
      <EventListClock>
        <LiveCounter
          event={createEvent(
            'ended',
            '2024-01-01T00:00:00.000Z',
            '2024-12-31T23:59:59.000Z',
          )}
        />
      </EventListClock>,
    )

    expect(screen.getByText('Since completion')).toBeTruthy()
    expect(screen.getByText(counterText('1s'))).toBeTruthy()
    act(() => {
      vi.advanceTimersByTime(1000)
    })
    expect(screen.getByText(counterText('2s'))).toBeTruthy()
  })

  it('updates progress and switches to completed at the end', () => {
    render(
      <EventListClock>
        <ListEvent
          liveCounter
          event={{
            ...createEvent(
              'flight',
              '2024-12-31T23:59:58.000Z',
              '2025-01-01T00:00:02.000Z',
            ),
            tags: [],
          }}
        />
      </EventListClock>,
    )
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe(
      '50',
    )
    act(() => {
      vi.advanceTimersByTime(1000)
    })
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe(
      '75',
    )
    act(() => {
      vi.advanceTimersByTime(1000)
    })
    expect(screen.getByText('Duration · 4s')).toBeTruthy()
    expect(screen.getByText(counterText('0s'))).toBeTruthy()
    expect(screen.queryByRole('progressbar')).toBeNull()
    expect(screen.getByText('Since completion')).toBeTruthy()
  })

  it('calculates duration independently of the selected counter units', () => {
    const duration = calculateDuration(
      '2008-01-01T00:00:00.000Z',
      '2012-12-31T00:00:00.000Z',
    )

    expect(duration.years).toBe(4)
    expect(duration.months).toBe(11)
  })

  it('renders preview counters without live subscriptions', () => {
    const events = [createEventWithTags('preview')]
    const { rerender } = render(
      <EventListClock>
        <PreviewPanel events={events} />
      </EventListClock>,
    )

    expect(screen.getByText('Event preview')).toBeTruthy()
    expect(screen.getByText(counterText('0s'))).toBeTruthy()

    act(() => {
      vi.advanceTimersByTime(3000)
    })

    expect(screen.getByText(counterText('0s'))).toBeTruthy()
    expect(vi.getTimerCount()).toBe(1)

    rerender(
      <EventListClock>
        <PreviewPanel events={[createEventWithTags('preview')]} />
      </EventListClock>,
    )
    expect(screen.getByText(counterText('3s'))).toBeTruthy()
  })

  it('refreshes an upcoming preview when an event reaches its end boundary', () => {
    const event: EventWithTags = {
      ...createEvent(
        'ending',
        '2024-12-31T23:59:58.000Z',
        '2025-01-01T00:00:02.000Z',
      ),
      tags: [],
    }

    render(
      <EventListClock>
        <PreviewPanel events={[event]} activeTagId={UPCOMING_TAG_ID} />
      </EventListClock>,
    )

    expect(screen.getByText('Event ending')).toBeTruthy()

    act(() => {
      vi.advanceTimersByTime(2000)
    })

    expect(screen.queryByText('Event ending')).toBeNull()
  })

  it('updates the timeline preview marker at local midnight', () => {
    vi.setSystemTime(new Date(2026, 11, 31, 23, 59, 59))
    const events = [
      { ...createEvent('past', '2026-12-30T12:00:00'), tags: [] },
      { ...createEvent('future', '2027-01-02T12:00:00'), tags: [] },
    ]

    render(<PreviewPanel events={events} activeTagId={ALL_TAG_ID} />)

    expect(screen.getByText('Today · 31 Dec 2026')).toBeTruthy()
    act(() => {
      vi.advanceTimersByTime(1000)
    })
    expect(screen.getByText('Today · 1 Jan 2027')).toBeTruthy()
  })

  it('resyncs Today when the app becomes visible after a clock change', () => {
    vi.setSystemTime(new Date(2026, 11, 31, 23, 55))
    const visibility = vi.spyOn(document, 'visibilityState', 'get')
    const events = [
      { ...createEvent('past', '2026-12-30T12:00:00'), tags: [] },
      { ...createEvent('future', '2027-01-02T12:00:00'), tags: [] },
    ]

    render(<PreviewPanel events={events} activeTagId={ALL_TAG_ID} />)

    expect(screen.getByText('Today · 31 Dec 2026')).toBeTruthy()
    act(() => {
      visibility.mockReturnValue('hidden')
      document.dispatchEvent(new Event('visibilitychange'))
      vi.setSystemTime(new Date(2027, 0, 1, 0, 55))
      visibility.mockReturnValue('visible')
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(screen.getByText('Today · 1 Jan 2027')).toBeTruthy()
  })

  it('shows the local start date when it differs from the event-zone date', () => {
    const datetime = new Date('2026-12-31T12:30:00Z')
    const localYear = datetime.getFullYear()
    const event = {
      ...createEvent('New Year', datetime.toISOString()),
      tags: [],
      timeZone: localYear === 2027 ? 'UTC' : 'Pacific/Kiritimati',
    }

    render(<PreviewPanel events={[event]} activeTagId={ALL_TAG_ID} />)

    expect(
      screen.getByRole('heading', { name: String(localYear) }),
    ).toBeTruthy()
    expect(
      screen.getByText(localYear === 2027 ? /^31 Dec 2026/ : /^01 Jan 2027/),
    ).toBeTruthy()
    expect(
      screen.getByText(
        localYear === 2027
          ? /^Local start · 01 Jan 2027/
          : /^Local start · 31 Dec 2026/,
      ),
    ).toBeTruthy()
  })

  it('reorders an anniversary preview when an occurrence passes', () => {
    vi.setSystemTime(new Date(2024, 11, 31, 23, 59, 58))
    const anniversary = (id: string, datetime: string): EventWithTags => ({
      ...createEvent(id, datetime),
      dateOnly: true,
      anniversaryProgressEnabled: true,
      tags: [],
    })
    const events = [
      anniversary('new-year', '2000-01-01'),
      anniversary('day-after', '2000-01-02'),
    ]

    render(
      <EventListClock>
        <PreviewPanel events={events} activeTagId={ANNIVERSARY_TAG_ID} />
      </EventListClock>,
    )

    const titles = () =>
      screen.getAllByText(/^Event /).map((element) => element.textContent)
    expect(titles()).toEqual(['Event new-year', 'Event day-after'])
    expect(screen.getByText('Next anniversary · 01 Jan 2025')).toBeTruthy()
    expect(
      screen
        .getAllByRole('heading', { level: 2 })
        .map((node) => node.textContent),
    ).toEqual(['2025'])

    act(() => {
      vi.advanceTimersByTime(2000)
    })

    expect(titles()).toEqual(['Event day-after', 'Event new-year'])
    expect(screen.getByText('Next anniversary · 01 Jan 2026')).toBeTruthy()
    expect(
      screen
        .getAllByRole('heading', { level: 2 })
        .map((node) => node.textContent),
    ).toEqual(['2025', '2026'])
  })
})
