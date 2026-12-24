import React, { useState, useEffect } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  ArrowRight,
  Save,
  Upload,
  X,
  Plus,
  Minus,
  Tag,
  Package,
  Palette,
  DollarSign,
  Image as ImageIcon
} from 'lucide-react'
import { apiClient, apiUtils } from '../utils/api'

interface ProductForm {
  name: string
  description: string
  short_description: string
  slug: string
  meta_title: string
  meta_description: string
  specifications: Array<{ name: string; value: string }>
  category: number | ''
  brand: number | ''
  base_price: number | ''
  discount: number | ''
  is_featured: boolean
  is_active: boolean
  tags: string[]
  variants: ProductVariant[]
  images: File[]
}

interface ProductVariant {
  id?: number
  color: number | ''
  size: number | ''
  price: number | ''
  compare_at_price?: number | ''
  is_active?: boolean
  stock_quantity: number | ''
  sku: string
}

interface Category {
  id: number
  name: string
  parent?: { id: number } | null
  sizes?: number[]
}

interface Color {
  id: number
  name: string
  hex_code: string
}

interface Size {
  id: number
  name: string
}

const ProductAdd: React.FC = () => {
  const navigate = useNavigate()
  const { id } = useParams<{ id: string }>()
  const isEditMode = Boolean(id)
  
  const [isLoading, setIsLoading] = useState(true) // Start with loading true
  const [categories, setCategories] = useState<Category[]>([])
  const [brands, setBrands] = useState<Category[]>([])
  const [colors, setColors] = useState<Color[]>([])
  const [sizes, setSizes] = useState<Size[]>([])
  const [runColor, setRunColor] = useState<number | ''>('')
  const [runStock, setRunStock] = useState<number | ''>(1)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [imagePreview, setImagePreview] = useState<string[]>([])  
  const [existingImages, setExistingImages] = useState<Array<{ id: number; image: string; color: number | null }>>([])
  const [loadError, setLoadError] = useState<string | null>(null)

  const [formData, setFormData] = useState<ProductForm>({
    name: '',
    description: '',
    short_description: '',
    slug: '',
    specifications: [],
    meta_title: '',
    meta_description: '',
    category: '',
    brand: '',
    base_price: '',
    discount: 0,
    is_featured: false,
    is_active: true,
    tags: [],
    variants: [{
      color: '',
      size: '',
      price: '',
      stock_quantity: '',
      sku: ''
    }],
    images: []
  })

  useEffect(() => {
    fetchInitialData().then(() => { if (isEditMode && id) return fetchProductData(parseInt(id)) })
  }, [id, isEditMode])

  const fetchProductData = async (productId: number) => {
    try {
      setIsLoading(true)
      const product = await apiUtils.products.get(productId) as any
      // Populate form with existing product data
      setFormData({
        name: product.name || '',
        description: product.description || '',
        short_description: product.short_description || '',
        slug: product.slug || '',
        specifications: Object.entries(product.specifications || {}).map(([name, value]) => ({ name, value: String(value) })),
        meta_title: product.meta_title || '',
        meta_description: product.meta_description || '',
        category: product.category?.id || '',
        brand: product.brand?.id || '',
        base_price: product.base_price || '',
        discount: product.discount || 0,
        is_featured: product.is_featured || false,
        is_active: product.is_active !== undefined ? product.is_active : true,
        tags: product.tags || [],
        variants: product.variants && product.variants.length > 0 ? product.variants.map((v: any) => ({
          id: v.id,
          color: v.color?.id || '',
          size: v.size?.id || '',
          price: v.price || '',
          compare_at_price: v.compare_at_price || '',
          is_active: v.is_active !== false,
          stock_quantity: v.stock ?? v.stock_quantity ?? 0,
          sku: v.sku || ''
        })) : [{
          color: '',
          size: '',
          price: '',
          stock_quantity: '',
          sku: ''
        }],
        images: [] // Will be handled separately for existing images
      })
      
      // Handle existing images if any
      if (product.images && product.images.length > 0) {
        setExistingImages(product.images)
      }
    } catch (error) {
      console.error('Error fetching product data:', error)
      alert('خطا در بارگذاری اطلاعات محصول')
      navigate('/products')
    } finally {
      setIsLoading(false)
    }
  }

  const fetchInitialData = async () => {
    try {
      setIsLoading(true)
      setLoadError(null)
      const readAll = async (resource: string) => {
        let page = 1, items: any[] = []
        while (true) { const { data } = await apiClient.get(`/${resource}/`, { params: { page } }); items = [...items, ...(data.results || data)]; if (!data.next) return items; page += 1 }
      }
      const [categoryData, colorData, sizeData, brandData] = await Promise.all([
        readAll('admin/categories'), readAll('colors'), readAll('sizes'), readAll('admin/brands'),
      ])
      setCategories(categoryData); setBrands(brandData); setColors(colorData); setSizes(sizeData)
    } catch (error) {
      console.error('Error fetching initial data:', error)
      setLoadError('خطا در بارگذاری داده‌های اولیه')
    } finally {
      setIsLoading(false)
    }
  }

  const handleInputChange = (field: keyof ProductForm, value: any) => {
    setFormData(prev => ({ ...prev, [field]: value }))
    // Clear error when user starts typing
    if (errors[field]) {
      setErrors(prev => ({ ...prev, [field]: '' }))
    }
  }

  const handleVariantChange = (index: number, field: keyof ProductVariant, value: any) => {
    const newVariants = [...formData.variants]
    newVariants[index] = { ...newVariants[index], [field]: value }
    
    // Auto-generate SKU if not manually set
    if (field === 'color' || field === 'size') {
      const variant = newVariants[index]
      const colorName = colors.find(c => c.id === variant.color)?.name || ''
      const sizeName = sizes.find(s => s.id === variant.size)?.name || ''
      if (colorName && sizeName && !variant.sku.includes('MANUAL')) {
        newVariants[index].sku = `${formData.name.substring(0, 3).toUpperCase()}-${colorName}-${sizeName}`.replace(/\s/g, '')
      }
    }
    
    setFormData(prev => ({ ...prev, variants: newVariants }))
  }

  const chosenCategory = categories.find(item => item.id === formData.category)
  const department = categories.find(item => item.id === (chosenCategory?.parent?.id ?? chosenCategory?.id))
  // Until a category is chosen, or when its department lists no sizes, every size is on offer.
  const departmentSizes = department?.sizes?.length ? sizes.filter(size => department.sizes!.includes(size.id)) : sizes

  /** One pair of every size of the department in the chosen colour; sizes already listed are left alone. */
  const addWholeRun = () => {
    const color = runColor
    const kept = formData.variants.filter(item => item.id || item.size || item.sku || item.price)
    const missing = departmentSizes.filter(size => !kept.some(item => item.size === size.id && item.color === color))
    const colorName = colors.find(item => item.id === color)?.name || ''
    const batch = Math.random().toString(36).slice(2, 6)
    setFormData(prev => ({ ...prev, variants: [...kept, ...missing.map(size => ({
      color, size: size.id, price: formData.base_price, stock_quantity: runStock,
      sku: [formData.name.slice(0, 20), colorName, size.name, batch].filter(Boolean).join('-').replace(/\s+/g, '-'),
    }))] }))
  }

  const addVariant = () => {
    setFormData(prev => ({
      ...prev,
      variants: [...prev.variants, {
        color: '',
        size: '',
        price: '',
        stock_quantity: '',
        sku: ''
      }]
    }))
  }

  const removeVariant = (index: number) => {
    if (formData.variants.length > 1) {
      setFormData(prev => ({
        ...prev,
        variants: prev.variants.filter((_, i) => i !== index)
      }))
    }
  }

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || [])
    setFormData(prev => ({ ...prev, images: [...prev.images, ...files] }))
    
    // Create previews
    files.forEach(file => {
      const reader = new FileReader()
      reader.onload = (e) => {
        if (e.target?.result) {
          setImagePreview(prev => [...prev, e.target!.result as string])
        }
      }
      reader.readAsDataURL(file)
    })
  }

  const removeImage = (index: number) => {
    setFormData(prev => ({
      ...prev,
      images: prev.images.filter((_, i) => i !== index)
    }))
    setImagePreview(prev => prev.filter((_, i) => i !== index))
  }

  const validateForm = (): boolean => {
    const newErrors: Record<string, string> = {}

    if (!formData.name.trim()) newErrors.name = 'نام محصول الزامی است'
    if (!formData.description.trim()) newErrors.description = 'توضیحات محصول الزامی است'
    if (!formData.category) newErrors.category = 'انتخاب دسته‌بندی الزامی است'
    if (!formData.base_price) newErrors.base_price = 'قیمت پایه الزامی است'

    formData.variants.forEach((variant, index) => {
      if (!variant.price) newErrors[`variant_${index}_price`] = 'قیمت الزامی است'
      if (variant.stock_quantity === '' || Number(variant.stock_quantity) < 0) newErrors[`variant_${index}_stock`] = 'موجودی معتبر وارد کنید'
      if (!variant.sku) newErrors[`variant_${index}_sku`] = 'SKU الزامی است'
    })

    const specificationNames = formData.specifications.map(item => item.name.trim())
    if (specificationNames.some(name => !name) || new Set(specificationNames).size !== specificationNames.length) newErrors.specifications = 'نام ویژگی‌ها باید کامل و بدون تکرار باشد'
    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    
    if (!validateForm()) {
      alert('لطفاً فیلدهای الزامی را تکمیل کنید')
      return
    }

    setIsLoading(true)
    
    try {
      // Create FormData for file upload
      const submitData = new FormData()
      
      // Add basic product data
      submitData.append('name', formData.name)
      submitData.append('description', formData.description)
      for (const field of ['short_description', 'meta_title', 'meta_description'] as const) submitData.append(field, formData[field])
      if (formData.slug) submitData.append('slug', formData.slug)
      submitData.append('category', formData.category.toString())
      submitData.append('brand', formData.brand ? formData.brand.toString() : '')
      submitData.append('base_price', formData.base_price.toString())
      submitData.append('is_featured', formData.is_featured.toString())
      submitData.append('is_active', formData.is_active.toString())
      submitData.append('specifications', JSON.stringify(Object.fromEntries(formData.specifications.map(item => [item.name.trim(), item.value]))))
      
      // Add variants - convert to proper format
      const variantsData = formData.variants.map(variant => ({
        ...(variant.id ? { id: variant.id } : {}),
        color: variant.color || null,
        size: variant.size || null,
        price: variant.price,
        compare_at_price: variant.compare_at_price || null,
        is_active: variant.is_active !== false,
        stock_quantity: variant.stock_quantity, // Keep as stock_quantity for now
        sku: variant.sku
      }))
      submitData.append('variants', JSON.stringify(variantsData))
      
      // Add images - send each image with indexed keys for Django
      if (formData.images.length > 0) {
        formData.images.forEach((file, index) => {
          submitData.append(`image_${index}`, file)
        })
        // Also send the count so backend knows how many images to expect
        submitData.append('image_count', formData.images.length.toString())
      } else {
        submitData.append('image_count', '0')
      }

      let result
      if (isEditMode && id) {
        result = await apiUtils.products.update(parseInt(id), submitData)
        alert('محصول با موفقیت به‌روزرسانی شد!')
      } else {
        result = await apiUtils.products.create(submitData)
        alert('محصول با موفقیت اضافه شد!')
      }
      
      navigate(`/products/${isEditMode ? id : (result as any).id}`)
    } catch (error: any) {
      console.error('Error saving product:', error)
      // Show specific error message if available
      const errorMessage = error.response?.data?.detail || 
                          error.response?.data?.message || 
                          JSON.stringify(error.response?.data) || 
                          error.message
      
      alert(isEditMode ? 
        `خطا در به‌روزرسانی محصول: ${errorMessage}` : 
        `خطا در ایجاد محصول: ${errorMessage}`
      )
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="p-6">
      {/* Header */}
      <div className="flex items-center gap-4 mb-6">
        <button
          onClick={() => navigate('/products')}
          className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
        >
          <ArrowRight className="w-6 h-6 text-gray-600" />
        </button>
        <div>
          <h1 className="text-3xl font-bold text-gray-900">
            {isEditMode ? 'ویرایش محصول' : 'افزودن محصول جدید'}
          </h1>
          <p className="text-gray-600 mt-1">
            {isEditMode ? 'اطلاعات محصول را ویرایش کنید' : 'اطلاعات محصول جدید را وارد کنید'}
          </p>
        </div>
      </div>

      {/* Loading State */}
      {isLoading && (
        <div className="dashboard-card">
          <div className="flex items-center justify-center py-12">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-500"></div>
            <span className="mr-3 text-gray-600">
              {isEditMode ? 'در حال بارگذاری اطلاعات محصول...' : 'در حال بارگذاری...'}
            </span>
          </div>
        </div>
      )}

      {/* Error State */}
      {loadError && !isLoading && (
        <div className="dashboard-card">
          <div className="text-center py-12">
            <p className="text-red-600 mb-4">{loadError}</p>
            <button
              onClick={fetchInitialData}
              className="btn-primary"
            >
              تلاش مجدد
            </button>
          </div>
        </div>
      )}

      {/* Show form when data is loaded */}
      {!isLoading && !loadError && (
      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Basic Information */}
        <div className="dashboard-card">
          <h3 className="font-semibold text-gray-900 mb-4 flex items-center gap-2">
            <Package className="w-5 h-5" />
            اطلاعات پایه
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                نام محصول *
              </label>
              <input
                type="text"
                value={formData.name}
                onChange={(e) => handleInputChange('name', e.target.value)}
                className={`w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent ${
                  errors.name ? 'border-red-300' : 'border-gray-300'
                }`}
                placeholder="نام محصول را وارد کنید"
              />
              {errors.name && <p className="text-red-600 text-sm mt-1">{errors.name}</p>}
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                دسته‌بندی *
              </label>
              <select
                aria-label="دسته‌بندی"
                value={formData.category}
                onChange={(e) => handleInputChange('category', parseInt(e.target.value))}
                className={`w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent ${
                  errors.category ? 'border-red-300' : 'border-gray-300'
                }`}
              >
                <option value="">انتخاب دسته‌بندی</option>
                {categories.filter(item => !item.parent).map(department => (
                  <optgroup key={department.id} label={department.name}>
                    {categories.filter(item => item.parent?.id === department.id).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
                    <option value={department.id}>خود «{department.name}»، بدون زیردسته</option>
                  </optgroup>
                ))}
              </select>
              {errors.category && <p className="text-red-600 text-sm mt-1">{errors.category}</p>}
            </div>

            <div className="md:col-span-2">
              <label className="mb-2 block text-sm font-medium">برند</label>
              <select aria-label="برند" value={formData.brand} onChange={(e) => handleInputChange('brand', Number(e.target.value) || '')} className="mb-5 w-full rounded-lg border p-3">
                <option value="">بدون برند</option>
                {brands.map(brand => <option key={brand.id} value={brand.id}>{brand.name}</option>)}
              </select>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                توضیحات محصول *
              </label>
              <textarea
                value={formData.description}
                onChange={(e) => handleInputChange('description', e.target.value)}
                rows={4}
                className={`w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent resize-none ${
                  errors.description ? 'border-red-300' : 'border-gray-300'
                }`}
                placeholder="توضیحات کامل محصول را وارد کنید"
              />
              {errors.description && <p className="text-red-600 text-sm mt-1">{errors.description}</p>}
            </div>
          </div>
        </div>

        <div className="dashboard-card grid gap-4 md:grid-cols-2">
          <label className="md:col-span-2">توضیح کوتاه<textarea aria-label="توضیح کوتاه" maxLength={500} value={formData.short_description} onChange={e => handleInputChange('short_description', e.target.value)} className="block w-full rounded-lg border p-3" /></label>
          <label>نشانی محصول<input aria-label="نشانی محصول" maxLength={50} value={formData.slug} onChange={e => handleInputChange('slug', e.target.value)} className="block w-full rounded-lg border p-3" placeholder="از نام محصول ساخته می‌شود" /></label>
          <label>عنوان سئو<input aria-label="عنوان سئو" maxLength={255} value={formData.meta_title} onChange={e => handleInputChange('meta_title', e.target.value)} className="block w-full rounded-lg border p-3" /></label>
          <label className="md:col-span-2">توضیحات سئو<textarea aria-label="توضیحات سئو" value={formData.meta_description} onChange={e => handleInputChange('meta_description', e.target.value)} className="block w-full rounded-lg border p-3" /></label>
        </div>

        {/* Pricing */}
        <div className="dashboard-card">
          <h3 className="font-semibold text-gray-900 mb-4 flex items-center gap-2">
            <DollarSign className="w-5 h-5" />
            قیمت‌گذاری
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                قیمت پایه (تومان) *
              </label>
              <input
                type="number"
                value={formData.base_price}
                onChange={(e) => handleInputChange('base_price', parseInt(e.target.value) || '')}
                className={`w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent ${
                  errors.base_price ? 'border-red-300' : 'border-gray-300'
                }`}
                placeholder="مثال: 100000"
              />
              {errors.base_price && <p className="text-red-600 text-sm mt-1">{errors.base_price}</p>}
            </div>

            <div>
              <p className="text-sm leading-7 text-gray-600">قیمت فروش از تنوع انتخابی خوانده می‌شود. برای فروش ویژه، «قیمت قبل از تخفیف» هر تنوع را بیشتر از قیمت فروش آن وارد کنید.</p>
            </div>
          </div>
        </div>

        <div className="dashboard-card space-y-4">
          <h3 className="font-semibold text-gray-900">ویژگی‌های محصول</h3>
          <p className="text-sm text-gray-600">مشخصاتی مانند رویه، زیره، قالب و ارتفاع پاشنه را وارد کنید. قیمت و موجودی در بخش تنوع‌ها تنظیم می‌شوند.</p>
          {formData.specifications.map((item, index) => <div key={index} className="grid gap-3 md:grid-cols-[1fr_2fr_auto]">
            <label>نام ویژگی<input aria-label={`نام ویژگی ${index + 1}`} maxLength={120} value={item.name} onChange={event => handleInputChange('specifications', formData.specifications.map((row, i) => i === index ? { ...row, name: event.target.value } : row))} className="block w-full rounded-lg border p-3" /></label>
            <label>مقدار ویژگی<input aria-label={`مقدار ویژگی ${index + 1}`} maxLength={1000} value={item.value} onChange={event => handleInputChange('specifications', formData.specifications.map((row, i) => i === index ? { ...row, value: event.target.value } : row))} className="block w-full rounded-lg border p-3" /></label>
            <button type="button" aria-label={`حذف ویژگی ${index + 1}`} onClick={() => handleInputChange('specifications', formData.specifications.filter((_, i) => i !== index))} className="text-red-600">حذف</button>
          </div>)}
          {errors.specifications && <p role="alert" className="text-red-600">{errors.specifications}</p>}
          <button type="button" disabled={formData.specifications.length >= 32} onClick={() => handleInputChange('specifications', [...formData.specifications, { name: '', value: '' }])} className="btn-secondary">افزودن ویژگی</button>
        </div>

        {/* Product Images */}
        <div className="dashboard-card">
          <h3 className="font-semibold text-gray-900 mb-4 flex items-center gap-2">
            <ImageIcon className="w-5 h-5" />
            تصاویر محصول
          </h3>
          <div className="space-y-4">
            {/* Upload Button */}
            <div>
              <input
                type="file"
                accept="image/*"
                multiple
                onChange={handleImageUpload}
                className="hidden"
                id="image-upload"
              />
              <label
                htmlFor="image-upload"
                className="inline-flex items-center gap-2 px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg cursor-pointer transition-colors"
              >
                <Upload className="w-4 h-4" />
                انتخاب تصاویر
              </label>
            </div>

            {/* Image Previews */}
            {existingImages.length > 0 && <div className="grid grid-cols-2 gap-4 md:grid-cols-4">{existingImages.map(image => <div key={image.id} className="space-y-2"><img src={image.image} alt="تصویر ذخیره‌شده محصول" className="aspect-square w-full rounded-lg object-cover" /><select aria-label="رنگ این تصویر" value={image.color ?? ''} onChange={async event => { const color = Number(event.target.value) || null; try { await apiUtils.media.setColor(image.id, color); setExistingImages(items => items.map(item => item.id === image.id ? { ...item, color } : item)) } catch { alert('رنگ تصویر ذخیره نشد') } }} className="w-full rounded-lg border p-2 text-sm"><option value="">همهٔ رنگ‌ها</option>{colors.map(color => <option key={color.id} value={color.id}>{color.name}</option>)}</select><button type="button" className="text-sm text-red-600" onClick={async () => { if (!confirm('تصویر ذخیره‌شده حذف شود؟')) return; try { await apiUtils.media.delete(image.id); setExistingImages(items => items.filter(item => item.id !== image.id)) } catch { alert('حذف تصویر انجام نشد') } }}>حذف تصویر ذخیره‌شده</button></div>)}</div>}
            {imagePreview.length > 0 && (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {imagePreview.map((src, index) => (
                  <div key={index} className="relative group">
                    <img
                      src={src}
                      alt={`Preview ${index + 1}`}
                      className="w-full aspect-square object-cover rounded-lg"
                    />
                    <button
                      type="button"
                      onClick={() => removeImage(index)}
                      className="absolute top-2 right-2 p-1 bg-red-500 text-white rounded-full opacity-0 group-hover:opacity-100 transition-opacity"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Product Variants */}
        <div className="dashboard-card">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-semibold text-gray-900 flex items-center gap-2">
              <Palette className="w-5 h-5" />
              تنوعات محصول
            </h3>
            <button
              type="button"
              onClick={addVariant}
              className="btn-secondary flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              افزودن تنوع
            </button>
          </div>

          <div className="mb-4 flex flex-wrap items-end gap-3 rounded-lg bg-gray-50 p-3 text-sm">
            <label>رنگ<select aria-label="رنگ همهٔ شماره‌ها" value={runColor} onChange={e => setRunColor(Number(e.target.value) || '')} className="mt-1 block rounded-lg border p-2"><option value="">بدون رنگ</option>{colors.map(color => <option key={color.id} value={color.id}>{color.name}</option>)}</select></label>
            <label>موجودی هر شماره<input type="number" min={0} value={runStock} onChange={e => setRunStock(e.target.value === '' ? '' : Number(e.target.value))} className="mt-1 block w-28 rounded-lg border p-2" /></label>
            <button type="button" onClick={addWholeRun} disabled={!formData.category || !formData.base_price || !formData.name.trim() || runStock === ''} className="btn-secondary disabled:opacity-40">افزودن همهٔ شماره‌های {department?.name || 'دسته'}</button>
            <span className="text-gray-500">اول نام، دسته و قیمت پایه را پر کنید.</span>
          </div>

          <div className="space-y-4">
            {formData.variants.map((variant, index) => (
              <div key={index} className="p-4 border border-gray-200 rounded-lg">
                <div className="flex items-center justify-between mb-4">
                  <h4 className="font-medium text-gray-900">تنوع {index + 1}</h4>
                  {formData.variants.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeVariant(index)}
                      className="text-red-600 hover:text-red-700"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      رنگ (اختیاری)
                    </label>
                    <select
                      aria-label={`رنگ تنوع ${index + 1}`}
                      disabled={Boolean(variant.id)}
                      value={variant.color}
                      onChange={(e) => handleVariantChange(index, 'color', Number(e.target.value) || '')}
                      className={`w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent ${
                        errors[`variant_${index}_color`] ? 'border-red-300' : 'border-gray-300'
                      }`}
                    >
                      <option value="">بدون انتخاب رنگ</option>
                      {colors.map(color => (
                        <option key={color.id} value={color.id}>
                          {color.name}
                        </option>
                      ))}
                    </select>
                    {errors[`variant_${index}_color`] && (
                      <p className="text-red-600 text-xs mt-1">{errors[`variant_${index}_color`]}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      سایز (اختیاری)
                    </label>
                    <select
                      aria-label={`سایز تنوع ${index + 1}`}
                      disabled={Boolean(variant.id)}
                      value={variant.size}
                      onChange={(e) => handleVariantChange(index, 'size', Number(e.target.value) || '')}
                      className={`w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent ${
                        errors[`variant_${index}_size`] ? 'border-red-300' : 'border-gray-300'
                      }`}
                    >
                      <option value="">بدون سایز</option>
                      {sizes.filter(size => departmentSizes.some(item => item.id === size.id) || size.id === variant.size).map(size => (
                        <option key={size.id} value={size.id}>
                          {size.name}
                        </option>
                      ))}
                    </select>
                    {errors[`variant_${index}_size`] && (
                      <p className="text-red-600 text-xs mt-1">{errors[`variant_${index}_size`]}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      قیمت *
                    </label>
                    <input
                      type="number"
                      value={variant.price}
                      aria-label={`قیمت تنوع ${index + 1}`}
                      onChange={(e) => handleVariantChange(index, 'price', parseInt(e.target.value) || '')}
                      className={`w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent ${
                        errors[`variant_${index}_price`] ? 'border-red-300' : 'border-gray-300'
                      }`}
                      placeholder="قیمت"
                    />
                    {errors[`variant_${index}_price`] && (
                      <p className="text-red-600 text-xs mt-1">{errors[`variant_${index}_price`]}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      موجودی *
                    </label>
                    <input
                      type="number"
                      value={variant.stock_quantity}
                      min="0"
                      aria-label={`موجودی تنوع ${index + 1}`}
                      onChange={(e) => handleVariantChange(index, 'stock_quantity', e.target.value === '' ? '' : Number(e.target.value))}
                      className={`w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent ${
                        errors[`variant_${index}_stock`] ? 'border-red-300' : 'border-gray-300'
                      }`}
                      placeholder="تعداد"
                    />
                    {errors[`variant_${index}_stock`] && (
                      <p className="text-red-600 text-xs mt-1">{errors[`variant_${index}_stock`]}</p>
                    )}
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-medium">قیمت قبل از تخفیف (اختیاری)</label>
                    <input type="number" min="0" aria-label={`قیمت قبل از تخفیف تنوع ${index + 1}`} value={variant.compare_at_price || ''} onChange={e => handleVariantChange(index, 'compare_at_price', e.target.value === '' ? '' : Number(e.target.value))} className="w-full rounded-lg border px-3 py-2" />
                    <label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" checked={variant.is_active !== false} onChange={e => handleVariantChange(index, 'is_active', e.target.checked)} />تنوع فعال</label>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      SKU *
                    </label>
                    <input
                      type="text"
                      value={variant.sku}
                      aria-label={`SKU تنوع ${index + 1}`}
                      onChange={(e) => handleVariantChange(index, 'sku', e.target.value)}
                      className={`w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent ${
                        errors[`variant_${index}_sku`] ? 'border-red-300' : 'border-gray-300'
                      }`}
                      placeholder="کد محصول"
                    />
                    {errors[`variant_${index}_sku`] && (
                      <p className="text-red-600 text-xs mt-1">{errors[`variant_${index}_sku`]}</p>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Product Settings */}
        <div className="dashboard-card">
          <h3 className="font-semibold text-gray-900 mb-4 flex items-center gap-2">
            <Tag className="w-5 h-5" />
            تنظیمات محصول
          </h3>
          <div className="flex flex-col gap-4">
            <label className="flex items-center gap-3">
              <input
                type="checkbox"
                checked={formData.is_active}
                onChange={(e) => handleInputChange('is_active', e.target.checked)}
                className="rounded border-gray-300 text-primary-600 focus:ring-primary-500"
              />
              <span className="text-gray-700">محصول فعال باشد</span>
            </label>
            
            <label className="flex items-center gap-3">
              <input
                type="checkbox"
                checked={formData.is_featured}
                onChange={(e) => handleInputChange('is_featured', e.target.checked)}
                className="rounded border-gray-300 text-primary-600 focus:ring-primary-500"
              />
              <span className="text-gray-700">محصول ویژه (در صفحه اصلی نمایش داده شود)</span>
            </label>
          </div>
        </div>

        {/* Submit Buttons */}
        <div className="flex items-center gap-4">
          <button
            type="submit"
            disabled={isLoading}
            className="btn-primary flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isLoading ? (
              <>
                <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                در حال ذخیره...
              </>
            ) : (
              <>
                <Save className="w-4 h-4" />
                {isEditMode ? 'به‌روزرسانی محصول' : 'ذخیره محصول'}
              </>
            )}
          </button>
          
          <button
            type="button"
            onClick={() => navigate('/products')}
            className="btn-secondary"
            disabled={isLoading}
          >
            انصراف
          </button>
        </div>
      </form>
      )}
    </div>
  )
}

export default ProductAdd
