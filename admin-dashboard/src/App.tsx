import React, { Suspense, lazy } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'

const AdminLayout = lazy(() => import('./components/AdminLayout'))
const LoginPage = lazy(() => import('./pages/LoginPage'))
const Dashboard = lazy(() => import('./pages/Dashboard'))
const OrdersList = lazy(() => import('./pages/OrdersList'))
const OrderDetail = lazy(() => import('./pages/OrderDetail'))
const ProductsList = lazy(() => import('./pages/ProductsList'))
const ProductDetail = lazy(() => import('./pages/ProductDetail'))
const ProductAdd = lazy(() => import('./pages/ProductAdd'))
const Categories = lazy(() => import('./pages/Categories'))
const Customers = lazy(() => import('./pages/Customers'))
const Brands = lazy(() => import('./pages/Brands'))
const Discounts = lazy(() => import('./pages/Discounts'))
const Reviews = lazy(() => import('./pages/Reviews'))
const Settings = lazy(() => import('./pages/Settings'))
const Connections = lazy(() => import('./pages/Connections'))
const Media = lazy(() => import('./pages/Media'))
const Reports = lazy(() => import('./pages/Reports'))
const Logs = lazy(() => import('./pages/Logs'))
const Messages = lazy(() => import('./pages/Messages'))
const CatalogOptions = lazy(() => import('./pages/CatalogOptions'))
const SiteContent = lazy(() => import('./pages/SiteContent'))

import './index.css'

const LoadingScreen = () => (
  <div className="min-h-screen flex items-center justify-center bg-gray-50 text-gray-500">
    در حال بارگذاری...
  </div>
)

const App: React.FC = () => {
  return (
    <BrowserRouter>
      <Suspense fallback={<LoadingScreen />}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />

          <Route path="/" element={<AdminLayout />}>
            <Route index element={<Navigate to="/dashboard" replace />} />
            <Route path="dashboard" element={<Dashboard />} />
            <Route path="orders" element={<OrdersList />} />
            <Route path="orders/:id" element={<OrderDetail />} />
            <Route path="products" element={<ProductsList />} />
            <Route path="products/add" element={<ProductAdd />} />
            <Route path="products/create" element={<Navigate to="/products/add" replace />} />
            <Route path="products/edit/:id" element={<ProductAdd />} />
            <Route path="products/:id" element={<ProductDetail />} />
            <Route path="categories" element={<Categories />} />
            <Route path="customers" element={<Customers />} />
            <Route path="brands" element={<Brands />} />
            <Route path="discounts" element={<Discounts />} />
            <Route path="reviews" element={<Reviews />} />
            <Route path="settings" element={<Settings />} />
            <Route path="connections" element={<Connections />} />
            <Route path="media" element={<Media />} />
            <Route path="reports/*" element={<Reports />} />
            <Route path="logs" element={<Logs />} />
            <Route path="messages" element={<Messages />} />
            <Route path="options" element={<CatalogOptions />} />
            <Route path="site-content" element={<SiteContent />} />
          </Route>
        </Routes>
      </Suspense>
    </BrowserRouter>
  )
}

export default App
