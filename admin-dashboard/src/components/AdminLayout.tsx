import React, { useState, useEffect } from 'react'
import { Link, useLocation, Outlet, useNavigate } from 'react-router-dom'
import { 
  LayoutDashboard, 
  Package, 
  ShoppingBag, 
  Users, 
  Settings, 
  LogOut,
  Menu,
  X,
  Bell,
  Search,
  User,
  ChevronDown,
  Image as ImageIcon,
  FileText,
  BarChart3,
  Gift,
  PlugZap,
  Truck
} from 'lucide-react'
import { authUtils, AuthUser } from '../utils/auth'

const menuItems = [
  {
    label: 'داشبورد',
    icon: LayoutDashboard,
    path: '/dashboard',
  },
  {
    label: 'سفارش‌ها',
    icon: ShoppingBag,
    path: '/orders'
  },
  {
    label: 'محصولات',
    icon: Package,
    path: '/products',
    submenu: [
      { label: 'همه محصولات', path: '/products' },
      { label: 'افزودن محصول', path: '/products/add' },
      { label: 'دسته‌بندی‌ها', path: '/categories' },
      { label: 'برندها', path: '/brands' },
      { label: 'رنگ‌ها و سایزها', path: '/options' },
    ]
  },
  {
    label: 'مشتریان',
    icon: Users,
    path: '/customers',
  },
  {
    label: 'تخفیف‌ها',
    icon: Gift,
    path: '/discounts',
  },
  {
    label: 'نظرات',
    icon: FileText,
    path: '/reviews',
  },
  { label: 'پیام‌ها و خبرنامه', icon: FileText, path: '/messages' },
  {
    label: 'رسانه',
    icon: ImageIcon,
    path: '/media',
  },
  {
    label: 'گزارش‌ها',
    icon: BarChart3,
    path: '/reports',
    submenu: [
      { label: 'فروش', path: '/reports/sales' },
      { label: 'محصولات', path: '/reports/products' },
      { label: 'مشتریان', path: '/reports/customers' },
    ]
  },
  {
    label: 'لاگ‌ها',
    icon: FileText,
    path: '/logs',
  },
  { label: 'روش‌های ارسال', icon: Truck, path: '/settings' },
  { label: 'پیامک و درگاه پرداخت', icon: PlugZap, path: '/connections' },
  { label: 'محتوای سایت و ظاهر', icon: Settings, path: '/site-content' },
]

const AdminLayout: React.FC = () => {
  const navigate = useNavigate()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [expandedMenu, setExpandedMenu] = useState<string | null>(null)
  const [userMenuOpen, setUserMenuOpen] = useState(false)
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null)
  const [headerSearch, setHeaderSearch] = useState('')
  const location = useLocation()

  const [offline, setOffline] = useState(false)

  useEffect(() => {
    let active = true
    const enter = async () => {
      try {
        const signedIn = Boolean(authUtils.getToken()) || await authUtils.refresh()
        if (!active) return
        if (signedIn) setCurrentUser(authUtils.getCurrentUser())
        else navigate('/login', { replace: true })
      } catch { if (active) setOffline(true) }
    }
    void enter()
    return () => { active = false }
  }, [navigate])

  const handleLogout = async () => {
    try { await authUtils.logout(); navigate('/login', { replace: true }) } catch { alert('خروج انجام نشد. اتصال را بررسی کنید و دوباره بزنید.') }
  }

  const toggleSubmenu = (path: string) => {
    setExpandedMenu(expandedMenu === path ? null : path)
  }

  const isActiveLink = (path: string) => {
    return location.pathname === path || location.pathname.startsWith(path + '/')
  }

  // Nothing behind the sign-in is mounted, or requested, before the session is confirmed.
  if (!currentUser) return (
    <div className="grid min-h-screen place-items-center bg-gray-50 text-gray-600">
      {offline ? <p role="alert">ارتباط با سرور برقرار نشد. <button type="button" onClick={() => window.location.reload()} className="underline">دوباره امتحان کن</button></p> : <p role="status">در حال بررسی ورود…</p>}
    </div>
  )

  return (
    <div className="min-h-screen bg-gray-50 flex">
      {/* Sidebar */}
      <aside className={`fixed inset-y-0 right-0 z-50 flex h-screen w-64 shrink-0 flex-col bg-white shadow-lg transform transition-transform duration-300 ease-in-out lg:translate-x-0 lg:sticky lg:top-0 ${
        sidebarOpen ? 'translate-x-0' : 'translate-x-full'
      }`}>
        {/* Logo */}
        <div className="flex shrink-0 items-center justify-between h-16 px-6 border-b border-gray-200">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-primary-600 rounded-lg flex items-center justify-center">
              <Package className="w-5 h-5 text-white" />
            </div>
            <span className="font-bold text-xl text-gray-900">مدیریت دیماه</span>
          </div>
          <button
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-2 rounded-md text-gray-400 hover:text-gray-600"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation */}
        <nav className="mt-6 min-h-0 flex-1 overflow-y-auto px-3 pb-4">
          <ul className="space-y-1">
            {menuItems.map((item) => (
              <li key={item.path}>
                {item.submenu ? (
                  <div>
                    <button
                      onClick={() => toggleSubmenu(item.path)}
                      className={`w-full flex items-center justify-between px-3 py-2 text-sm font-medium rounded-lg transition-colors ${
                        isActiveLink(item.path)
                          ? 'bg-primary-50 text-primary-700 border-l-4 border-primary-600'
                          : 'text-gray-700 hover:bg-gray-50'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <item.icon className="w-5 h-5" />
                        <span>{item.label}</span>
                      </div>
                      <ChevronDown 
                        className={`w-4 h-4 transition-transform ${
                          expandedMenu === item.path ? 'transform rotate-180' : ''
                        }`} 
                      />
                    </button>
                    {expandedMenu === item.path && (
                      <ul className="mt-2 mr-6 space-y-1">
                        {item.submenu.map((subItem) => (
                          <li key={subItem.path}>
                            <Link
                              to={subItem.path}
                              className={`block px-3 py-2 text-sm rounded-lg transition-colors ${
                                location.pathname === subItem.path
                                  ? 'bg-primary-50 text-primary-700'
                                  : 'text-gray-600 hover:bg-gray-50'
                              }`}
                            >
                              {subItem.label}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ) : (
                  <Link
                    to={item.path}
                    className={`flex items-center justify-between px-3 py-2 text-sm font-medium rounded-lg transition-colors ${
                      isActiveLink(item.path)
                        ? 'bg-primary-50 text-primary-700 border-l-4 border-primary-600'
                        : 'text-gray-700 hover:bg-gray-50'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <item.icon className="w-5 h-5" />
                      <span>{item.label}</span>
                    </div>
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </nav>

        {/* User Menu */}
        <div className="shrink-0 p-4 border-t border-gray-200">
          <div className="relative">
            <button
              onClick={() => setUserMenuOpen(!userMenuOpen)}
              className="w-full flex items-center gap-3 p-3 rounded-lg hover:bg-gray-50 transition-colors"
            >
              <div className="w-8 h-8 bg-primary-100 rounded-full flex items-center justify-center">
                <User className="w-4 h-4 text-primary-600" />
              </div>
              <div className="flex-1 text-right">
                <p className="text-sm font-medium text-gray-900">{currentUser.name || 'مدیر سیستم'}</p>
                <p className="text-xs text-gray-500">{currentUser.email}</p>
              </div>
              <ChevronDown className="w-4 h-4 text-gray-400" />
            </button>

            {userMenuOpen && (
              <div className="absolute bottom-full left-0 right-0 mb-2 bg-white rounded-lg shadow-lg border border-gray-200 py-2">
                <Link
                  to="/settings"
                  className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
                >
                  تنظیمات
                </Link>
                <hr className="my-2" />
                <button 
                  onClick={handleLogout}
                  className="w-full text-right px-4 py-2 text-sm text-red-600 hover:bg-red-50 flex items-center gap-2"
                >
                  <LogOut className="w-4 h-4" />
                  خروج از سیستم
                </button>
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="min-w-0 flex-1 flex flex-col min-h-screen">
        {/* Top Header */}
        <header className="bg-white shadow-sm border-b border-gray-200 lg:static">
          <div className="flex items-center justify-between h-16 px-4 lg:px-6">
            {/* Mobile menu button */}
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-md text-gray-400 hover:text-gray-600"
            >
              <Menu className="w-5 h-5" />
            </button>

            {/* Search */}
            <form onSubmit={event => { event.preventDefault(); navigate(`/products${headerSearch.trim() ? `?search=${encodeURIComponent(headerSearch.trim())}` : ''}`) }} className="min-w-0 flex-1 max-w-md mx-4">
              <div className="relative">
                <Search className="absolute right-3 top-3 w-4 h-4 text-gray-400" />
                <input
                  aria-label="جستجوی محصولات در پنل"
                  value={headerSearch}
                  onChange={event => setHeaderSearch(event.target.value)}
                  type="text"
                  placeholder="جستجوی محصول یا شناسه کالا..."
                  className="w-full pl-16 pr-10 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                />
                <button aria-label="جستجوی محصولات در پنل" className="absolute left-2 top-2 text-sm text-blue-700">جستجو</button>
              </div>
            </form>

            {/* Notifications */}
            <div className="flex items-center gap-4">
              <Link to="/messages" aria-label="پیام‌های مشتریان" className="relative p-2 text-gray-400 hover:text-gray-600">
                <Bell className="w-5 h-5" />
              </Link>

              {/* Quick Stats */}
              <Link to="/dashboard" className="hidden text-sm text-blue-700 md:block">آمار واقعی فروشگاه</Link>
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 overflow-auto">
          <Outlet />
        </main>
      </div>

      {/* Sidebar Overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black bg-opacity-50 z-40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}
    </div>
  )
}

export default AdminLayout
