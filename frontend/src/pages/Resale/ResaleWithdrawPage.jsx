import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import LoginGate from '@/components/auth/LoginGate'
import AmountField from '@/components/common/AmountField'
import Button from '@/components/common/Button'
import Container from '@/components/common/Container'
import { CodeStep, Summary, useMoneyCode } from '@/components/common/MoneyCode'
import { AsideBlock, ExitLink, MoneyFlow, MoneyResult, useFlowStep } from '@/components/common/MoneyFlow'
import AccountLayout from '@/components/layout/AccountLayout'
import { useAuth } from '@/context/AuthProvider'
import { useResaleEarnings } from '@/hooks/useResale'
import { usePageTitle } from '@/hooks/usePageTitle'
import { masked } from '@/pages/Organizer/components/PayoutAccount'
import PayoutFlow from '@/pages/Organizer/components/PayoutFlow'
import { MIN_WITHDRAW, fmtTime } from '@/pages/Organizer/components/WithdrawalsView'
import { api } from '@/services/api'
import { formatVND } from '@/utils/format'

const HOME = '/ban-lai-ve'
const ACCOUNT = '/ban-lai-ve/tai-khoan'

/** Rút tiền bán lại vé: số tiền → kiểm tra → mã gửi qua email → kết quả (POST /resale/withdrawals). Máy chủ tự lấy tài khoản đã lưu */
function Flow({ balance, account, reload }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { available } = balance
  const [amount, setAmount] = useState(0)
  const [errors, setErrors] = useState({})
  const [result, setResult] = useState(null)
  const check = () => {
    const errs = {}
    if (amount < MIN_WITHDRAW) errs.amount = 'Số tiền rút tối thiểu 50.000 ₫'
    else if (amount > available) errs.amount = 'Số dư khả dụng không đủ'
    return errs
  }
  const money = useMoneyCode({
    key: `${amount}|${account.bankName}|${account.last4}`,
    send: (extra) => api('/resale/withdrawals', { method: 'POST', body: { amount, ...extra } }),
    onSent: () => step.go(2),
    onDone: (r) => {
      setResult(r)
      step.reset()
    },
    onError: (err) => {
      setErrors({ form: err.message })
      if (err.status !== 409) return
      step.reset()
      reload()
    },
  })
  const step = useFlowStep(Object.keys(check()).length ? 0 : money.live ? 2 : 1)
  const { at } = step

  if (result) {
    const w = result.withdrawal
    return (
      <MoneyResult
        title={t('Đã gửi yêu cầu rút tiền')}
        amount={formatVND(w.amount)}
        rows={[[t('Mã yêu cầu'), w.code], [t('Gửi lúc'), fmtTime(w.createdAt)], [t('Tài khoản nhận'), `${w.bankName} ${masked(w.accountNo)}`], [t('Chủ tài khoản'), w.accountName], [t('Số dư còn lại'), formatVND(result.balance.available)]]}
        next={[t('TicketNow kiểm tra yêu cầu rồi chuyển khoản về tài khoản trên.'), t('Bạn nhận email khi tiền đã được chuyển, hoặc khi yêu cầu bị từ chối kèm lý do.'), t('Khi tiền về, tìm nội dung {{memo}} trong sao kê để đối chiếu.', { memo: w.code.replace('-', '') })]}
        actions={
          <Button as={Link} to={HOME} variant="accent" size="lg">
            {t('Về trang Bán lại vé')}
          </Button>
        }
      />
    )
  }

  const submit = () => {
    if (at === 2) return money.confirm()
    const errs = at === 0 ? check() : {}
    setErrors(errs)
    if (Object.keys(errs).length) return
    if (at === 0) step.go(1)
    else money.request()
  }
  return (
    <MoneyFlow
      label={t('Rút tiền về ngân hàng')}
      exit={{ to: HOME, label: t('Về trang Bán lại vé') }}
      steps={[t('Số tiền'), t('Kiểm tra'), t('Mã xác nhận')]}
      at={at}
      title={[t('Bạn muốn rút bao nhiêu?'), t('Kiểm tra yêu cầu rút'), t('Nhập mã xác nhận')][at]}
      intro={at === 1 ? t('Đúng hết rồi thì gửi mã xác nhận về email của bạn.') : ''}
      error={errors.form}
      busy={money.busy}
      onSubmit={submit}
      onBack={at ? step.back : () => navigate(HOME)}
      submitDisabled={at === 2 && !money.ready}
      submit={at === 0 ? t('Tiếp tục') : money.busy ? t('Đang gửi…') : at === 1 ? t('Gửi mã xác nhận') : t('Rút {{amount}}', { amount: formatVND(amount) })}
      aside={
        <>
          <AsideBlock
            title={t('Tiền bán lại vé')}
            rows={[
              [t('Rút được'), formatVND(available)],
              ...(balance.held ? [[t('Đang giữ'), formatVND(balance.held)]] : []),
              ...(balance.pending ? [[t('Chờ duyệt'), formatVND(balance.pending)]] : []),
              [t('Còn lại sau khi rút'), formatVND(Math.max(0, available - amount))],
            ]}
          />
          <AsideBlock title={t('Tài khoản nhận')} rows={[[t('Ngân hàng'), account.bankName], [t('Số tài khoản'), masked(account.last4)], [t('Chủ tài khoản'), account.accountHolder]]} />
        </>
      }
    >
      {at === 0 && (
        <AmountField
          label={t('Số tiền rút')}
          value={amount}
          max={available}
          error={errors.amount && t(errors.amount)}
          hint={t('Khả dụng {{available}}, tối thiểu {{min}} mỗi lần', { available: formatVND(available), min: formatVND(MIN_WITHDRAW) })}
          onChange={(n) => {
            setAmount(n)
            setErrors((e) => ({ ...e, amount: '' }))
          }}
        />
      )}
      {at === 1 && <Summary rows={[[t('Số tiền nhận'), <b key="a" className="text-xl">{formatVND(amount)}</b>], [t('Ngân hàng'), account.bankName], [t('Số tài khoản'), masked(account.last4)], [t('Chủ tài khoản'), account.accountHolder]]} />}
      {at === 2 && <CodeStep {...money.step} />}
    </MoneyFlow>
  )
}

/** Lưu / đổi tài khoản nhận tiền bán lại: cùng màn hình với Ban tổ chức, lưu riêng qua PUT /resale/payout */
function Account({ data, reload }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { balance } = data
  return (
    <PayoutFlow
      account={data.account}
      hasPassword={data.hasPassword}
      pending={balance.pending > 0}
      canWithdraw={balance.available >= MIN_WITHDRAW}
      endpoint="/resale/payout"
      back={t('Về trang Bán lại vé')}
      scope={t('Tài khoản này nhận toàn bộ tiền bán lại vé của bạn.')}
      onExit={() => navigate(HOME)}
      onWithdraw={() => navigate('/ban-lai-ve/rut-tien')}
      onSaved={reload}
      t={t}
    />
  )
}

/** /ban-lai-ve/rut-tien */
export default function ResaleWithdrawPage() {
  const { t } = useTranslation()
  return <Gate title={t('Rút tiền bán lại vé')} view="withdraw" />
}

/** /ban-lai-ve/tai-khoan */
export function ResalePayoutPage() {
  const { t } = useTranslation()
  return <Gate title={t('Tài khoản nhận tiền')} view="account" />
}

function Gate({ title, view }) {
  const { t } = useTranslation()
  usePageTitle(title)
  const { user, ready } = useAuth()
  if (!ready) return <Container className="py-20 text-center text-sm text-muted">{t('Đang tải…')}</Container>
  if (!user) return <Container className="py-10"><LoginGate title={t('Đăng nhập để rút tiền')} desc={t('Tiền bán lại vé nằm trong tài khoản của bạn.')} /></Container>
  return <Signed title={title} view={view} />
}

function Signed({ title, view }) {
  const { t } = useTranslation()
  const { data, error, reload } = useResaleEarnings()
  return (
    <AccountLayout title={title}>
      {!data ? (
        error ? (
          <p className="text-sm font-semibold text-danger">
            {error}{' '}
            <button type="button" className="min-h-11 underline" onClick={reload}>
              {t('Thử lại')}
            </button>
          </p>
        ) : (
          <p className="text-sm text-muted">{t('Đang tải…')}</p>
        )
      ) : view === 'account' ? (
        <Account data={data} reload={reload} />
      ) : !data.account ? (
        <div className="space-y-4">
          <p>{t('Bạn chưa có tài khoản nhận tiền. Thêm một lần, mọi khoản rút sau này đều chuyển về đó.')}</p>
          <Button as={Link} to={ACCOUNT} variant="accent">{t('Thêm tài khoản')}</Button>
          <ExitLink to={HOME} label={t('Về trang Bán lại vé')} />
        </div>
      ) : data.balance.available < MIN_WITHDRAW ? (
        <div className="space-y-2">
          <p>{t('Cần tối thiểu {{min}} có thể rút.', { min: formatVND(MIN_WITHDRAW) })}</p>
          <ExitLink to={HOME} label={t('Về trang Bán lại vé')} />
        </div>
      ) : (
        <Flow balance={data.balance} account={data.account} reload={reload} />
      )}
    </AccountLayout>
  )
}
