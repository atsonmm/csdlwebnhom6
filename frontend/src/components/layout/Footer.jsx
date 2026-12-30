import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { COMPANY, POLICIES, POLICY_GROUPS, POLICY_SHORT } from '@/constants/policies'
import Container from '@/components/common/Container'
import Logo from '@/components/common/Logo'

const linkCls = 'inline-flex min-h-11 items-center text-[13px] text-bg/80 underline decoration-bg/30 underline-offset-4 transition-colors hover:text-white hover:decoration-bg'

function LinkGroup({ group }) {
  const { t } = useTranslation()
  return (
    <div>
      <h2 className="mb-3 text-sm font-medium">{t(group.title)}</h2>
      <ul className="space-y-2">
        {group.ids.map((id) => (
          <li key={id}>
            <Link to={POLICIES[id].path} className={linkCls}>
              {t(POLICY_SHORT[id] || POLICIES[id].title)}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Phần 10 · Footer */
export default function Footer() {
  const { t } = useTranslation()
  const [customer, organizer, about] = POLICY_GROUPS
  return (
    <footer className="mt-10 border-t border-line bg-dark-2 text-bg">
      <Container className="grid gap-10 py-12 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.1em] text-bg/60 uppercase">{t('HOTLINE · T2–CN 8:00–23:00')}</p>
          {/* Hotline có chữ cái thì chỉ hiện chữ: liên kết gọi sẽ quay thiếu số */}
          {/^[+\d\s.]+$/.test(COMPANY.hotline) ? (
            <a href={`tel:${COMPANY.hotline.replace(/[^\d+]/g, '')}`} className="mt-1 block py-2 font-display text-[26px] font-medium tracking-tight text-bg transition-colors hover:text-white">
              {COMPANY.hotline}
            </a>
          ) : (
            <p className="mt-1 py-2 font-display text-[26px] font-medium tracking-tight">{COMPANY.hotline}</p>
          )}
          <p className="mt-2 text-[13px]">
            Email:{' '}
            <a href={`mailto:${COMPANY.email}`} className="underline decoration-bg/30 underline-offset-4 hover:text-white">
              {COMPANY.email}
            </a>
          </p>
          <p className="mt-1.5 text-[13px] text-bg/80">{t('Văn phòng')}: {COMPANY.address}</p>
        </div>

        <LinkGroup group={customer} />
        <LinkGroup group={organizer} />
        <LinkGroup group={about} />
      </Container>

      <div className="border-t border-dashed border-bg/15">
        <Container className="flex flex-col gap-2 py-5 text-xs text-bg/70 md:flex-row md:items-center md:justify-between">
          <p>
            <Logo variant="plain" className="text-base text-bg" />
            <span> · {t('Nền tảng phân phối vé sự kiện')}</span>
          </p>
          <p className="flex flex-wrap gap-x-4 gap-y-1">
            <span>
              {COMPANY.name} · {t('GCN ĐKDN số')} {COMPANY.businessCode} · {t('Người đại diện')}: {COMPANY.representative}
            </span>
          </p>
        </Container>
      </div>
    </footer>
  )
}
