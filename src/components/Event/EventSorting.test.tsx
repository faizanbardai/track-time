// @vitest-environment jsdom

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { IndexedDBProvider } from '@/components/providers/indexedDB'
import { LoadingProvider } from '@/components/providers/loading'
import { db, saveEvent } from '@/helpers/indexedDB'
import { ListEvents } from './ListEvents'

vi.mock('next/navigation', () => {
  const router = { replace: vi.fn() }
  const searchParams = new URLSearchParams()
  return {
    useRouter: () => router,
    usePathname: () => '/',
    useSearchParams: () => searchParams,
  }
})

vi.mock('./useActiveTagPeek', () => ({
  useActiveTagPeek: () => null,
}))

const renderList = () =>
  render(
    <LoadingProvider>
      <IndexedDBProvider>
        <ListEvents />
      </IndexedDBProvider>
    </LoadingProvider>,
  )

const eventTitles = (active: boolean) =>
  Array.from(
    screen
      .getByTestId('tag-swipe-surface')
      .querySelectorAll(`[aria-hidden="${!active}"] [data-slot="card-title"]`),
    (cardTitle) => cardTitle.textContent,
  )

beforeEach(async () => {
  await db.open()
})

afterEach(async () => {
  cleanup()
  vi.restoreAllMocks()
  localStorage.clear()
  await db.delete()
})

const displayUnits = {
  seconds: true,
  minutes: false,
  hours: false,
  days: false,
  months: false,
  years: false,
}

it('shares the event sort and restores the selected tag on launch', async () => {
  await saveEvent(
    {
      ...displayUnits,
      id: 'later',
      title: 'Later',
      datetime: '2027-06-01',
      dateOnly: true,
    },
    ['Travel', 'Work'],
  )
  await saveEvent(
    {
      ...displayUnits,
      id: 'earlier',
      title: 'Earlier',
      datetime: '2025-06-01',
      dateOnly: true,
    },
    ['Travel', 'Work'],
  )
  const travel = await db.tags.where('name').equals('Travel').first()
  expect(travel).toBeDefined()
  localStorage.setItem('track-time:event-sort-mode:all', 'desc')
  localStorage.setItem(`track-time:event-sort-mode:${travel?.id}`, 'user')

  const { unmount } = renderList()
  expect(
    await screen.findByRole('button', { name: /descending by start date/i }),
  ).toBeDefined()

  fireEvent.click(await screen.findByRole('button', { name: 'Travel' }))
  await waitFor(() => {
    expect(eventTitles(true)).toEqual(['Later', 'Earlier'])
    expect(eventTitles(false)).toEqual(['Later', 'Earlier'])
  })
  expect(screen.queryByLabelText(/^Reorder /)).toBeNull()

  fireEvent.click(
    screen.getByRole('button', { name: /descending by start date/i }),
  )
  expect(eventTitles(true)).toEqual(['Earlier', 'Later'])
  expect(eventTitles(false)).toEqual(['Earlier', 'Later'])

  fireEvent.click(screen.getByRole('button', { name: 'Work' }))
  expect(
    screen.getByRole('button', { name: 'Work' }).getAttribute('aria-pressed'),
  ).toBe('true')
  expect(eventTitles(true)).toEqual(['Earlier', 'Later'])

  unmount()
  renderList()
  expect(
    await screen.findByRole('button', { name: 'Work', pressed: true }),
  ).toBeDefined()
  expect(
    screen.getByRole('button', { name: /ascending by start date/i }),
  ).toBeDefined()
  await waitFor(() => expect(eventTitles(true)).toEqual(['Earlier', 'Later']))
})

it('loads All Events and keeps the saved selection when tag metadata is unavailable', async () => {
  await saveEvent(
    {
      ...displayUnits,
      id: 'existing',
      title: 'Existing event',
      datetime: '2025-06-01',
      dateOnly: true,
    },
    ['Work'],
  )
  const work = (await db.tags.where('name').equals('Work').first())!
  const selectionKey = 'track-time:active-tag-id'
  localStorage.setItem(selectionKey, work.id)
  vi.spyOn(db.tagOrder, 'get').mockRejectedValueOnce(
    new Error('Tag metadata unavailable'),
  )

  const { unmount } = renderList()
  expect(await screen.findByText('Existing event')).toBeTruthy()
  expect(screen.getByRole('alert').textContent).toContain(
    'Unable to load tags: Tag metadata unavailable',
  )
  expect(
    screen.getByRole('button', { name: 'Choose view: All events' }),
  ).toBeTruthy()
  expect(localStorage.getItem(selectionKey)).toBe(work.id)

  unmount()
  renderList()
  expect(
    await screen.findByRole('button', { name: 'Work', pressed: true }),
  ).toBeTruthy()
})
