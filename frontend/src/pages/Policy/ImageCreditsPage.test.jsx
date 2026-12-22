import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { expect, test } from 'vitest'
import CREDITS from '@/constants/imageCredits.json'
import ImageCreditsPage from './ImageCreditsPage'

test('every illustration lists its source, author and license (CC BY / BY-SA must link the license)', () => {
  render(<MemoryRouter><ImageCreditsPage /></MemoryRouter>)
  expect(screen.getAllByRole('listitem')).toHaveLength(CREDITS.length)
  for (const c of CREDITS) {
    expect(c.source).toMatch(/^https:\/\//)
    expect(c.author).toBeTruthy()
    if (c.license.startsWith('CC BY')) expect(c.licenseUrl).toMatch(/^https?:\/\/creativecommons\.org\//)
  }
})
