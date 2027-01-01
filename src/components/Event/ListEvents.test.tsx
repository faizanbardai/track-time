// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import dayjs from 'dayjs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import type { EventWithTags } from '@/types/event'
import {
  ALL_TAG_ID,
  ANNIVERSARY_TAG_ID,
  TODAY_TAG_ID,
  UPCOMING_TAG_ID,
} from '@/helpers/indexedDB'
import { getEventsForView, type EventSortMode } from '@/helpers/eventViews'
import { ListEvents } from './ListEvents'

const mockedUseListEvents = vi.hoisted(() => vi.fn())
const viewNow = dayjs('2026-12-16T12:00:00')

vi.mock('./useListEvents', () => ({
  useListEvents: mockedUseListEvents,
}))

vi.mock('./EventListClock', () => ({
  EventListClock: ({ children }: { children: ReactNode }) => children,
  useEventListClock: () => viewNow,
}))

vi.mock('./ListEvent', () => ({
  MemoizedListEvent: ({ event }: { event: EventWithTags }) => (
    <p>{event.title}</p>
  ),
}))

vi.mock('@/components/Event/EventBottomBar', () => ({
  EventBottomBar: () => null,
}))

vi.mock('@/components/providers/settings', () => ({
  useSettings: () => ({ showTimelineDividers: true }),
}))

const event: EventWithTags = {
  id: 'event-1',
  title: 'Loaded event',
  datetime: '2025-01-01',
  seconds: true,
  minutes: false,
  hours: false,
  days: false,
  months: false,
  years: false,
  createdAt: '2025-01-01',
  updatedAt: '2025-01-01',
  tags: [],
}

const makeEvent = (
  id: string,
  datetime: string,
  extra: Partial<EventWithTags> = {},
): EventWithTags => ({
  ...event,
  id,
  title: id,
  datetime,
  createdAt: datetime,
  updatedAt: datetime,
  ...extra,
})

const renderEventsView = (
  activeTagId: string,
  events: EventWithTags[],
  sortMode: EventSortMode = 'asc',
) => {
  mockedUseListEvents.mockReturnValue({
    activeTagId,
    initialLoading: false,
    tagLoading: false,
    viewNow,
    events: getEventsForView(
      events,
      {
        upcoming: activeTagId === UPCOMING_TAG_ID,
        anniversary: activeTagId === ANNIVERSARY_TAG_ID,
        sortMode,
      },
      viewNow,
    ),
    eventsByTag: { [activeTagId]: events },
    tags: [{ id: activeTagId, name: activeTagId }],
    selectTag: vi.fn(),
    sortMode,
    toggleSortMode: vi.fn(),
    todayAvailable: true,
    todayError: null,
    error: null,
  })

  return render(<ListEvents />)
}

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

describe('ListEvents', () => {
  it('keeps the empty All view stationary and enables swipes once events exist', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    const selectTag = vi.fn()
    const listState = {
      activeTagId: ALL_TAG_ID,
      initialLoading: false,
      tagLoading: false,
      viewNow,
      events: [],
      eventsByTag: { [ALL_TAG_ID]: [], [UPCOMING_TAG_ID]: [] },
      tags: [
        { id: ALL_TAG_ID, name: 'All' },
        { id: UPCOMING_TAG_ID, name: 'Upcoming' },
      ],
      selectTag,
      sortMode: 'asc',
      error: null,
    }
    mockedUseListEvents.mockReturnValue(listState)
    const { rerender } = render(<ListEvents />)
    const surface = screen.getByTestId('tag-swipe-surface')
    const track = surface.firstElementChild as HTMLElement
    const centeredTransform = track.style.transform
    Object.defineProperty(surface, 'clientWidth', { value: 390 })

    const startSwipe = () => {
      fireEvent.touchStart(surface, {
        touches: [{ clientX: 320, clientY: 100 }],
      })
      fireEvent.touchMove(surface, {
        touches: [{ clientX: 100, clientY: 100 }],
      })
    }
    const endSwipe = () => {
      fireEvent.touchEnd(surface, {
        changedTouches: [{ clientX: 100, clientY: 100 }],
      })
    }

    startSwipe()
    expect(track.style.transform).toBe(centeredTransform)
    endSwipe()
    expect(selectTag).not.toHaveBeenCalled()
    expect(
      screen.getByRole('link', { name: 'Create your first event' }),
    ).toBeTruthy()

    mockedUseListEvents.mockReturnValue({
      ...listState,
      events: [event],
      eventsByTag: { ...listState.eventsByTag, [ALL_TAG_ID]: [event] },
    })
    rerender(<ListEvents />)
    startSwipe()
    expect(track.style.transform).toContain('-220px')
    endSwipe()
    expect(selectTag).toHaveBeenCalledWith(UPCOMING_TAG_ID)
  })

  it('keeps loaded events visible when a recoverable error is present', () => {
    mockedUseListEvents.mockReturnValue({
      activeTagId: 'all',
      initialLoading: false,
      tagLoading: false,
      viewNow,
      events: [event],
      eventsByTag: { all: [event] },
      tags: [{ id: ALL_TAG_ID, name: 'All' }],
      selectTag: vi.fn(),
      sortMode: 'asc',
      error: 'Unable to preload events for an adjacent tag',
    })

    render(<ListEvents />)

    expect(screen.getByText('Loaded event').textContent).toBe('Loaded event')
    expect(screen.getByRole('alert').textContent).toContain(
      'Unable to preload events for an adjacent tag',
    )
  })

  it('places All Events year and Today dividers by event start date', () => {
    const past = makeEvent('Past event', '2025-12-15T12:00:00')
    const future = makeEvent('Future event', '2027-01-10T12:00:00')
    const { container } = renderEventsView(ALL_TAG_ID, [past, future])

    expect(
      screen
        .getAllByRole('heading', { level: 2 })
        .map((heading) => heading.textContent),
    ).toEqual(['2025', '2027'])
    const content = container.textContent ?? ''
    expect(content.indexOf('Past event')).toBeLessThan(
      content.indexOf('Today · 16 Dec 2026'),
    )
    expect(content.indexOf('Today · 16 Dec 2026')).toBeLessThan(
      content.indexOf('Future event'),
    )
  })

  it('places Upcoming Today by start date, including an ongoing event', () => {
    const ongoing = makeEvent('Ongoing', '2026-12-10T12:00:00', {
      endDate: '2026-12-20T12:00:00',
    })
    const future = makeEvent('Upcoming', '2026-12-17T12:00:00')
    const { container } = renderEventsView(UPCOMING_TAG_ID, [ongoing, future])
    const content = container.textContent ?? ''

    expect(content.indexOf('Ongoing')).toBeLessThan(
      content.indexOf('Today · 16 Dec 2026'),
    )
    expect(content.indexOf('Today · 16 Dec 2026')).toBeLessThan(
      content.indexOf('Upcoming'),
    )
  })

  it('uses next-occurrence years and sort direction in Anniversary', () => {
    const december = makeEvent('December anniversary', '2022-12-18', {
      dateOnly: true,
      anniversaryProgressEnabled: true,
    })
    const spring = makeEvent('Spring anniversary', '2026-06-10', {
      dateOnly: true,
      anniversaryProgressEnabled: true,
    })
    const { container } = renderEventsView(
      ANNIVERSARY_TAG_ID,
      [december, spring],
      'desc',
    )

    expect(
      screen
        .getAllByRole('heading', { level: 2 })
        .map((heading) => heading.textContent),
    ).toEqual(['2027', '2026'])
    expect(screen.queryByText('2022')).toBeNull()
    expect(screen.queryByText('Today · 16 Dec 2026')).toBeNull()
    expect(container.textContent).toBe(
      '2027Spring anniversary2026December anniversary',
    )
  })

  it('keeps date-sorted tag timelines chronological around Today', () => {
    const past = makeEvent('Tagged past', '2025-12-15T12:00:00')
    const future = makeEvent('Tagged future', '2027-01-10T12:00:00')
    const { container } = renderEventsView('travel', [past, future], 'asc')
    const content = container.textContent ?? ''

    expect(content.indexOf('Tagged past')).toBeLessThan(
      content.indexOf('Today · 16 Dec 2026'),
    )
    expect(content.indexOf('Today · 16 Dec 2026')).toBeLessThan(
      content.indexOf('Tagged future'),
    )
  })

  it.each([
    ['asc', '2025Past2026Today · 16 Dec 2026All dayEarlyLate'],
    ['desc', '2026LateEarlyAll dayToday · 16 Dec 20262025Past'],
  ] as const)(
    'places the local day boundary in the correct year in %s order',
    (sortMode, expected) => {
      const { container } = renderEventsView(
        ALL_TAG_ID,
        [
          makeEvent('Early', '2026-12-16T08:00:00'),
          makeEvent('Past', '2025-12-15T12:00:00'),
          makeEvent('All day', '2026-12-16', { dateOnly: true }),
          makeEvent('Late', '2026-12-16T18:00:00'),
        ],
        sortMode,
      )

      expect(container.textContent).toBe(expected)
    },
  )

  it('groups differently zoned events by the same local calendar as Today', () => {
    const { container } = renderEventsView(ALL_TAG_ID, [
      makeEvent('Ahead', dayjs('2026-12-31T23:00:00').toISOString(), {
        timeZone: 'Pacific/Kiritimati',
      }),
      makeEvent('Local', '2026-12-31T23:30:00'),
    ])

    expect(container.textContent).toBe('2026AheadLocal')
  })

  it('omits Today at the descending edge when Upcoming has only future events', () => {
    const later = makeEvent('Later event', '2027-01-21T12:00:00')
    const sooner = makeEvent('Sooner event', '2026-12-17T14:30:00')
    renderEventsView(UPCOMING_TAG_ID, [later, sooner], 'desc')

    expect(screen.queryByText('Today · 16 Dec 2026')).toBeNull()
    expect(screen.getByText('Later event')).toBeDefined()
    expect(screen.getByText('Sooner event')).toBeDefined()
  })

  it('places Today between future and ongoing rows in descending Upcoming', () => {
    const future = makeEvent('Future event', '2027-01-21T12:00:00')
    const ongoing = makeEvent('Ongoing event', '2026-12-10T12:00:00', {
      endDate: '2026-12-20T12:00:00',
    })
    const { container } = renderEventsView(
      UPCOMING_TAG_ID,
      [future, ongoing],
      'desc',
    )
    const content = container.textContent ?? ''

    expect(content.indexOf('Future event')).toBeLessThan(
      content.indexOf('Today · 16 Dec 2026'),
    )
    expect(content.indexOf('Today · 16 Dec 2026')).toBeLessThan(
      content.indexOf('Ongoing event'),
    )
  })

  it('omits Today when an All Events timeline contains only past events', () => {
    renderEventsView(ALL_TAG_ID, [
      makeEvent('Past one', '2025-01-01'),
      makeEvent('Past two', '2026-01-01'),
    ])

    expect(screen.queryByText('Today · 16 Dec 2026')).toBeNull()
  })

  it('keeps Today view free of redundant timeline dividers', () => {
    renderEventsView(TODAY_TAG_ID, [makeEvent('Today event', '2026-12-16')])

    expect(screen.getByText('Today event')).toBeDefined()
    expect(screen.queryByText('Today · 16 Dec 2026')).toBeNull()
    expect(screen.queryByRole('heading', { level: 2 })).toBeNull()
  })
})
