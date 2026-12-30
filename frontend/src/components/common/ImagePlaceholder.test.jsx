import { render } from '@testing-library/react'
import { expect, test } from 'vitest'
import ImagePlaceholder from './ImagePlaceholder'

test('ratio={null} fills its parent: absolute only (a leftover "relative" would win and collapse it to 0 height)', () => {
  const { container } = render(<ImagePlaceholder ratio={null} tone="dark" label="ẢNH BANNER · 4:3" />)
  const cls = container.firstChild.className.split(/\s+/)
  expect(cls).toContain('absolute')
  expect(cls).toContain('inset-0')
  expect(cls).not.toContain('relative')
})

test('with a ratio it stays a relative box', () => {
  const { container } = render(<ImagePlaceholder ratio="16:9" />)
  expect(container.firstChild.className.split(/\s+/)).toContain('relative')
})

test('images load lazily unless marked eager (hero banner)', () => {
  const { container } = render(
    <>
      <ImagePlaceholder src="/a.jpg" />
      <ImagePlaceholder src="/b.jpg" eager />
    </>,
  )
  expect([...container.querySelectorAll('img')].map((i) => i.getAttribute('loading'))).toEqual(['lazy', 'eager'])
})
