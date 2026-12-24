import React, { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  Package,
  Image,
  Palette,
  Eye,
  ShoppingBag,
  Star,
  Edit2,
  Save,
  X
} from 'lucide-react'
import { apiUtils } from '../utils/api'

interface ProductImage {
  id: number
  image: string
  alt_text: string
}

interface ProductVariant {
  id: number
  sku: string
  price: number
  stock: number
  size?: {
    id: number
    name: string
  } | null
  color?: {
    id: number
    name: string
    hex_code: string
  } | null
  is_active: boolean
}

interface ProductDetails {
  id: number
  name: string
  slug: string
  description: string
  category: {
    id: number
    name: string
  }
  brand?: {
    id: number
    name: string
  }
  images: ProductImage[]
  variants: ProductVariant[]
  is_active: boolean
  is_featured: boolean
  created_at: string
  updated_at: string
}

const ProductDetail: React.FC = () => {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [product, setProduct] = useState<ProductDetails | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isEditing, setIsEditing] = useState(false)
  const [editedProduct, setEditedProduct] = useState<ProductDetails | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [activeImageIndex, setActiveImageIndex] = useState(0)

  useEffect(() => {
    fetchProductDetails()
  }, [id])

  const fetchProductDetails = async () => {
    if (!id || isNaN(parseInt(id))) {
      setError('شناسه محصول نامعتبر است')
      setIsLoading(false)
      return
    }
    setIsLoading(true)
    try {
      const data = await apiUtils.products.get(parseInt(id))
      setProduct(data as ProductDetails)
      setEditedProduct(data as ProductDetails)
    } catch (err) {
      setError('خطا در بارگذاری اطلاعات محصول')
      console.error('Error fetching product:', err)
    } finally {
      setIsLoading(false)
    }
  }

  const handleSave = async () => {
    if (!editedProduct) return
    try {
      await apiUtils.products.update(editedProduct.id, editedProduct)
      setProduct(editedProduct)
      setIsEditing(false)
    } catch (err) {
      setError('خطا در به‌روزرسانی محصول')
      console.error('Error updating product:', err)
    }
  }

  if (isLoading) {
    return (
      <div className="p-6">
        <div className="animate-pulse space-y-4">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-24 bg-gray-200 rounded-lg"></div>
          ))}
        </div>
      </div>
    )
  }

  if (!product) {
    return (
      <div className="p-6">
        <div className="text-center">
          <p className="text-gray-600">محصول یافت نشد</p>
          <button
            onClick={() => navigate('/products')}
            className="mt-4 btn-primary"
          >
            بازگشت به لیست محصولات
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="p-6">
      {/* Header */}
      <div className="flex items-center gap-4 mb-6">
        <button
          onClick={() => navigate('/products')}
          className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
        >
          <ArrowLeft className="w-6 h-6 text-gray-600" />
        </button>
        <div className="flex-1">
          <h1 className="text-3xl font-bold text-gray-900">جزئیات محصول</h1>
          <p className="text-gray-600 mt-1">{product.name}</p>
        </div>
        <div className="flex gap-2">
          {!isEditing ? (
            <button
              onClick={() => setIsEditing(true)}
              className="btn-secondary flex items-center gap-2"
            >
              <Edit2 className="w-4 h-4" />
              ویرایش
            </button>
          ) : (
            <>
              <button
                onClick={handleSave}
                className="btn-primary flex items-center gap-2"
              >
                <Save className="w-4 h-4" />
                ذخیره
              </button>
              <button
                onClick={() => {
                  setIsEditing(false)
                  setEditedProduct(product)
                }}
                className="btn-secondary flex items-center gap-2"
              >
                <X className="w-4 h-4" />
                انصراف
              </button>
            </>
          )}
        </div>
      </div>

      {error && (
        <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg text-red-800">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
        {/* Product Images */}
        <div className="dashboard-card">
          <h3 className="font-semibold text-gray-900 mb-4 flex items-center gap-2">
            <Image className="w-5 h-5" />
            تصاویر محصول
          </h3>
          {product.images.length > 0 ? (
            <div className="space-y-4">
              {/* Main Image */}
              <div className="aspect-square bg-gray-100 rounded-lg overflow-hidden">
                <img
                  src={product.images[activeImageIndex]?.image}
                  alt={product.images[activeImageIndex]?.alt_text}
                  className="w-full h-full object-cover"
                />
              </div>
              {/* Thumbnail Images */}
              {product.images.length > 1 && (
                <div className="grid grid-cols-4 gap-2">
                  {product.images.map((image, index) => (
                    <button
                      key={image.id}
                      onClick={() => setActiveImageIndex(index)}
                      className={`aspect-square bg-gray-100 rounded-lg overflow-hidden border-2 transition-colors ${
                        index === activeImageIndex ? 'border-primary-500' : 'border-transparent'
                      }`}
                    >
                      <img
                        src={image.image}
                        alt={image.alt_text}
                        className="w-full h-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="aspect-square bg-gray-100 rounded-lg flex items-center justify-center">
              <Image className="w-12 h-12 text-gray-400" />
              <p className="text-gray-500 mt-2">تصویری موجود نیست</p>
            </div>
          )}
        </div>

        {/* Product Info */}
        <div className="dashboard-card">
          <h3 className="font-semibold text-gray-900 mb-4 flex items-center gap-2">
            <Package className="w-5 h-5" />
            اطلاعات محصول
          </h3>
          <div className="space-y-4">
            {!isEditing ? (
              <>
                <div>
                  <label className="block text-sm text-gray-500 mb-1">نام محصول</label>
                  <p className="font-medium">{product.name}</p>
                </div>
                <div>
                  <label className="block text-sm text-gray-500 mb-1">دسته‌بندی</label>
                  <p className="font-medium">{product.category?.name ?? 'بایگانی‌شده؛ دسته‌اش حذف شده است'}</p>
                </div>
                {product.brand && (
                  <div>
                    <label className="block text-sm text-gray-500 mb-1">برند</label>
                    <p className="font-medium">{product.brand.name}</p>
                  </div>
                )}
                <div>
                  <label className="block text-sm text-gray-500 mb-1">توضیحات</label>
                  <p className="text-gray-700 whitespace-pre-wrap">{product.description}</p>
                </div>
                <div className="flex gap-4">
                  <div className="flex items-center gap-2">
                    <Eye className={`w-4 h-4 ${product.is_active ? 'text-green-500' : 'text-gray-400'}`} />
                    <span className={product.is_active ? 'text-green-700' : 'text-gray-500'}>
                      {product.is_active ? 'فعال' : 'غیرفعال'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Star className={`w-4 h-4 ${product.is_featured ? 'text-yellow-500' : 'text-gray-400'}`} />
                    <span className={product.is_featured ? 'text-yellow-700' : 'text-gray-500'}>
                      {product.is_featured ? 'ویژه' : 'عادی'}
                    </span>
                  </div>
                </div>
              </>
            ) : (
              <>
                <div>
                  <label className="block text-sm text-gray-500 mb-1">نام محصول</label>
                  <input
                    type="text"
                    value={editedProduct?.name || ''}
                    onChange={(e) =>
                      setEditedProduct(prev => prev ? { ...prev, name: e.target.value } : null)
                    }
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                  />
                </div>
                <div>
                  <label className="block text-sm text-gray-500 mb-1">توضیحات</label>
                  <textarea
                    rows={4}
                    value={editedProduct?.description || ''}
                    onChange={(e) =>
                      setEditedProduct(prev => prev ? { ...prev, description: e.target.value } : null)
                    }
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent resize-none"
                  />
                </div>
                <div className="flex gap-4">
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={editedProduct?.is_active || false}
                      onChange={(e) =>
                        setEditedProduct(prev => prev ? { ...prev, is_active: e.target.checked } : null)
                      }
                      className="rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                    />
                    فعال
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={editedProduct?.is_featured || false}
                      onChange={(e) =>
                        setEditedProduct(prev => prev ? { ...prev, is_featured: e.target.checked } : null)
                      }
                      className="rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                    />
                    محصول ویژه
                  </label>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Product Stats */}
        <div className="dashboard-card">
          <h3 className="font-semibold text-gray-900 mb-4 flex items-center gap-2">
            <ShoppingBag className="w-5 h-5" />
            آمار محصول
          </h3>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="text-center p-3 bg-blue-50 rounded-lg">
                <p className="text-2xl font-bold text-blue-600">{product.variants.length}</p>
                <p className="text-sm text-blue-700">تنوع محصول</p>
              </div>
              <div className="text-center p-3 bg-green-50 rounded-lg">
                <p className="text-2xl font-bold text-green-600">
                  {product.variants.reduce((sum, variant) => sum + variant.stock, 0)}
                </p>
                <p className="text-sm text-green-700">موجودی کل</p>
              </div>
            </div>
            <div>
              <p className="text-sm text-gray-500 mb-1">محدوده قیمت</p>
              <p className="font-bold text-lg">
                {Math.min(...product.variants.map(v => v.price)).toLocaleString('fa')} - {' '}
                {Math.max(...product.variants.map(v => v.price)).toLocaleString('fa')} تومان
              </p>
            </div>
            <div>
              <p className="text-sm text-gray-500 mb-1">تاریخ ایجاد</p>
              <p className="font-medium">
                {new Date(product.created_at).toLocaleDateString('fa')}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Product Variants */}
      <div className="dashboard-card">
        <h3 className="font-semibold text-gray-900 mb-4 flex items-center gap-2">
          <Palette className="w-5 h-5" />
          تنوعات محصول
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-gray-200">
                <th className="text-right py-3 px-4 font-semibold text-gray-700">SKU</th>
                <th className="text-right py-3 px-4 font-semibold text-gray-700">رنگ</th>
                <th className="text-right py-3 px-4 font-semibold text-gray-700">سایز</th>
                <th className="text-right py-3 px-4 font-semibold text-gray-700">قیمت</th>
                <th className="text-right py-3 px-4 font-semibold text-gray-700">موجودی</th>
                <th className="text-right py-3 px-4 font-semibold text-gray-700">وضعیت</th>
              </tr>
            </thead>
            <tbody>
              {product.variants.map((variant) => (
                <tr key={variant.id} className="border-b border-gray-100 hover:bg-gray-50">
                  <td className="py-3 px-4">
                    <span className="font-mono text-sm">{variant.sku}</span>
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-2">
                      <div
                        className="w-4 h-4 rounded-full border border-gray-300"
                        style={{ backgroundColor: variant.color?.hex_code || 'transparent' }}
                      ></div>
                      <span>{variant.color?.name || 'بدون رنگ'}</span>
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <span>{variant.size?.name || 'بدون سایز'}</span>
                  </td>
                  <td className="py-3 px-4">
                    <span className="font-semibold">
                      {variant.price.toLocaleString('fa')} تومان
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    <span className={`font-semibold ${variant.stock < 5 ? 'text-red-600' : 'text-green-600'}`}>
                      {variant.stock} عدد
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    <span className={`px-2 py-1 rounded-full text-xs ${
                      variant.is_active ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
                    }`}>
                      {variant.is_active ? 'فعال' : 'غیرفعال'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

export default ProductDetail
