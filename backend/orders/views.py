from rest_framework import viewsets, status, permissions, mixins
from rest_framework.decorators import action
from rest_framework.response import Response
from django.db import transaction
from django.db.models import Count, Sum
from django.db.models.functions import TruncDate
from django.utils import timezone
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework import filters
from .models import Order, OrderItem, Cart, CartItem, Coupon, ShippingMethod
from products.models import Product, ProductVariant
from accounts.utils import announce_shipping
from .services import cancel_pending_order
from .serializers import (
    OrderListSerializer, OrderDetailSerializer,
    CreateOrderSerializer, CartSerializer, CartItemSerializer,
    CouponSerializer, ShippingMethodSerializer
)
from accounts.models import Address
from django.contrib.auth import get_user_model
from datetime import timedelta
import secrets
import string


def generate_order_number():
    """Unpredictable order number without look-alike characters."""
    alphabet = ''.join(set(string.ascii_uppercase + string.digits) - set('0O1IL'))
    return ''.join(secrets.choice(alphabet) for _ in range(10))


class OrderViewSet(viewsets.ReadOnlyModelViewSet):
    """
    List and retrieve user orders
    """
    permission_classes = [permissions.IsAuthenticated]
    
    def get_queryset(self):
        return Order.objects.filter(user=self.request.user).prefetch_related('items__variant__product__images', 'payments')
    
    def get_serializer_class(self):
        if self.action == 'retrieve':
            return OrderDetailSerializer
        return OrderListSerializer
    
    @action(detail=False, methods=['post'])
    def create_order(self, request):
        """Create an order and reserve inventory atomically."""
        serializer = CreateOrderSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        address_id = serializer.validated_data['address_id']
        notes = serializer.validated_data.get('notes', '')
        coupon_code = (serializer.validated_data.get('coupon_code') or '').strip().upper()
        shipping_method_id = serializer.validated_data.get('shipping_method_id')

        try:
            address = Address.objects.get(id=address_id, user=request.user)
        except Address.DoesNotExist:
            return Response({'error': 'Address not found'}, status=status.HTTP_404_NOT_FOUND)

        try:
            with transaction.atomic():
                cart = (
                    Cart.objects.select_for_update()
                    .prefetch_related('items__variant__product__images', 'items__variant__size', 'items__variant__color')
                    .get(user=request.user)
                )

                cart_items = list(cart.items.all())
                if not cart_items:
                    return Response({'error': 'Cart is empty'}, status=status.HTTP_400_BAD_REQUEST)

                variant_ids = sorted({item.variant_id for item in cart_items})
                variants = {
                    variant.id: variant
                    for variant in ProductVariant.objects.select_for_update(of=('self',))
                    .select_related('product', 'size', 'color')
                    .filter(id__in=variant_ids)
                }

                subtotal = 0
                for cart_item in cart_items:
                    variant = variants.get(cart_item.variant_id)
                    if variant is None or not variant.is_purchasable:
                        return Response(
                            {'error': 'One of the selected product variants is unavailable'},
                            status=status.HTTP_400_BAD_REQUEST,
                        )

                    available = variant.stock - variant.reserved_stock
                    if available < cart_item.quantity:
                        return Response(
                            {
                                'error': (
                                    f'موجودی کافی نیست. موجودی {variant.product.name} '
                                    f'({variant.size.name if variant.size_id else ""}-{variant.color.name if variant.color_id else ""}): {available} عدد'
                                ),
                                'variant_id': variant.id,
                                'available_stock': max(0, available),
                            },
                            status=status.HTTP_400_BAD_REQUEST,
                        )
                    subtotal += variant.price * cart_item.quantity

                shipping_method = None
                if shipping_method_id:
                    try:
                        shipping_method = ShippingMethod.objects.get(
                            id=shipping_method_id,
                            is_active=True,
                        )
                    except ShippingMethod.DoesNotExist:
                        return Response(
                            {'error': 'Shipping method not found'},
                            status=status.HTTP_400_BAD_REQUEST,
                        )
                else:
                    shipping_method = ShippingMethod.objects.filter(is_active=True).first()

                shipping_cost = (
                    shipping_method.calculate_cost(subtotal)
                    if shipping_method
                    else 50000
                )

                coupon = None
                discount = 0
                if coupon_code:
                    try:
                        coupon = Coupon.objects.select_for_update().get(code__iexact=coupon_code)
                    except Coupon.DoesNotExist:
                        return Response(
                            {'error': 'کد تخفیف معتبر نیست'},
                            status=status.HTTP_400_BAD_REQUEST,
                        )

                    if not coupon.is_valid():
                        return Response(
                            {'error': 'کد تخفیف منقضی یا غیرفعال است'},
                            status=status.HTTP_400_BAD_REQUEST,
                        )

                    user_uses = Order.objects.filter(
                        user=request.user,
                        coupon=coupon,
                    ).exclude(status__in=['cancelled', 'refunded']).count()
                    if user_uses >= coupon.usage_limit_per_user:
                        return Response(
                            {'error': 'سقف استفاده شما از این کد تخفیف تکمیل شده است'},
                            status=status.HTTP_400_BAD_REQUEST,
                        )

                    discount = coupon.calculate_discount(subtotal)
                    if discount <= 0:
                        return Response(
                            {'error': 'حداقل مبلغ سفارش برای این کد تخفیف رعایت نشده است'},
                            status=status.HTTP_400_BAD_REQUEST,
                        )

                    coupon.usage_count += 1
                    coupon.save(update_fields=['usage_count'])

                total = max(0, subtotal + shipping_cost - discount)

                order = Order.objects.create(
                    user=request.user,
                    order_number=generate_order_number(),
                    status='pending',
                    shipping_full_name=address.full_name,
                    shipping_mobile=address.mobile,
                    shipping_province=address.province,
                    shipping_city=address.city,
                    shipping_address=address.address,
                    shipping_postal_code=address.postal_code,
                    subtotal=subtotal,
                    shipping_cost=shipping_cost,
                    discount=discount,
                    coupon=coupon,
                    shipping_method=shipping_method,
                    total=total,
                    notes=notes,
                )

                for cart_item in cart_items:
                    variant = variants[cart_item.variant_id]

                    OrderItem.objects.create(
                        order=order,
                        variant=variant,
                        product_name=variant.product.name,
                        size_name=variant.size.name if variant.size_id else '',
                        color_name=variant.color.name if variant.color_id else '',
                        sku=variant.sku,
                        price=variant.price,
                        quantity=cart_item.quantity,
                    )

                    variant.reserved_stock += cart_item.quantity
                    variant.save(update_fields=['reserved_stock', 'updated_at'])

                cart.items.all().delete()

        except Cart.DoesNotExist:
            return Response({'error': 'Cart is empty'}, status=status.HTTP_400_BAD_REQUEST)

        order_serializer = OrderDetailSerializer(order, context={'request': request})
        return Response(order_serializer.data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['post'])
    def cancel(self, request, pk=None):
        """Cancel an unpaid order and release its inventory reservation."""
        with transaction.atomic():
            try:
                order = (
                    Order.objects.select_for_update()
                    .prefetch_related('items')
                    .get(pk=pk, user=request.user)
                )
            except Order.DoesNotExist:
                return Response({'error': 'Order not found'}, status=status.HTTP_404_NOT_FOUND)

            if order.status == 'paid':
                return Response(
                    {'error': 'Paid orders must be refunded instead of cancelled'},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            if order.payments.filter(status='pending').exists():
                return Response(
                    {'error': 'Payment is currently in progress for this order'},
                    status=status.HTTP_409_CONFLICT,
                )

            if order.status != 'pending':
                return Response(
                    {'error': 'Cannot cancel this order'},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            cancel_pending_order(order)

        return Response({'message': 'Order cancelled successfully'})

    @action(detail=True, methods=['patch'])
    def update_address(self, request, pk=None):
        """Update order shipping address"""
        order = self.get_object()
        
        # Only allow address update for pending orders
        if order.status != 'pending':
            return Response(
                {'error': 'فقط می‌توانید آدرس سفارش‌های در انتظار پرداخت را تغییر دهید'},
                status=status.HTTP_400_BAD_REQUEST
            )
        
        address_id = request.data.get('address_id')
        if not address_id:
            return Response(
                {'error': 'آدرس انتخاب نشده است'},
                status=status.HTTP_400_BAD_REQUEST
            )
        
        # Get address
        try:
            address = Address.objects.get(id=address_id, user=request.user)
        except Address.DoesNotExist:
            return Response(
                {'error': 'آدرس یافت نشد'},
                status=status.HTTP_404_NOT_FOUND
            )
        
        # Update order address
        order.shipping_full_name = address.full_name
        order.shipping_mobile = address.mobile
        order.shipping_province = address.province
        order.shipping_city = address.city
        order.shipping_address = address.address
        order.shipping_postal_code = address.postal_code
        order.save()
        
        # Return updated order
        serializer = OrderDetailSerializer(order)
        return Response(serializer.data)


class CartViewSet(viewsets.ViewSet):
    """
    Manage shopping cart
    """
    permission_classes = [permissions.IsAuthenticated]
    
    def list(self, request):
        """Get user's cart"""
        cart, created = Cart.objects.get_or_create(user=request.user)
        serializer = CartSerializer(cart)
        return Response(serializer.data)
    
    def create(self, request):
        """Add item to cart"""
        cart, created = Cart.objects.get_or_create(user=request.user)
        
        serializer = CartItemSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        
        variant = serializer.validated_data['variant']
        quantity = serializer.validated_data['quantity']
        
        # Check stock
        variant.refresh_from_db()
        available = variant.available_stock
        if available < quantity:
            return Response(
                {
                    'error': f'موجودی کافی نیست. موجودی فعلی: {available} عدد',
                    'available_stock': available
                },
                status=status.HTTP_400_BAD_REQUEST
            )
        
        # Add or update cart item
        cart_item, created = CartItem.objects.get_or_create(
            cart=cart,
            variant=variant,
            defaults={'quantity': quantity}
        )
        
        if not created:
            new_quantity = cart_item.quantity + quantity
            # Check stock again
            if available < new_quantity:
                return Response(
                    {
                        'error': f'موجودی کافی نیست. در سبد: {cart_item.quantity}، موجودی: {available} عدد',
                        'available_stock': available,
                        'current_quantity': cart_item.quantity
                    },
                    status=status.HTTP_400_BAD_REQUEST
                )
            cart_item.quantity = new_quantity
            cart_item.save()
        
        cart_serializer = CartSerializer(cart)
        return Response(cart_serializer.data, status=status.HTTP_201_CREATED)
    
    @action(detail=False, methods=['patch'])
    def update_item(self, request):
        """Update cart item quantity"""
        from .serializers import CartQuantityUpdateSerializer
        payload = CartQuantityUpdateSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        item_id = payload.validated_data['item_id']
        quantity = payload.validated_data['quantity']
        
        if not item_id or not quantity:
            return Response(
                {'error': 'item_id and quantity are required'},
                status=status.HTTP_400_BAD_REQUEST
            )
        
        try:
            cart = Cart.objects.get(user=request.user)
            cart_item = CartItem.objects.get(id=item_id, cart=cart)
        except (Cart.DoesNotExist, CartItem.DoesNotExist):
            return Response(
                {'error': 'Cart item not found'},
                status=status.HTTP_404_NOT_FOUND
            )
        
        # Revalidate catalog availability for carts created before deactivation.
        if not cart_item.variant.is_purchasable:
            return Response({'error': 'This product option is unavailable'}, status=status.HTTP_400_BAD_REQUEST)
        if cart_item.variant.available_stock < quantity:
            return Response(
                {'error': 'Insufficient stock'},
                status=status.HTTP_400_BAD_REQUEST
            )
        
        cart_item.quantity = quantity
        cart_item.save()
        
        cart_serializer = CartSerializer(cart)
        return Response(cart_serializer.data)
    
    @action(detail=False, methods=['delete'])
    def remove_item(self, request):
        """Remove item from cart"""
        item_id = request.query_params.get('item_id')
        
        if not item_id or not item_id.isdecimal():
            return Response(
                {'error': 'item_id is required'},
                status=status.HTTP_400_BAD_REQUEST
            )
        
        try:
            cart = Cart.objects.get(user=request.user)
            cart_item = CartItem.objects.get(id=item_id, cart=cart)
            cart_item.delete()
        except (Cart.DoesNotExist, CartItem.DoesNotExist):
            return Response(
                {'error': 'Cart item not found'},
                status=status.HTTP_404_NOT_FOUND
            )
        
        cart_serializer = CartSerializer(cart)
        return Response(cart_serializer.data)
    
    @action(detail=False, methods=['delete'])
    def clear(self, request):
        """Clear cart"""
        try:
            cart = Cart.objects.get(user=request.user)
            cart.items.all().delete()
        except Cart.DoesNotExist:
            pass
        
        return Response({'message': 'Cart cleared successfully'})


class AdminOrderViewSet(mixins.UpdateModelMixin, viewsets.ReadOnlyModelViewSet):
    """
    Admin ViewSet for managing all orders
    """
    queryset = Order.objects.all().select_related('user').prefetch_related('items__variant__product', 'payments')
    permission_classes = [permissions.IsAdminUser]
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    filterset_fields = ['status', 'user']
    search_fields = ['order_number', 'user__full_name', 'user__mobile', 'shipping_full_name']
    ordering_fields = ['created_at', 'total', 'status']
    ordering = ['-created_at']
    http_method_names = ['get', 'post', 'put', 'patch', 'head', 'options']
    
    def get_serializer_class(self):
        if self.action in {'update', 'partial_update'}:
            from .serializers import AdminOrderUpdateSerializer
            return AdminOrderUpdateSerializer
        if self.action == 'retrieve':
            return OrderDetailSerializer
        return OrderListSerializer
    
    def list(self, request, *args, **kwargs):
        """Override list to add admin-specific logic"""
        queryset = self.filter_queryset(self.get_queryset())
        
        page = self.paginate_queryset(queryset)
        if page is not None:
            serializer = self.get_serializer(page, many=True)
            return self.get_paginated_response(serializer.data)

        serializer = self.get_serializer(queryset, many=True)
        return Response(serializer.data)
    
    @action(detail=False, methods=['get'])
    def dashboard(self, request):
        """Return real admin dashboard metrics."""
        User = get_user_model()

        orders = self.get_queryset()
        paid_statuses = ['paid', 'processing', 'shipped', 'delivered']
        total_sales = orders.filter(status__in=paid_statuses).aggregate(
            value=Sum('total')
        )['value'] or 0

        recent_orders = OrderListSerializer(
            orders.order_by('-created_at')[:5],
            many=True,
            context={'request': request},
        ).data

        low_stock_products = list(
            ProductVariant.objects.filter(is_active=True)
            .values('product_id', 'product__name')
            .annotate(
                stock=Sum('stock'),
                reserved=Sum('reserved_stock'),
            )
            .order_by()
        )
        low_stock_products = [
            {
                'id': item['product_id'],
                'name': item['product__name'],
                'total_stock': max(0, (item['stock'] or 0) - (item['reserved'] or 0)),
            }
            for item in low_stock_products
            if 0 <= max(0, (item['stock'] or 0) - (item['reserved'] or 0)) < 10
        ][:10]

        category_distribution = list(
            ProductVariant.objects.filter(product__is_active=True)
            .values('product__category__id', 'product__category__name')
            .annotate(products=Count('product_id', distinct=True))
            .order_by('-products')[:8]
        )

        return Response({
            'totalSales': total_sales,
            'totalOrders': orders.count(),
            'totalProducts': Product.objects.filter(is_active=True).count(),
            'totalUsers': User.objects.filter(is_active=True).count(),
            'recentOrders': recent_orders,
            'lowStockProducts': low_stock_products,
            'categoryData': [
                {
                    'id': row['product__category__id'],
                    'name': row['product__category__name'],
                    'value': row['products'],
                }
                for row in category_distribution
            ],
        })

    @action(detail=False, methods=['get'])
    def sales_chart(self, request):
        """Return daily paid sales for the requested recent period."""
        try:
            days = max(1, min(int(request.query_params.get('days', 7)), 90))
        except (TypeError, ValueError):
            days = 7

        start_date = timezone.localdate() - timedelta(days=days - 1)
        rows = (
            self.get_queryset()
            .filter(status__in=['paid', 'processing', 'shipped', 'delivered'], paid_at__date__gte=start_date)
            .annotate(day=TruncDate('paid_at'))
            .values('day')
            .annotate(sales=Sum('total'))
            .order_by('day')
        )
        sales_by_day = {row['day']: row['sales'] for row in rows}

        data = []
        for offset in range(days):
            day = start_date + timedelta(days=offset)
            data.append({
                'date': day.isoformat(),
                'sales': sales_by_day.get(day, 0),
            })

        return Response(data)

    def update(self, request, *args, **kwargs):
        before = self.get_object()
        response = super().update(request, *args, **kwargs)
        order = Order.objects.get(pk=before.pk)
        # The parcel may leave before its code is known; the customer gets the code once it is.
        if order.status == 'shipped' and order.tracking_code and order.tracking_code != before.tracking_code:
            response.data['customer_notified'] = announce_shipping(order)
        return response

    @action(detail=True, methods=['patch'])
    def update_status(self, request, pk=None):
        response = self._change_status(request)
        # Sent after the change is saved, so a slow provider holds no lock and a failed change sends nothing.
        if response.status_code == 200 and request.data.get('status') == 'shipped':
            response.data['customer_notified'] = announce_shipping(self.get_object())
        return response

    @transaction.atomic
    def _change_status(self, request):
        order = self.get_object()
        order = Order.objects.select_for_update().get(pk=order.pk)
        new_status = request.data.get('status')
        
        if new_status not in dict(Order.STATUS_CHOICES):
            return Response(
                {'error': 'Invalid status'},
                status=status.HTTP_400_BAD_REQUEST
            )

        if new_status == 'cancelled' and order.status == 'pending':
            if order.payments.filter(status__in=['pending', 'success']).exists():
                return Response({'error': 'Payment is in progress or completed; cancellation is unavailable.'}, status=409)
            cancel_pending_order(order)
            return Response(self.get_serializer(order).data)

        allowed_transitions = {
            'paid': {'processing'},
            'processing': {'shipped'},
            'shipped': {'delivered'},
        }
        if new_status not in allowed_transitions.get(order.status, set()):
            return Response(
                {'error': 'This status transition must go through the payment/refund workflow'},
                status=status.HTTP_400_BAD_REQUEST
            )

        order.status = new_status
        if new_status == 'delivered':
            order.delivered_at = timezone.now()
            order.save(update_fields=['status', 'delivered_at', 'updated_at'])
        else:
            order.save(update_fields=['status', 'updated_at'])
        
        return Response(dict(self.get_serializer(order).data))

    @action(detail=True, methods=['post'])
    def notify_customer(self, request, pk=None):
        from accounts.integrations import sms_config
        from accounts.utils import order_news, send_sms
        order = self.get_object()
        if not send_sms(order.shipping_mobile, order_news(order)):
            return Response({'error': 'SMS service is unavailable.'}, status=503)
        return Response({'success': True, 'simulated': sms_config()['provider'] == 'console'})


class CouponViewSet(viewsets.ViewSet):
    permission_classes = [permissions.IsAuthenticated]

    @action(detail=False, methods=['post'])
    def validate(self, request):
        from accounts.auth_limits import require_rate
        # Short codes must not be guessable by trying them all.
        require_rate('coupon', request.user.pk, 20, 600)
        code = request.data.get('code')
        code = code.strip().upper() if isinstance(code, str) else ''
        subtotal = request.data.get('subtotal')

        if not code:
            return Response({'error': 'Coupon code is required'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            subtotal = int(subtotal)
        except (TypeError, ValueError):
            return Response({'error': 'Valid subtotal is required'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            coupon = Coupon.objects.get(code__iexact=code)
        except Coupon.DoesNotExist:
            return Response({'error': 'کد تخفیف معتبر نیست'}, status=status.HTTP_404_NOT_FOUND)

        if not coupon.is_valid():
            return Response({'error': 'کد تخفیف منقضی یا غیرفعال است'}, status=status.HTTP_400_BAD_REQUEST)

        user_uses = Order.objects.filter(
            user=request.user,
            coupon=coupon,
        ).exclude(status__in=['cancelled', 'refunded']).count()
        if user_uses >= coupon.usage_limit_per_user:
            return Response({'error': 'سقف استفاده شما از این کد تکمیل شده است'}, status=status.HTTP_400_BAD_REQUEST)

        discount = coupon.calculate_discount(subtotal)
        if discount <= 0:
            return Response({'error': 'حداقل مبلغ سفارش رعایت نشده است'}, status=status.HTTP_400_BAD_REQUEST)

        return Response({
            'code': coupon.code,
            'discount': int(discount),
            'description': coupon.description,
        })


class ShippingMethodViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = ShippingMethod.objects.filter(is_active=True)
    serializer_class = ShippingMethodSerializer
    permission_classes = [permissions.AllowAny]


class AdminCouponViewSet(viewsets.ModelViewSet):
    queryset = Coupon.objects.all()
    serializer_class = CouponSerializer
    permission_classes = [permissions.IsAdminUser]
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ['code', 'description']
    ordering_fields = ['created_at', 'valid_until', 'usage_count']
    ordering = ['-created_at']


class AdminShippingMethodViewSet(viewsets.ModelViewSet):
    queryset = ShippingMethod.objects.all()
    serializer_class = ShippingMethodSerializer
    permission_classes = [permissions.IsAdminUser]
    ordering = ['display_order', 'base_cost']
