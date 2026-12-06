import { createRoot } from 'react-dom/client'
import { BarChart3, ChartNoAxesCombined, Database, FileText, LayoutDashboard, Menu, Settings, Sparkles, Users } from 'lucide-react'
import { useRef, useState } from 'react'
import { DataSources } from './DataSources'
import { Customers } from './Customers'
import { Copilot } from './Copilot'
import { Overview } from './Overview'
import { Reports } from './Reports'
import { Sales } from './Sales'
import { SettingsPage } from './SettingsPage'
import { ApplicationPreferences, useLocale } from './localization'
import { useResource } from './resource'
import './styles.css'

const pages = [
  { path: '/', title: 'Overview', description: ['Theo dõi hiệu quả bán hàng theo bộ dữ liệu và khoảng thời gian.', 'Review sales performance by dataset and period.'], icon: LayoutDashboard },
  { path: '/sources', title: 'Data Sources', description: ['Nhập, kiểm tra và chọn bộ dữ liệu bán hàng để phân tích.', 'Import, validate and select sales data for analysis.'], icon: Database },
  { path: '/sales', title: 'Sales', description: ['Phân tích doanh thu và lợi nhuận theo nhóm.', 'Analyze revenue and gross profit by group.'], icon: BarChart3 },
  { path: '/customers', title: 'Customers', description: ['Phân tích hành vi mua hàng.', 'Analyze purchasing behavior.'], icon: Users },
  { path: '/copilot', title: 'AI Copilot', description: ['Hỏi đáp dựa trên dữ liệu kinh doanh.', 'Ask questions about your business data.'], icon: Sparkles },
  { path: '/reports', title: 'Reports', description: ['Tổng hợp và xuất báo cáo kinh doanh.', 'Review and export business reports.'], icon: FileText },
  { path: '/settings', title: 'Settings', description: ['Thiết lập lựa chọn của ứng dụng.', 'Manage application preferences.'], icon: Settings },
] as const

function App() {
  const { t } = useLocale()
  const page = pages.find(item => item.path === location.pathname) || pages[0]
  const search = new URLSearchParams(location.search)
  const [menu, setMenu] = useState(false)
  const menuButton = useRef<HTMLButtonElement>(null)
  const health = useResource<{ status: string }>('/health')
  const status = health.value?.status === 'ok' ? t('Hệ thống sẵn sàng', 'System ready') :
    health.loading ? t('Đang kiểm tra', 'Checking status') : t('API chưa sẵn sàng', 'API unavailable')
  return <div className="app">
    <a className="skip-link" href="#main-content">{t('Đi tới nội dung', 'Skip to content')}</a>
    <aside className="sidebar" onKeyDown={event => {
      if (event.key === 'Escape' && menu) {
        setMenu(false)
        menuButton.current?.focus()
      }
    }}>
      <a href={'/' + location.search} className="brand" aria-label={t('BizIntel AI, về tổng quan', 'BizIntel AI, go to Overview')}>
        <span className="brand-icon"><ChartNoAxesCombined size={22} /></span><span>BizIntel <b>AI</b></span>
      </a>
      <button ref={menuButton} className="menu-button" aria-label={t('Menu điều hướng', 'Navigation menu')} aria-expanded={menu} aria-controls="main-nav"
        onClick={() => setMenu(!menu)}><Menu size={22} /></button>
      <nav id="main-nav" aria-label={t('Điều hướng chính', 'Main navigation')} className={menu ? 'nav open' : 'nav'}>
        {pages.map(item => <a key={item.path} href={item.path + (['/', '/sales', '/customers', '/copilot', '/reports'].includes(item.path) ? location.search : '')}
          aria-current={item.path === page.path ? 'page' : undefined}><item.icon size={18} />{item.title}</a>)}
      </nav>
    </aside>
    <main id="main-content" tabIndex={-1}>
      <header className="topbar"><span>BizIntel AI / {page.title}</span>
        <div className="system-status" role="status"><i className={health.value?.status === 'ok' ? 'online' : ''} />{status}</div>
      </header>
      <div className="content">
        <div className="page-heading"><h1>{page.title}</h1><p>{t(page.description[0], page.description[1])}</p></div>
        {page.path === '/' ? <Overview search={search} /> : page.path === '/sources' ? <DataSources /> :
          page.path === '/sales' ? <Sales search={search} /> :
          page.path === '/customers' ? <Customers search={search} /> :
          page.path === '/copilot' ? <Copilot search={search} /> :
          page.path === '/reports' ? <Reports search={search} /> : <SettingsPage systemStatus={status} />}
      </div>
    </main>
  </div>
}

createRoot(document.getElementById('root')!).render(<ApplicationPreferences><App /></ApplicationPreferences>)
