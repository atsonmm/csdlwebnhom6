import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { api, upload } from '@/services/api'
import { fakeApi, renderPage } from '@/test/renderApp'
import { resetLocationsCache } from '@/hooks/useLocations'
import EventWizard from './EventWizard'

vi.mock('@/services/api', () => ({ api: vi.fn(), upload: vi.fn() }))

const POSTER = '/api/uploads/' + 'a'.repeat(32) + '.png'
let posted

beforeEach(() => {
  posted = []
  resetLocationsCache()
  api.mockReset()
  upload.mockReset()
  upload.mockResolvedValue({ url: POSTER })
  api.mockImplementation(fakeApi({
    '/auth/me': { user: null },
    '/orders': { orders: [] },
    '/organizer/venue-maps': { maps: [] },
    '/locations/provinces': { provinces: [{ code: 1, name: 'Thành phố Hà Nội', shortName: 'Hà Nội' }, { code: 79, name: 'Thành phố Hồ Chí Minh', shortName: 'TP.HCM' }] },
    '/locations/provinces/1/wards': { wards: [{ code: 70, name: 'Phường Hoàn Kiếm' }, { code: 82, name: 'Phường Cửa Nam' }] },
    '/locations/provinces/79/wards': { wards: [{ code: 26734, name: 'Phường Sài Gòn' }] },
    '/organizer/events': (path, opts) => {
      posted.push(opts)
      return { event: { id: 999, title: opts.body.title } }
    },
    '/organizer/events/42': (path, opts) => {
      posted.push(opts)
      return { event: { id: 42, title: opts.body.title } }
    },
  }))
})

const set = (label, value) => fireEvent.change(screen.getByLabelText(label, { exact: false }), { target: { value } })
const next = () => userEvent.click(screen.getByRole('button', { name: /Tiếp tục/ }))

/** Chọn tỉnh (đợi danh sách tải) rồi phường */
async function pickPlace(province = '1', ward = '70') {
  await screen.findByRole('option', { name: 'Thành phố Hà Nội' })
  set('Tỉnh / Thành phố', province)
  if (ward) {
    await screen.findByRole('option', { name: 'Phường Hoàn Kiếm' })
    set('Phường / Xã', ward)
  }
}

async function fillStep1() {
  set('Tên sự kiện', 'Đêm Nhạc Wizard')
  set('Tên địa điểm', 'Nhà hát Lớn')
  await pickPlace()
  set('Số nhà, tên đường', '1 Tràng Tiền')
  set('Đoạn chữ 1', 'Giới thiệu đủ dài cho sự kiện mới.')
  set('Tên ban tổ chức', 'Công ty Thử')
  await next()
}

const PAYOUT = { bankName: 'BIDV', last4: '7890', accountHolder: 'CONG TY ABC' }

async function fillStep2() {
  set('Ngày diễn', '2026-12-30')
  set('Giá (₫)', '300.000')
  set('Số lượng', '100')
  set('Tối đa mỗi đơn', '4')
  await next()
}

test('create: walks the 4 steps and POSTs one body with every wizard field', async () => {
  const onDone = vi.fn()
  renderPage(<EventWizard payout={PAYOUT} onDone={onDone} onCancel={() => {}} />)
  await userEvent.upload(screen.getByLabelText('Ảnh poster'), new File(['x'], 'p.png', { type: 'image/png' }))
  expect(upload).toHaveBeenCalledWith('/organizer/upload?kind=poster', expect.any(File))
  expect(await screen.findByRole('img', { name: 'Ảnh poster' })).toHaveAttribute('src', POSTER)
  await fillStep1()
  await fillStep2()
  set('Đóng bán lúc', '2026-12-29T23:00')
  set('Điều khoản cho người mua vé', 'Không hoàn vé.')
  await next()
  await userEvent.click(screen.getByRole('button', { name: 'Gửi sàn duyệt' }))
  await waitFor(() => expect(onDone).toHaveBeenCalled())
  expect(posted).toHaveLength(1)
  expect(posted[0].method).toBe('POST')
  expect(posted[0].body).toMatchObject({
    title: 'Đêm Nhạc Wizard', city: '', provinceCode: 1, wardCode: 70, street: '1 Tràng Tiền', venue: 'Nhà hát Lớn', date: '2026-12-30', layout: 'list',
    organizer: { orgName: 'Công ty Thử', description: '', logoUrl: null },
    posterUrl: POSTER, bannerUrl: null, isOnline: false, saleEnd: '2026-12-29T23:00', terms: 'Không hoàn vé.',
  })
  expect(posted[0].body).not.toHaveProperty('payout')
  expect(posted[0].body.tiers).toEqual([{ name: 'Vé thường', price: 300000, quantity: 100, perks: '', maxPerOrder: 4 }])
  expect(api.mock.calls.some(([p]) => String(p).includes('/questions'))).toBe(false) // chưa đụng tới câu hỏi → không gọi gì
})

test('"Tiếp tục" with a missing title shows the error and stays on step 1', async () => {
  renderPage(<EventWizard onDone={() => {}} onCancel={() => {}} />)
  await next()
  expect(screen.getByText('Nhập tên sự kiện (3–120 ký tự)')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: /Thông tin sự kiện/ })).toHaveAttribute('aria-current', 'step')
})

test('keeps data when going back', async () => {
  renderPage(<EventWizard onDone={() => {}} onCancel={() => {}} />)
  await userEvent.upload(screen.getByLabelText('Ảnh poster'), new File(['x'], 'p.png', { type: 'image/png' }))
  await screen.findByRole('img', { name: 'Ảnh poster' })
  await fillStep1()
  set('Ngày diễn', '2026-12-30')
  await userEvent.click(screen.getByRole('button', { name: /Quay lại/ }))
  expect(screen.getByLabelText('Tên sự kiện', { exact: false })).toHaveValue('Đêm Nhạc Wizard')
  expect(screen.getByRole('img', { name: 'Ảnh poster' })).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: /Thời gian & Loại vé/ }))
  expect(screen.getByLabelText('Ngày diễn', { exact: false })).toHaveValue('2026-12-30')
})

test('online event hides the city box and sends an empty city', async () => {
  const onDone = vi.fn()
  renderPage(<EventWizard payout={PAYOUT} onDone={onDone} onCancel={() => {}} />)
  await userEvent.click(screen.getByRole('radio', { name: /Sự kiện Online/ }))
  expect(screen.queryByLabelText('Tỉnh / Thành phố', { exact: false })).toBeNull()
  set('Tên sự kiện', 'Hội thảo trực tuyến')
  set('Nền tảng tổ chức', 'Zoom')
  set('Đoạn chữ 1', 'Giới thiệu đủ dài cho hội thảo trực tuyến.')
  set('Tên ban tổ chức', 'Công ty Thử')
  await next()
  await fillStep2()
  await next()
  await userEvent.click(screen.getByRole('button', { name: 'Gửi sàn duyệt' }))
  await waitFor(() => expect(onDone).toHaveBeenCalled())
  expect(posted[0].body).toMatchObject({ isOnline: true, city: '', venue: 'Zoom' })
  expect(posted[0].body).not.toHaveProperty('provinceCode')
})

test('upload error from the server is shown under the image box', async () => {
  const err = new Error('Chỉ nhận ảnh JPG, PNG hoặc WebP')
  err.status = 400
  upload.mockRejectedValueOnce(err)
  renderPage(<EventWizard onDone={() => {}} onCancel={() => {}} />)
  await userEvent.upload(screen.getByLabelText('Ảnh nền (banner)'), new File(['x'], 'b.png', { type: 'image/png' }))
  expect(await screen.findByText('Chỉ nhận ảnh JPG, PNG hoặc WebP')).toBeInTheDocument()
})

const ORG = { orgName: 'Công ty Fixture', description: 'Hoà nhạc', logoUrl: null }
const FORM = {
  title: 'Sự kiện đã duyệt', category: 'nhac-song', city: 'Hà Nội', venue: 'Nhà hát Lớn', address: '1 Tràng Tiền',
  date: '2026-12-20', startTime: '19:30', endTime: '22:00', description: 'Một đêm nhạc dài hơn hai mươi ký tự.',
  saleStart: '', saleEnd: '', layout: 'list', mapId: null, prices: null, posterUrl: null, bannerUrl: null,
  isOnline: false, terms: '',
  tiers: [{ id: 've-1', name: 'VIP', price: 500000, quantity: 20, perks: '', maxPerOrder: 4, sold: 3 }],
}

test('edit (limited): locks title / online / date, saves from any step with PATCH', async () => {
  const onDone = vi.fn()
  renderPage(<EventWizard eventId={42} initial={FORM} organizer={ORG} mode="limited" canEditSaleStart={false} onDone={onDone} onCancel={() => {}} />)
  expect(screen.getByLabelText('Tên sự kiện', { exact: false })).toBeDisabled()
  expect(screen.getByRole('radio', { name: /Sự kiện Online/ })).toBeDisabled()
  await userEvent.click(screen.getByRole('button', { name: /Cài đặt/ }))
  expect(screen.getByLabelText('Mở bán lúc', { exact: false })).toBeDisabled()
  set('Điều khoản cho người mua vé', 'Điều khoản mới')
  await userEvent.click(screen.getByRole('button', { name: /Thời gian & Loại vé/ }))
  expect(screen.getByLabelText('Ngày diễn', { exact: false })).toBeDisabled()
  expect(screen.getByLabelText('Giá (₫)')).toBeDisabled() // đã bán 3
  expect(screen.getByRole('button', { name: 'Xoá loại vé 1' })).toBeDisabled()
  await userEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }))
  await waitFor(() => expect(onDone).toHaveBeenCalled())
  expect(posted[0].method).toBe('PATCH')
  expect(posted[0].body).toMatchObject({ title: 'Sự kiện đã duyệt', terms: 'Điều khoản mới' })
  expect(posted[0].body).not.toHaveProperty('payout') // tài khoản nhận tiền chỉ đổi ở trang Rút tiền
  expect(posted[0].body.tiers).toEqual([{ id: 've-1', name: 'VIP', price: 500000, quantity: 20, perks: '', maxPerOrder: 4 }])
})

test('server error jumps to the step of the wrong field', async () => {
  api.mockImplementation(fakeApi({
    '/auth/me': { user: null },
    '/orders': { orders: [] },
    '/organizer/venue-maps': { maps: [] },
    '/organizer/events/42': () => {
      const e = new Error('Giờ đóng bán không được muộn hơn giờ diễn')
      e.status = 400
      throw e
    },
    '/organizer/events/42/questions': { questions: [] }, // bước Cài đặt tải bảng câu hỏi của sự kiện đang sửa
  }))
  renderPage(<EventWizard eventId={42} initial={FORM} organizer={ORG} onDone={() => {}} onCancel={() => {}} />)
  await userEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Giờ đóng bán không được muộn hơn giờ diễn')
  expect(within(screen.getByRole('list', { name: 'Các bước tạo sự kiện' })).getByRole('button', { name: /Cài đặt/ }))
    .toHaveAttribute('aria-current', 'step')
})

test('province → wards load → changing province clears the ward', async () => {
  renderPage(<EventWizard onDone={() => {}} onCancel={() => {}} />)
  expect(screen.getByLabelText('Phường / Xã', { exact: false })).toBeDisabled()
  await pickPlace()
  expect(screen.getByLabelText('Phường / Xã', { exact: false })).toHaveValue('70')
  set('Tỉnh / Thành phố', '79')
  await screen.findByRole('option', { name: 'Phường Sài Gòn' })
  expect(screen.getByLabelText('Phường / Xã', { exact: false })).toHaveValue('')
  expect(api).toHaveBeenCalledWith('/locations/provinces/79/wards')
})

test('description starts with the template; leaving [placeholders] blocks "Tiếp tục"; "Dùng mẫu" + "Hoàn tác"', async () => {
  renderPage(<EventWizard onDone={() => {}} onCancel={() => {}} />)
  const box = screen.getByLabelText('Đoạn chữ 1')
  expect(box.value).toContain('Giới thiệu sự kiện:')
  await next()
  expect(screen.getByText('Thay phần trong [ngoặc vuông] bằng nội dung thật')).toBeInTheDocument()
  set('Đoạn chữ 1', 'Nội dung của tôi, đủ dài để lưu lại.')
  await userEvent.click(screen.getByRole('button', { name: /Dùng mẫu/ }))
  expect(screen.getByLabelText('Đoạn chữ 1').value).toContain('Chi tiết sự kiện:')
  await userEvent.click(screen.getByRole('button', { name: /Hoàn tác/ }))
  expect(screen.getByLabelText('Đoạn chữ 1')).toHaveValue('Nội dung của tôi, đủ dài để lưu lại.')
})

test('approved organizer: saved profile and bank account are shown, not asked again', async () => {
  const onDone = vi.fn()
  renderPage(<EventWizard organizer={ORG} payout={PAYOUT} onDone={onDone} onCancel={() => {}} />)
  expect(screen.getByText('Công ty Fixture')).toBeInTheDocument()
  set('Tên sự kiện', 'Đêm Nhạc Wizard')
  set('Tên địa điểm', 'Nhà hát Lớn')
  await pickPlace('1', null)
  set('Số nhà, tên đường', '1 Tràng Tiền')
  set('Đoạn chữ 1', 'Giới thiệu đủ dài cho sự kiện mới.')
  await next()
  await fillStep2()
  await next()
  expect(screen.queryByLabelText('Số tài khoản', { exact: false })).toBeNull()
  expect(screen.getByText('**** 7890')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Gửi sàn duyệt' }))
  await waitFor(() => expect(onDone).toHaveBeenCalled())
  expect(posted[0].body.organizer.orgName).toBe('Công ty Fixture')
  expect(posted[0].body).not.toHaveProperty('payout')
})

test('no saved bank account: step 4 links to the withdrawals page and the event is not sent', async () => {
  renderPage(<EventWizard organizer={ORG} onDone={() => {}} onCancel={() => {}} />)
  set('Tên sự kiện', 'Đêm Nhạc Wizard')
  set('Tên địa điểm', 'Nhà hát Lớn')
  await pickPlace('1', null)
  set('Số nhà, tên đường', '1 Tràng Tiền')
  set('Đoạn chữ 1', 'Giới thiệu đủ dài cho sự kiện mới.')
  await next()
  await fillStep2()
  await next()
  expect(screen.getByRole('link', { name: 'Thêm tài khoản nhận tiền' })).toHaveAttribute('href', '/ban-to-chuc?muc=withdrawals')
  await userEvent.click(screen.getByRole('button', { name: 'Gửi sàn duyệt' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Cần có tài khoản nhận tiền trước khi gửi sàn duyệt')
  expect(posted).toHaveLength(0)
})

test('organizer block: logo uploads with kind=logo and is sent with the event', async () => {
  const onDone = vi.fn()
  renderPage(<EventWizard organizer={ORG} payout={PAYOUT} onDone={onDone} onCancel={() => {}} />)
  expect(screen.queryByLabelText('Tên ban tổ chức', { exact: false })).toBeNull() // đã có hồ sơ → không hỏi lại
  await userEvent.click(screen.getByRole('button', { name: 'Sửa thông tin ban tổ chức' }))
  expect(screen.getByLabelText('Tên ban tổ chức', { exact: false })).toHaveValue('Công ty Fixture')
  await userEvent.upload(screen.getByLabelText('Logo ban tổ chức'), new File(['x'], 'l.png', { type: 'image/png' }))
  expect(upload).toHaveBeenCalledWith('/organizer/upload?kind=logo', expect.any(File))
  expect(await screen.findByRole('img', { name: 'Logo ban tổ chức' })).toHaveAttribute('src', POSTER)
  set('Tên sự kiện', 'Đêm Nhạc Wizard')
  set('Tên địa điểm', 'Nhà hát Lớn')
  await pickPlace('1', null)
  set('Số nhà, tên đường', '1 Tràng Tiền')
  set('Đoạn chữ 1', 'Giới thiệu đủ dài cho sự kiện mới.')
  await next()
  await fillStep2()
  await next()
  await userEvent.click(screen.getByRole('button', { name: 'Gửi sàn duyệt' }))
  await waitFor(() => expect(onDone).toHaveBeenCalled())
  expect(posted[0].body.organizer).toEqual({ orgName: 'Công ty Fixture', description: 'Hoà nhạc', logoUrl: POSTER })
  expect(posted[0].body).toMatchObject({ provinceCode: 1, wardCode: null, street: '1 Tràng Tiền' })
})

test('reload: a half-filled create form and its step come back from the saved draft', async () => {
  const first = renderPage(<EventWizard draftKey="t-create" onDone={() => {}} onCancel={() => {}} />)
  await fillStep1()
  set('Ngày diễn', '2026-12-30')
  first.unmount() // tải lại trang = dựng lại từ đầu

  renderPage(<EventWizard draftKey="t-create" onDone={() => {}} onCancel={() => {}} />)
  expect(screen.getByText('Đã khôi phục phần bạn đang điền dở.')).toBeInTheDocument()
  expect(screen.getByLabelText('Ngày diễn', { exact: false })).toHaveValue('2026-12-30') // vẫn ở bước 2
  await userEvent.click(screen.getByRole('button', { name: /Quay lại/ }))
  expect(screen.getByLabelText('Tên sự kiện', { exact: false })).toHaveValue('Đêm Nhạc Wizard')

  await userEvent.click(screen.getByRole('button', { name: 'Xoá và làm lại từ đầu' }))
  expect(screen.getByLabelText('Tên sự kiện', { exact: false })).toHaveValue('')
  expect(window.localStorage.getItem('tn:draft:t-create')).toBeNull()
})

test('Huỷ khi chưa điền gì thì thoát luôn, không hỏi', async () => {
  const onCancel = vi.fn()
  renderPage(<EventWizard onDone={() => {}} onCancel={onCancel} />)
  await userEvent.click(screen.getByRole('button', { name: 'Huỷ' }))
  expect(onCancel).toHaveBeenCalledOnce()
})

test('Tiếp tục khi còn sai: cuộn tới ô sai đầu tiên và đặt con trỏ vào đó', async () => {
  const scroll = vi.fn()
  const old = Element.prototype.scrollIntoView
  Element.prototype.scrollIntoView = scroll
  try {
    renderPage(<EventWizard onDone={() => {}} onCancel={() => {}} />)
    await next()
    expect(scroll).toHaveBeenCalled()
    expect(screen.getByLabelText('Tên sự kiện', { exact: false })).toHaveFocus()
  } finally {
    Element.prototype.scrollIntoView = old
  }
})

test('cancel throws the saved draft away', async () => {
  const first = renderPage(<EventWizard draftKey="t-cancel" onDone={() => {}} onCancel={() => {}} />)
  set('Tên sự kiện', 'Bản nháp bỏ đi')
  await waitFor(() => expect(window.localStorage.getItem('tn:draft:t-cancel')).not.toBeNull())
  await userEvent.click(screen.getByRole('button', { name: 'Huỷ' }))
  await userEvent.click(screen.getByRole('button', { name: 'Ở lại' })) // hỏi lại trước khi xoá: ở lại thì còn nguyên
  expect(screen.getByLabelText('Tên sự kiện', { exact: false })).toHaveValue('Bản nháp bỏ đi')
  await userEvent.click(screen.getByRole('button', { name: 'Huỷ' }))
  await userEvent.click(screen.getByRole('button', { name: 'Bỏ và thoát' }))
  first.unmount()

  renderPage(<EventWizard draftKey="t-cancel" onDone={() => {}} onCancel={() => {}} />)
  expect(screen.getByLabelText('Tên sự kiện', { exact: false })).toHaveValue('')
})

test('create: questions typed on the Settings step are saved with PUT after the event is created', async () => {
  const onDone = vi.fn()
  let putBody = null
  const base = api.getMockImplementation()
  api.mockImplementation((path, opts = {}) => {
    if (path === '/organizer/events/999/questions') {
      putBody = opts.body
      return Promise.resolve({ questions: [] })
    }
    return base(path, opts)
  })
  renderPage(<EventWizard payout={PAYOUT} onDone={onDone} onCancel={() => {}} />)
  await fillStep1()
  await fillStep2()
  await userEvent.click(screen.getByRole('switch', { name: 'Mở bảng câu hỏi' }))
  await userEvent.click(screen.getByRole('button', { name: 'Thêm câu hỏi điền câu trả lời' }))
  await userEvent.type(screen.getByLabelText('Câu hỏi 2'), 'Nguồn biết tin?')
  await next()
  await userEvent.click(screen.getByRole('button', { name: 'Gửi sàn duyệt' }))
  await waitFor(() => expect(onDone).toHaveBeenCalled())
  expect(putBody.questions).toEqual([
    { id: 'terms', kind: 'consent', label: expect.stringContaining('Điều khoản'), help: '', required: true, options: null },
    { kind: 'text', label: 'Nguồn biết tin?', help: '', required: false, options: null },
  ])
})

test('create: an incomplete multi-choice question blocks "Tiếp tục" on the Settings step', async () => {
  renderPage(<EventWizard onDone={() => {}} onCancel={() => {}} />)
  await fillStep1()
  await fillStep2()
  await userEvent.click(screen.getByRole('switch', { name: 'Mở bảng câu hỏi' }))
  await userEvent.click(screen.getByRole('button', { name: 'Thêm câu hỏi chọn nhiều câu trả lời' }))
  await userEvent.type(screen.getByLabelText('Câu hỏi 2'), 'Đi cùng ai?')
  await userEvent.type(screen.getByLabelText('Lựa chọn câu hỏi 2'), 'Chỉ một')
  await next()
  expect(await screen.findByText('Câu hỏi 2: cần 2–8 lựa chọn khác nhau, mỗi lựa chọn một dòng')).toBeInTheDocument()
  expect(screen.getByLabelText('Câu hỏi 2')).toBeInTheDocument() // vẫn ở bước Cài đặt
})

test('edit: a refused question list keeps the organizer on the Settings step with the server message', async () => {
  const onDone = vi.fn()
  api.mockImplementation(fakeApi({
    '/auth/me': { user: null },
    '/orders': { orders: [] },
    '/organizer/venue-maps': { maps: [] },
    '/organizer/events/42': () => ({ event: { id: 42, title: 'Sự kiện đã duyệt' } }),
    '/organizer/events/42/questions': (path, opts) => {
      if (opts.method === 'PUT') throw Object.assign(new Error('Câu hỏi này đã có người trả lời, không xoá được'), { status: 409 })
      return {
        questions: [
          { id: 'terms', kind: 'consent', label: 'Đồng ý?', help: null, required: true, options: null },
          { id: 'ghichu', kind: 'text', label: 'Ghi chú', help: null, required: false, options: null },
        ],
      }
    },
  }))
  renderPage(<EventWizard eventId={42} initial={FORM} organizer={ORG} onDone={onDone} onCancel={() => {}} />)
  await userEvent.click(screen.getByRole('button', { name: /Cài đặt/ }))
  await userEvent.click(await screen.findByRole('button', { name: 'Xoá câu hỏi 2' }))
  await userEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Câu hỏi này đã có người trả lời, không xoá được')
  expect(onDone).not.toHaveBeenCalled()
  expect(within(screen.getByRole('list', { name: 'Các bước tạo sự kiện' })).getByRole('button', { name: /Cài đặt/ }))
    .toHaveAttribute('aria-current', 'step')
})
