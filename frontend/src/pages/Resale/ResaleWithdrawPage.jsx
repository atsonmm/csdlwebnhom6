import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import LoginGate from '@/components/auth/LoginGate'
import AmountField from '@/components/common/AmountField'
import BankFields, { bankErrors, cleanHolder, digits, spaced } from '@/components/common/BankFields'
import Button from '@/components/common/Button'
import Container from '@/components/common/Container'
import { CodeStep, Summary, useMoneyCode } from '@/components/common/MoneyCode'
import { AsideBlock, ExitLink, MoneyFlow, MoneyResult, useFlowStep } from '@/components/common/MoneyFlow'
import { useAuth } from '@/context/AuthProvider'
import { useResaleEarnings } from '@/hooks/useResale'
import { usePageTitle } from '@/hooks/usePageTitle'
import { MIN_WITHDRAW } from '@/pages/Organizer/components/WithdrawalsView'
import { api } from '@/services/api'
import { formatVND } from '@/utils/format'

const HOME = '/ban-lai-ve'

/** Rút tiền bán lại vé: số tiền + tài khoản → kiểm tra → mã gửi qua email → kết quả (POST /resale/withdrawals) */
function Flow({ balance, reload }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { available } = balance
  const [amount, setAmount] = useState(0)
  const [f, setF] = useState({ bankName: '', number: '', again: '', holder: '' })
  const [errors, setErrors] = useState({})
  const [result, setResult] = useState(null)
  const accountNo = digits(f.number)
  const accountName = cleanHolder(f.holder)
  const check = () => {
    const errs = bankErrors(f)
    if (amount < MIN_WITHDRAW) errs.amount = 'Số tiền rút tối thiểu 50.000 ₫'
    else if (amount > available) errs.amount = 'Số dư khả dụng không đủ'
    return errs
  }
  const money = useMoneyCode({
    key: `${amount}|${f.bankName}|${accountNo}|${accountName}`,
    send: (extra) => api('/resale/withdrawals', { method: 'POST', body: { amount, bankName: f.bankName, accountNo, accountName, ...extra } }),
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

  if (result)
    return (
      <MoneyResult
        title={t('Đã gửi yêu cầu rút tiền')}
        amount={formatVND(result.withdrawal.amount)}
        rows={[[t('Ngân hàng'), f.bankName], [t('Số tài khoản'), spaced(accountNo)], [t('Chủ tài khoản'), accountName], [t('Số dư còn lại'), formatVND(result.balance.available)]]}
        next={[t('TicketNow kiểm tra yêu cầu rồi chuyển khoản về tài khoản trên.'), t('Bạn nhận email khi tiền đã được chuyển, hoặc khi yêu cầu bị từ chối kèm lý do.')]}
        actions={
          <Button as={Link} to={HOME} variant="accent" size="lg">
            {t('Về trang Bán lại vé')}
          </Button>
        }
      />
    )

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
      steps={[t('Thông tin rút'), t('Kiểm tra'), t('Mã xác nhận')]}
      at={at}
      title={[t('Rút bao nhiêu, về đâu?'), t('Kiểm tra yêu cầu rút'), t('Nhập mã xác nhận')][at]}
      intro={at === 1 ? t('So lại từng số với ứng dụng ngân hàng của bạn trước khi gửi mã.') : ''}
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
              [t('Còn lại sau khi rút'), formatVND(Math.max(0, available - amount))],
            ]}
          />
          {at === 2 && <AsideBlock title={t('Tài khoản nhận')} rows={[[t('Ngân hàng'), f.bankName], [t('Số tài khoản'), spaced(accountNo)], [t('Chủ tài khoản'), accountName]]} />}
        </>
      }
    >
      {at === 0 && (
        <>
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
          <BankFields
            value={f}
            errors={errors}
            onChange={(x) => {
              setF((v) => ({ ...v, ...x }))
              setErrors((e) => ({ ...e, ...Object.fromEntries(Object.keys(x).map((k) => [k, ''])) }))
            }}
          />
        </>
      )}
      {at === 1 && <Summary rows={[[t('Số tiền nhận'), <b key="a" className="text-xl">{formatVND(amount)}</b>], [t('Ngân hàng'), f.bankName], [t('Số tài khoản'), <b key="n" className="text-xl">{spaced(accountNo)}</b>], [t('Chủ tài khoản'), accountName]]} />}
      {at === 2 && <CodeStep {...money.step} />}
    </MoneyFlow>
  )
}

export default function ResaleWithdrawPage() {
  const { t } = useTranslation()
  usePageTitle(t('Rút tiền bán lại vé'))
  const { user, ready } = useAuth()
  if (!ready) return <Container className="py-20 text-center text-sm text-muted">{t('Đang tải…')}</Container>
  if (!user) return <Container className="py-10"><LoginGate title={t('Đăng nhập để rút tiền')} desc={t('Tiền bán lại vé nằm trong tài khoản của bạn.')} /></Container>
  return <Signed />
}

function Signed() {
  const { t } = useTranslation()
  const { data, error, reload } = useResaleEarnings()
  return (
    <Container className="space-y-6 py-6 md:py-10">
      <h1 className="font-display text-3xl font-medium tracking-tight md:text-4xl">{t('Rút tiền bán lại vé')}</h1>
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
      ) : data.balance.available < MIN_WITHDRAW ? (
        <div className="space-y-2">
          <p>{t('Cần tối thiểu {{min}} có thể rút.', { min: formatVND(MIN_WITHDRAW) })}</p>
          <ExitLink to={HOME} label={t('Về trang Bán lại vé')} />
        </div>
      ) : (
        <Flow balance={data.balance} reload={reload} />
      )}
    </Container>
  )
}
