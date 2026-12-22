import React, { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { 
  ShoppingBag, 
  Users, 
  Package,  
  AlertTriangle,
  DollarSign,
  ShoppingCart
} from 'lucide-react'
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell
} from 'recharts'
import { apiUtils } from '../utils/api'
import { formatDate, formatMoney } from '../utils/format'

const StatCard: React.FC<{
  title: string
  value: string | number
  icon: React.ReactNode
  color: string
}> = ({ title, value, icon, color }) => (
  <div className="dashboard-card">
    <div className="flex items-center justify-between">
      <div>
        <p className="text-sm font-medium text-gray-600 mb-1">{title}</p>
        <p className="text-2xl font-bold text-gray-900">{value}</p>
      </div>
      <div className={`p-3 rounded-full ${color}`}>
        {icon}
      </div>
    </div>
  </div>
)

const Dashboard: React.FC = () => {
  const navigate = useNavigate()
  const [statsData, setStatsData] = useState({
    totalSales: 0,
    totalOrders: 0,
    totalProducts: 0,
    totalUsers: 0,
  })
  const [recentOrders, setRecentOrders] = useState<any[]>([])
  const [lowStockProducts, setLowStockProducts] = useState<any[]>([])
  const [salesChart, setSalesChart] = useState<any[]>([])
  const [categoryData, setCategoryData] = useState<any[]>([])
  const [isLoading, setIsLoading] = useState(true)

  const [days, setDays] = useState(7)

  useEffect(() => {
    fetchDashboardData(days)
  }, [days])

  const fetchDashboardData = async (period: number) => {
    setIsLoading(true)
    try {
      const [dashboardStats, chartData] = await Promise.all([
        apiUtils.dashboard.getStats(),
        apiUtils.dashboard.getSalesChart(period),
      ])

      setStatsData({
        totalSales: Number(dashboardStats.totalSales || 0),
        totalOrders: Number(dashboardStats.totalOrders || 0),
        totalProducts: Number(dashboardStats.totalProducts || 0),
        totalUsers: Number(dashboardStats.totalUsers || 0),
      })

      setRecentOrders(
        (dashboardStats.recentOrders || []).map((order: any) => ({
          id: order.id,
          customer: order.customer_name || order.customer_mobile || 'کاربر',
          amount: Number(order.total_amount || order.total || 0),
          time: formatDate(order.created_at),
          status: order.status,
          order_number: order.order_number,
        }))
      )

      setLowStockProducts(dashboardStats.lowStockProducts || [])
      setCategoryData(
        (dashboardStats.categoryData || []).map((item: any, index: number) => ({
          ...item,
          color: ['#7a1f2e', '#23344f', '#d9a24a', '#2f5d4c', '#a3233a', '#7fa3b5', '#8a5a34', '#c9a3a8'][index % 8],
        }))
      )
      setSalesChart(
        (chartData || []).map((item: any) => ({
          day: new Date(item.date).toLocaleDateString('fa-IR', period > 7 ? { month: 'short', day: 'numeric' } : { weekday: 'short' }),
          sales: Number(item.sales || 0),
        }))
      )
    } catch (error) {
      console.error('Error fetching dashboard data:', error)
      setStatsData({
        totalSales: 0,
        totalOrders: 0,
        totalProducts: 0,
        totalUsers: 0,
      })
      setRecentOrders([])
      setLowStockProducts([])
      setCategoryData([])
      setSalesChart([])
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">داشبورد مدیریت</h1>
          <p className="text-gray-600 mt-1">خلاصه‌ای از عملکرد فروشگاه شما</p>
        </div>
        <div className="flex items-center gap-3">
          <select aria-label="بازهٔ نمودار فروش" value={days} onChange={event => setDays(Number(event.target.value))} className="px-4 py-2 border border-gray-300 rounded-lg">
            <option value={7}>۷ روز گذشته</option>
            <option value={30}>۳۰ روز گذشته</option>
            <option value={90}>۹۰ روز گذشته</option>
          </select>
        </div>
      </div>

      {/* Stats Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {[1,2,3,4].map(i => (
            <div key={i} className="dashboard-card animate-pulse">
              <div className="h-20 bg-gray-200 rounded"></div>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          <StatCard
            title="کل فروش"
            value={formatMoney(statsData.totalSales)}
            icon={<DollarSign className="w-6 h-6 text-white" />}
            color="bg-green-500"
          />
          <StatCard
            title="تعداد سفارش‌ها"
            value={statsData.totalOrders.toLocaleString('fa')}
            icon={<ShoppingBag className="w-6 h-6 text-white" />}
            color="bg-blue-500"
          />
          <StatCard
            title="محصولات"
            value={statsData.totalProducts.toLocaleString('fa')}
            icon={<Package className="w-6 h-6 text-white" />}
            color="bg-purple-500"
          />
          <StatCard
            title="مشتریان"
            value={statsData.totalUsers.toLocaleString('fa')}
            icon={<Users className="w-6 h-6 text-white" />}
            color="bg-orange-500"
          />
        </div>
      )}

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Sales Chart */}
        <div className="dashboard-card">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">فروش روزانه (تومان)</h3>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={salesChart}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="day" />
              <YAxis width={80} tickFormatter={(value: number) => value.toLocaleString('fa-IR')} />
              <Tooltip formatter={(value: any) => [`${value.toLocaleString('fa')} تومان`, 'فروش']} />
              <Bar dataKey="sales" fill="#7a1f2e" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Category Distribution */}
        <div className="dashboard-card">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">تعداد مدل در هر دسته</h3>
          <ResponsiveContainer width="100%" height={300}>
            <PieChart>
              <Pie
                data={categoryData}
                cx="50%"
                cy="50%"
                innerRadius={60}
                outerRadius={120}
                dataKey="value"
              >
                {categoryData.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip formatter={(value: any) => [`${Number(value).toLocaleString('fa-IR')} مدل`, 'تعداد']} />
            </PieChart>
          </ResponsiveContainer>
          <div className="flex flex-wrap justify-center gap-x-4 gap-y-2 mt-4">
            {categoryData.map((item, index) => (
              <div key={index} className="flex items-center gap-2">
                <div className={`w-3 h-3 rounded-full`} style={{ backgroundColor: item.color }}></div>
                <span className="text-sm text-gray-600">{item.name} ({Number(item.value).toLocaleString('fa-IR')})</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Orders */}
        <div className="dashboard-card">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-gray-900">سفارش‌های اخیر</h3>
            <button className="text-primary-600 hover:text-primary-700 text-sm font-medium">
              مشاهده همه
            </button>
          </div>
          <div className="space-y-3">
            {recentOrders.map((order) => (
              <button
                key={order.id}
                onClick={() => navigate(`/orders/${order.id}`)}
                className="w-full flex items-center justify-between p-3 bg-gray-50 hover:bg-gray-100 rounded-lg transition-colors text-left"
              >
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 bg-primary-100 rounded-full flex items-center justify-center">
                    <ShoppingCart className="w-4 h-4 text-primary-600" />
                  </div>
                  <div>
                    <p className="font-medium text-gray-900">{order.customer}</p>
                    <p className="text-sm text-gray-500">{order.time}</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="font-semibold text-gray-900">{formatMoney(order.amount)}</p>
                  <span className={`inline-flex px-2 py-1 text-xs rounded-full ${
                    order.status === 'delivered' ? 'bg-green-100 text-green-800' :
                    order.status === 'shipped' ? 'bg-blue-100 text-blue-800' :
                    order.status === 'processing' ? 'bg-yellow-100 text-yellow-800' :
                    'bg-gray-100 text-gray-800'
                  }`}>
                    {order.status === 'delivered' ? 'تحویل شده' :
                     order.status === 'shipped' ? 'ارسال شده' :
                     order.status === 'processing' ? 'در حال پردازش' :
                     order.status === 'paid' ? 'پرداخت شده' :
                     'در انتظار'}
                  </span>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Low Stock Alert */}
        <div className="dashboard-card">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-gray-900">هشدار موجودی کم</h3>
            <AlertTriangle className="w-5 h-5 text-red-500" />
          </div>
          <div className="space-y-3">
            {lowStockProducts.map((item: any, index: number) => (
              <div key={index} className="flex items-center justify-between p-3 bg-red-50 rounded-lg border border-red-100">
                <div className="flex items-center gap-3">
                  <Package className="w-5 h-5 text-red-500" />
                  <div>
                    <p className="font-medium text-gray-900">{item.name}</p>
                    <p className="text-sm text-gray-500">حداقل مورد نیاز: {item.minStock}</p>
                  </div>
                </div>
                <div className="text-right">
                  <span className="text-lg font-bold text-red-600">{item.total_stock}</span>
                  <p className="text-xs text-gray-500">باقی مانده</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

export default Dashboard