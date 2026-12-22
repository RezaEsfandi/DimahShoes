export const ORDER_STATUS: Record<string, string> = { pending: 'در انتظار پرداخت', paid: 'پرداخت شد', processing: 'در حال بسته‌بندی', shipped: 'به پست تحویل شد', delivered: 'رسید', cancelled: 'لغو شد', refunded: 'مبلغ برگشت' }
export const ORDER_STEPS = ['pending', 'paid', 'processing', 'shipped', 'delivered']
export type OrderRow = { id: number; order_number: string; status: string; total: string; items_count: number; created_at: string }
export type Order = Omit<OrderRow, 'items_count'> & {
  subtotal: string; shipping_cost: string; discount: string; tracking_code: string; notes: string
  shipping_full_name: string; shipping_mobile: string; shipping_province: string; shipping_city: string; shipping_address: string; shipping_postal_code: string
  items: { id: number; product_id: number; product_name: string; product_slug: string; product_image: string | null; size_name: string; color_name: string; price: string; quantity: number; subtotal: string }[]
}
