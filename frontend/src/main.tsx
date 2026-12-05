import { createRoot } from 'react-dom/client'
import { BarChart3, ChartNoAxesCombined, Database, FileText, LayoutDashboard, Menu, Settings, Sparkles, Users } from 'lucide-react'
import { useState } from 'react'
import { DataSources } from './DataSources'
import { Customers } from './Customers'
import { Copilot } from './Copilot'
import { Overview } from './Overview'
import { Sales } from './Sales'
import { useResource } from './resource'
import './styles.css'

const pages = [
  { path: '/', title: 'Overview', description: 'Theo dõi hiệu quả bán hàng theo bộ dữ liệu và khoảng thời gian.', icon: LayoutDashboard },
  { path: '/sources', title: 'Data Sources', description: 'Nhập, kiểm tra và chọn bộ dữ liệu bán hàng để phân tích.', icon: Database },
  { path: '/sales', title: 'Sales', description: 'Phân tích doanh thu và lợi nhuận theo nhóm.', icon: BarChart3 },
  { path: '/customers', title: 'Customers', description: 'Phân tích hành vi mua hàng.', icon: Users },
  { path: '/copilot', title: 'AI Copilot', description: 'Hỏi đáp dựa trên dữ liệu kinh doanh.', icon: Sparkles },
  { path: '/reports', title: 'Reports', description: 'Tổng hợp và xuất báo cáo kinh doanh.', icon: FileText },
  { path: '/settings', title: 'Settings', description: 'Thiết lập lựa chọn của ứng dụng.', icon: Settings },
]

function App() {
  const page = pages.find(item => item.path === location.pathname) || pages[0]
  const search = new URLSearchParams(location.search)
  const [menu, setMenu] = useState(false)
  const health = useResource<{ status: string }>('/health')
  const status = health.value?.status === 'ok' ? 'Hệ thống sẵn sàng' : health.loading ? 'Đang kiểm tra' : 'API chưa sẵn sàng'
  return <div className="app">
    <aside className="sidebar">
      <a href="/" className="brand" aria-label="BizIntel AI, về tổng quan">
        <span className="brand-icon"><ChartNoAxesCombined size={22} /></span><span>BizIntel <b>AI</b></span>
      </a>
      <button className="menu-button" aria-label="Menu điều hướng" aria-expanded={menu} aria-controls="main-nav"
        onClick={() => setMenu(!menu)}><Menu size={22} /></button>
      <nav id="main-nav" aria-label="Điều hướng chính" className={menu ? 'nav open' : 'nav'}>
        {pages.map(item => <a key={item.path} href={item.path + (['/', '/sales', '/customers', '/copilot'].includes(item.path) ? location.search : '')}
          aria-current={item.path === page.path ? 'page' : undefined}><item.icon size={18} />{item.title}</a>)}
      </nav>
    </aside>
    <main>
      <header className="topbar"><span>BizIntel AI / {page.title}</span>
        <div className="system-status" role="status"><i className={health.value?.status === 'ok' ? 'online' : ''} />{status}</div>
      </header>
      <div className="content">
        <div className="page-heading"><h1>{page.title}</h1><p>{page.description}</p></div>
        {page.path === '/' ? <Overview search={search} /> : page.path === '/sources' ? <DataSources /> :
          page.path === '/sales' ? <Sales search={search} /> :
          page.path === '/customers' ? <Customers search={search} /> :
          page.path === '/copilot' ? <Copilot search={search} /> :
          <section className="panel empty-state"><span className="tile-icon blue"><page.icon size={22} /></span>
            <h2>Chưa triển khai</h2><a className="button secondary" href="/">Quay về Overview</a>
          </section>}
      </div>
    </main>
  </div>
}

createRoot(document.getElementById('root')!).render(<App />)
