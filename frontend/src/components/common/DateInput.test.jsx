import { useState } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import DateInput from './DateInput'

const seen = vi.fn()
function Box({ start = '' }) {
  const [v, setV] = useState(start)
  return (
    <>
      <DateInput aria-label="Từ ngày" value={v} onChange={(x) => { seen(x); setV(x) }} />
      <button type="button" onClick={() => setV('')}>Xoá</button>
    </>
  )
}
const box = () => screen.getByLabelText('Từ ngày')
const put = (value) => fireEvent.change(box(), { target: { value } })

test('typing the year digit by digit reports only the finished date', () => {
  seen.mockClear()
  render(<Box />)
  for (const v of ['0002-01-10', '0020-01-10', '0202-01-10']) {
    put(v)
    expect(box()).toHaveValue(v) // không bị ghi đè khi đang gõ
  }
  expect(seen).not.toHaveBeenCalled()
  put('2027-01-10')
  expect(seen.mock.calls).toEqual([['2027-01-10']])
  expect(box()).toHaveValue('2027-01-10')
})

test('leaving a half-typed year goes back to the date in use', () => {
  render(<Box start="2027-01-10" />)
  put('0002-01-10')
  fireEvent.blur(box())
  expect(box()).toHaveValue('2027-01-10')
})

test('clearing from outside or inside empties the box', () => {
  seen.mockClear()
  render(<Box start="2027-01-10" />)
  fireEvent.click(screen.getByText('Xoá'))
  expect(box()).toHaveValue('')
  put('2027-02-01')
  put('')
  expect(seen).toHaveBeenLastCalledWith('')
})
