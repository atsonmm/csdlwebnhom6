import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { expect, test } from 'vitest'
import { COMPANY, POLICIES } from '@/constants/policies'
import Footer from './Footer'

test('contact block shows the shared mailbox and address, no hotline or registration number', () => {
  render(<MemoryRouter><Footer /></MemoryRouter>)
  expect(screen.getByRole('link', { name: COMPANY.email })).toHaveAttribute('href', `mailto:${COMPANY.email}`)
  expect(screen.getByRole('contentinfo')).toHaveTextContent(COMPANY.address)
  expect(screen.getByRole('contentinfo')).not.toHaveTextContent(/hotline|ĐKDN|đại diện/i)
})

test('no policy text has an unfilled contact detail', () => {
  expect(JSON.stringify(POLICIES)).not.toMatch(/undefined|hotline/i)
})
