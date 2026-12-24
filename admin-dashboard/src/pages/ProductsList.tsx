import React, { useState, useEffect } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { 
  Plus, 
  Edit, 
  Trash2, 
  Search, 
  Filter,
  Package,
  Eye,
  Image as ImageIcon,
  Tag,
  Star,
  CheckCircle,
  XCircle
} from 'lucide-react'
import { apiUtils } from '../utils/api'

interface Product {
  id: number
  name: string
  slug: string
  category: {
    id: number
    name: string
    slug: string
  }
  brand?: {
    id: number
    name: string
    slug: string
  }
  base_price: number
  min_price: number
  max_price: number
  discount: number
  is_featured: boolean
  is_active: boolean
  total_stock: number
  variants_count: number
  images: Array<{
    id: number
    image: string
    is_primary: boolean
  }>
  created_at: string
  views_count: number
  sales_count: number
}

const ProductsList: React.FC = () => {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  
  const [searchTerm, setSearchTerm] = useState(searchParams.get('search') || '')
  const [categoryFilter, setCategoryFilter] = useState(searchParams.get('category') || 'all')
  const [stockFilter, setStockFilter] = useState('all')
  const [selectedProducts, setSelectedProducts] = useState<number[]>([])
  const [products, setProducts] = useState<Product[]>([])
  const [categories, setCategories] = useState<any[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [pagination, setPagination] = useState({ page: 1, pageSize: 20, total: 0 })

  useEffect(() => {
    // Update category filter from URL params
    const categoryParam = searchParams.get('category')
    if (categoryParam && categoryParam !== categoryFilter) {
      setCategoryFilter(categoryParam)
    }
    setSearchTerm(searchParams.get('search') || '')
    setPagination(prev => ({ ...prev, page: 1 }))
  }, [searchParams])

  useEffect(() => {
    fetchProducts()
  }, [searchTerm, categoryFilter, stockFilter, pagination.page])
  useEffect(() => { fetchCategories() }, [])

  const fetchCategories = async () => {
    try {
      setCategories(await apiUtils.getAll('admin/categories'))
    } catch (error) {
      console.error('Error fetching categories:', error)
    }
  }

  const fetchProducts = async () => {
    setIsLoading(true)
    try {
      const params: any = {
        page: pagination.page,
        page_size: pagination.pageSize
      }
      
      if (categoryFilter !== 'all') {
        params.category_id = categoryFilter
      }
      if (stockFilter === 'low') {
        params.low_stock = 'true'
      } else if (stockFilter === 'out') {
        params.out_of_stock = 'true'
      }
      if (searchTerm) {
        params.search = searchTerm
      }

      const result = await apiUtils.products.list(params)
      
      setProducts((result.data as Product[]) || [])
      setPagination(prev => ({ ...prev, total: result.total || 0 }))
    } catch (error) {
      console.error('Error fetching products:', error)
    } finally {
      setIsLoading(false)
    }
  }

  const handleDeleteProduct = async (id: number) => {
    if (window.confirm('آیا از حذف این محصول اطمینان دارید؟')) {
      try {
        await apiUtils.products.delete(id)
        fetchProducts()
      } catch (error) {
        console.error('Error deleting product:', error)
        alert('خطا در حذف محصول')
      }
    }
  }

  const handleBulkDelete = async () => {
    if (selectedProducts.length === 0) return
    
    if (window.confirm(`آیا از حذف ${selectedProducts.length} محصول انتخابی اطمینان دارید؟`)) {
      try {
        await Promise.all(selectedProducts.map(id => apiUtils.products.delete(id)))
        setSelectedProducts([])
        fetchProducts()
      } catch (error) {
        console.error('Error deleting products:', error)
        alert('خطا در حذف محصولات')
      }
    }
  }

  const toggleProductStatus = async (id: number) => {
    try {
      const product = products.find(p => p.id === id)
      if (product) {
        // Use the dedicated toggle endpoint which doesn't require full product data
        await apiUtils.products.toggleActive(id)
        // Update the product in the list immediately
        setProducts(prev => prev.map(p => 
          p.id === id ? { ...p, is_active: !p.is_active } : p
        ))
      }
    } catch (error) {
      console.error('Error updating product status:', error)
      alert('خطا در تغییر وضعیت محصول')
    }
  }

  const handleSelectAll = () => {
    setSelectedProducts(
      selectedProducts.length === products.length ? [] : products.map(p => p.id)
    )
  }

  const handleSelectProduct = (id: number) => {
    setSelectedProducts(prev => 
      prev.includes(id) 
        ? prev.filter(p => p !== id)
        : [...prev, id]
    )
  }

  const getStockStatus = (product: Product) => {
    if (product.total_stock === 0) return { label: 'ناموجود', color: 'text-red-600 bg-red-50' }
    if (product.total_stock < 10) return { label: 'موجودی کم', color: 'text-yellow-600 bg-yellow-50' }
    return { label: 'موجود', color: 'text-green-600 bg-green-50' }
  }

  if (isLoading) {
    return (
      <div className="p-6">
        <div className="animate-pulse space-y-4">
          {[1, 2, 3, 4, 5].map(i => (
            <div key={i} className="h-20 bg-gray-200 rounded-lg"></div>
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">مدیریت محصولات</h1>
          <p className="text-gray-600 mt-1">مشاهده و مدیریت تمام محصولات فروشگاه</p>
        </div>
        <Link 
          to="/products/add"
          className="btn-primary flex items-center gap-2"
        >
          <Plus className="w-4 h-4" />
          افزودن محصول جدید
        </Link>
      </div>

      {/* Filters */}
      <div className="dashboard-card mb-6">
        <div className="flex flex-col lg:flex-row gap-4">
          {/* Search */}
          <div className="flex-1">
            <div className="relative">
              <Search className="absolute right-3 top-3 w-4 h-4 text-gray-400" />
              <input
                type="text"
                placeholder="جستجو در محصولات..."
                className="w-full pl-4 pr-10 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                value={searchTerm}
                onChange={(e) => { setSearchTerm(e.target.value); setPagination(prev => ({ ...prev, page: 1 })) }}
              />
            </div>
          </div>

          {/* Category Filter */}
          <div className="lg:w-48">
            <select
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
              value={categoryFilter}
              onChange={(e) => { setCategoryFilter(e.target.value); setPagination(prev => ({ ...prev, page: 1 })) }}
            >
              <option value="all">همه دسته‌ها</option>
              {categories.map(category => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </div>

          {/* Stock Filter */}
          <div className="lg:w-48">
            <select
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
              value={stockFilter}
              onChange={(e) => { setStockFilter(e.target.value); setPagination(prev => ({ ...prev, page: 1 })) }}
            >
              <option value="all">همه موجودی‌ها</option>
              <option value="low">موجودی کم</option>
              <option value="out">ناموجود</option>
            </select>
          </div>

          <button className="btn-secondary flex items-center gap-2">
            <Filter className="w-4 h-4" />
            فیلتر پیشرفته
          </button>
        </div>
      </div>

      {/* Bulk Actions */}
      {selectedProducts.length > 0 && (
        <div className="dashboard-card mb-6 bg-blue-50 border-blue-200">
          <div className="flex items-center justify-between">
            <p className="text-blue-800 font-medium">
              {selectedProducts.length} محصول انتخاب شده
            </p>
            <div className="flex items-center gap-3">
              <button className="text-blue-600 hover:text-blue-800 text-sm font-medium">
                ویرایش دسته‌ای
              </button>
              <button 
                onClick={handleBulkDelete}
                className="text-red-600 hover:text-red-800 text-sm font-medium flex items-center gap-1"
              >
                <Trash2 className="w-4 h-4" />
                حذف انتخاب شده‌ها
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Products Table */}
      <div className="dashboard-card">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-gray-200">
                <th className="text-right py-3 px-4">
                  <input
                    type="checkbox"
                    checked={selectedProducts.length === products.length && products.length > 0}
                    onChange={handleSelectAll}
                    className="rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                  />
                </th>
                <th className="text-right py-3 px-4 font-semibold text-gray-700">محصول</th>
                <th className="text-right py-3 px-4 font-semibold text-gray-700">دسته‌بندی</th>
                <th className="text-right py-3 px-4 font-semibold text-gray-700">قیمت</th>
                <th className="text-right py-3 px-4 font-semibold text-gray-700">موجودی</th>
                <th className="text-right py-3 px-4 font-semibold text-gray-700">فروش</th>
                <th className="text-right py-3 px-4 font-semibold text-gray-700">وضعیت</th>
                <th className="text-right py-3 px-4 font-semibold text-gray-700">عملیات</th>
              </tr>
            </thead>
            <tbody>
              {products.map((product) => {
                const stockStatus = getStockStatus(product)
                return (
                  <tr key={product.id} className="border-b border-gray-100 hover:bg-gray-50">
                    <td className="py-3 px-4">
                      <input
                        type="checkbox"
                        checked={selectedProducts.includes(product.id)}
                        onChange={() => handleSelectProduct(product.id)}
                        className="rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                      />
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 bg-gray-100 rounded-lg flex items-center justify-center overflow-hidden">
                          {product.images?.[0]?.image ? (
                            <img 
                              src={product.images[0].image} 
                              alt={product.name}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <ImageIcon className="w-6 h-6 text-gray-400" />
                          )}
                        </div>
                        <div>
                          <button
                            onClick={() => navigate(`/products/${product.id}`)}
                            className="font-medium text-gray-900 hover:text-primary-600 flex items-center gap-2 text-right"
                          >
                            {product.name}
                            {product.is_featured && <Star className="w-4 h-4 text-yellow-500 fill-current" />}
                          </button>
                          <p className="text-sm text-gray-500">
                            {product.variants_count} تنوع • {product.views_count} بازدید
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2">
                        <Tag className="w-4 h-4 text-gray-400" />
                        <span className="text-sm">{product.category?.name ?? 'بایگانی‌شده'}</span>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div>
                        {product.discount > 0 ? (
                          <>
                            <p className="font-semibold text-green-600">
                              {Number(product.min_price).toLocaleString('fa-IR')} تومان
                            </p>
                            <p className="text-xs text-gray-500 line-through">
                              {Number(product.base_price).toLocaleString('fa-IR')}
                            </p>
                          </>
                        ) : (
                          <p className="font-semibold">
                            {Number(product.base_price).toLocaleString('fa-IR')} تومان
                          </p>
                        )}
                        {product.discount > 0 && (
                          <span className="bg-orange-100 text-orange-800 px-2 py-1 rounded-full text-xs font-medium">
                            {product.discount}% تخفیف
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2">
                        <Package className="w-4 h-4 text-gray-400" />
                        <span className={`px-2 py-1 rounded-full text-xs font-medium ${stockStatus.color}`}>
                          {product.total_stock} ({stockStatus.label})
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <span className="text-sm font-medium">{product.sales_count || 0} فروش</span>
                    </td>
                    <td className="py-3 px-4">
                      <span className={`px-3 py-1 rounded-full text-xs font-medium ${
                        product.is_active 
                          ? 'bg-green-100 text-green-800' 
                          : 'bg-red-100 text-red-800'
                      }`}>
                        {product.is_active ? 'فعال' : 'غیرفعال'}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => navigate(`/products/${product.id}`)}
                          className="p-2 text-gray-400 hover:text-primary-600 hover:bg-primary-50 rounded-lg transition-colors"
                          title="مشاهده جزئیات"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => navigate(`/products/edit/${product.id}`)}
                          className="p-2 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                          title="ویرایش"
                        >
                          <Edit className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => toggleProductStatus(product.id)}
                          className={`p-2 rounded-lg transition-colors ${
                            product.is_active
                              ? 'text-gray-400 hover:text-red-600 hover:bg-red-50'
                              : 'text-gray-400 hover:text-green-600 hover:bg-green-50'
                          }`}
                          title={product.is_active ? 'غیرفعال کردن' : 'فعال کردن'}
                        >
                          {product.is_active ? <XCircle className="w-4 h-4" /> : <CheckCircle className="w-4 h-4" />}
                        </button>
                        <button
                          onClick={() => handleDeleteProduct(product.id)}
                          className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                          title="حذف"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {pagination.total > pagination.pageSize && (
          <div className="flex items-center justify-between px-6 py-4 border-t border-gray-200">
            <div className="text-sm text-gray-600">
              نمایش {((pagination.page - 1) * pagination.pageSize) + 1} تا {Math.min(pagination.page * pagination.pageSize, pagination.total)} از {pagination.total} محصول
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setPagination(prev => ({ ...prev, page: Math.max(1, prev.page - 1) }))}
                disabled={pagination.page === 1}
                className="px-3 py-2 text-sm text-gray-600 hover:text-gray-900 disabled:opacity-50"
              >
                قبلی
              </button>
              <span className="px-3 py-2 text-sm font-medium">
                {pagination.page}
              </span>
              <button
                onClick={() => setPagination(prev => ({ ...prev, page: prev.page + 1 }))}
                disabled={pagination.page * pagination.pageSize >= pagination.total}
                className="px-3 py-2 text-sm text-gray-600 hover:text-gray-900 disabled:opacity-50"
              >
                بعدی
              </button>
            </div>
          </div>
        )}

        {/* Empty State */}
        {products.length === 0 && !isLoading && (
          <div className="text-center py-12">
            <Package className="w-12 h-12 text-gray-400 mx-auto mb-4" />
            <p className="text-gray-600 mb-4">هیچ محصولی یافت نشد</p>
            <Link 
              to="/products/add"
              className="btn-primary inline-flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              افزودن اولین محصول
            </Link>
          </div>
        )}
      </div>

      {/* Quick Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mt-6">
        <div className="dashboard-card text-center">
          <h3 className="text-2xl font-bold text-gray-900">{products.length}</h3>
          <p className="text-gray-600">کل محصولات</p>
        </div>
        <div className="dashboard-card text-center">
          <h3 className="text-2xl font-bold text-green-600">
            {products.filter(p => p.total_stock > 10).length}
          </h3>
          <p className="text-gray-600">موجود</p>
        </div>
        <div className="dashboard-card text-center">
          <h3 className="text-2xl font-bold text-yellow-600">
            {products.filter(p => p.total_stock > 0 && p.total_stock <= 10).length}
          </h3>
          <p className="text-gray-600">موجودی کم</p>
        </div>
        <div className="dashboard-card text-center">
          <h3 className="text-2xl font-bold text-red-600">
            {products.filter(p => p.total_stock === 0).length}
          </h3>
          <p className="text-gray-600">ناموجود</p>
        </div>
      </div>
    </div>
  )
}

export default ProductsList
