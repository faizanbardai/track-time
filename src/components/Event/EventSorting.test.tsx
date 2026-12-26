// @vitest-environment jsdom

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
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

afterEach(async () => {
  cleanup()
  localStorage.clear()
  await db.delete()
})

it('shares the event sort and restores the selected tag on launch', async () => {
  const fields = {
    seconds: true,
    minutes: false,
    hours: false,
    days: false,
    months: false,
    years: false,
  }
  await saveEvent(
    {
      ...fields,
      id: 'later',
      title: 'Later',
      datetime: '2027-06-01',
      dateOnly: true,
    },
    ['Travel', 'Work'],
  )
  await saveEvent(
    {
      ...fields,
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
