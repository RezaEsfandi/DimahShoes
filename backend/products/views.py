from rest_framework import viewsets, filters, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated, IsAuthenticatedOrReadOnly, IsAdminUser
from django_filters.rest_framework import DjangoFilterBackend
from django.db import transaction
from django.db.models import Count, F, Max, Q, Sum, Prefetch
from .models import (
    Category, Brand, Product, ProductImage, ProductVariant,
    Size, Color, Wishlist
)
from .serializers import (
    CategorySerializer, AdminCategorySerializer, BrandSerializer, AdminBrandSerializer,
    ProductListSerializer, ProductDetailSerializer, ProductVariantSerializer,
    SizeSerializer, ColorSerializer, WishlistSerializer, ProductImageSerializer, AdminProductImageSerializer
)
from .filters import ProductFilter
from .queries import public_products, public_variants, with_catalog_price
from django.db.models.deletion import ProtectedError


class PersianSearchFilter(filters.SearchFilter):
    """Arabic keyboards type ي and ك where our catalogue stores ی and ک."""

    def get_search_terms(self, request):
        return [term.translate(str.maketrans('يك', 'یک')) for term in super().get_search_terms(request)]


class ProtectedDeleteMixin:
    def destroy(self, request, *args, **kwargs):
        try:
            return super().destroy(request, *args, **kwargs)
        except ProtectedError:
            return Response({'detail': 'This record is in use. Deactivate it or remove its references first.'}, status=409)


class CategoryViewSet(viewsets.ReadOnlyModelViewSet):
    """List and retrieve active storefront categories."""
    queryset = Category.objects.filter(is_active=True, parent=None).prefetch_related('sizes', 'children__children', 'children__parent__sizes')
    serializer_class = CategorySerializer
    lookup_field = 'slug'


class AdminCategoryViewSet(ProtectedDeleteMixin, viewsets.ModelViewSet):
    """Admin CRUD for the complete category tree."""
    queryset = Category.objects.all().select_related('parent').prefetch_related('sizes')
    serializer_class = AdminCategorySerializer
    permission_classes = [IsAdminUser]
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ['name', 'description']
    ordering_fields = ['order', 'name', 'created_at']
    ordering = ['order', 'name']

    @action(detail=False, methods=['post'])
    def reorder(self, request):
        """Store the order of sibling categories exactly as the panel shows them."""
        ids = request.data.get('ids')
        if not isinstance(ids, list) or not ids or any(type(pk) is not int for pk in ids) or len(set(ids)) != len(ids):
            return Response({'ids': ['Send a list of distinct category ids.']}, status=400)
        with transaction.atomic():
            rows = {row.pk: row for row in Category.objects.select_for_update().filter(pk__in=ids)}
            if len(rows) != len(ids) or len({row.parent_id for row in rows.values()}) != 1:
                return Response({'ids': ['Categories must exist and share one parent.']}, status=400)
            for position, pk in enumerate(ids):
                rows[pk].order = position
            Category.objects.bulk_update(rows.values(), ['order'])
        return Response(status=204)

    @action(detail=True, methods=['get', 'post'])
    def removal(self, request, pk=None):
        """What deleting this category would take with it, and the deletion itself.

        Its shoes either move to another category or go too. A shoe somebody has already
        bought is archived instead of erased, so old orders stay complete.
        """
        category = self.get_object()
        with transaction.atomic():
            branch, frontier = {category.pk}, {category.pk}
            while frontier:
                frontier = set(Category.objects.filter(parent_id__in=frontier).values_list('pk', flat=True)) - branch
                branch |= frontier
            products = Product.objects.filter(category_id__in=branch)
            sold = products.filter(variants__order_items__isnull=False).distinct()
            if request.method == 'GET':
                return Response({'subcategories': len(branch) - 1, 'products': products.count(), 'sold': sold.count()})
            move_to, erase = request.data.get('move_to'), request.data.get('delete_products') is True
            if move_to is not None:
                target = Category.objects.filter(pk=move_to).first() if type(move_to) is int else None
                if target is None or target.pk in branch:
                    return Response({'move_to': ['Choose a category outside the one being deleted.']}, status=400)
                products.update(category=target)
            elif erase:
                keep = list(sold.values_list('pk', flat=True))
                Product.objects.filter(pk__in=keep).update(category=None, is_active=False, is_featured=False)
                products.exclude(pk__in=keep).delete()
            elif products.exists():
                return Response({'detail': 'Say where the products go.'}, status=409)
            Category.objects.filter(pk__in=branch).delete()
        return Response(status=204)


class BrandViewSet(viewsets.ReadOnlyModelViewSet):
    """
    List and retrieve brands
    """
    queryset = Brand.objects.filter(is_active=True)
    serializer_class = BrandSerializer
    lookup_field = 'slug'


class AdminBrandViewSet(ProtectedDeleteMixin, viewsets.ModelViewSet):
    queryset = Brand.objects.all()
    serializer_class = AdminBrandSerializer
    permission_classes = [IsAdminUser]
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ['name', 'description']
    ordering_fields = ['name', 'created_at']
    ordering = ['name']


class WishlistViewSet(viewsets.ModelViewSet):
    serializer_class = WishlistSerializer
    permission_classes = [IsAuthenticated]
    http_method_names = ['get', 'post', 'delete', 'head', 'options']

    def get_queryset(self):
        return (
            Wishlist.objects.filter(user=self.request.user)
            .select_related('product__category', 'product__brand')
            .prefetch_related('product__images', 'product__variants__size', 'product__variants__color')
        )

    def perform_create(self, serializer):
        serializer.save()


class ProductViewSet(viewsets.ReadOnlyModelViewSet):
    """
    List and retrieve products
    """
    permission_classes = [IsAuthenticatedOrReadOnly]
    filter_backends = [DjangoFilterBackend, PersianSearchFilter, filters.OrderingFilter]
    filterset_class = ProductFilter
    search_fields = ['name', 'short_description', 'category__name', 'category__parent__name', 'variants__color__name']
    ordering_fields = ['created_at', 'base_price', 'min_price', 'sales_count', 'views_count']
    ordering = ['-created_at']
    lookup_field = 'slug'
    
    def get_queryset(self):
        queryset = public_products().select_related(
            'category__parent', 'brand'
        ).prefetch_related(
            'images',
            Prefetch(
                'variants',
                queryset=public_variants().select_related('size', 'color')
            )
        )
        return with_catalog_price(queryset, public=True)
    
    def get_serializer_class(self):
        if self.action == 'retrieve':
            return ProductDetailSerializer
        return ProductListSerializer
    
    def retrieve(self, request, *args, **kwargs):
        instance = self.get_object()
        # Increment view count
        Product.objects.filter(pk=instance.pk).update(views_count=F('views_count') + 1)
        serializer = self.get_serializer(instance)
        return Response(serializer.data)
    
    @action(detail=False, methods=['get'])
    def featured(self, request):
        """Get featured products"""
        products = self.get_queryset().filter(is_featured=True)[:10]
        serializer = self.get_serializer(products, many=True)
        return Response(serializer.data)
    
    @action(detail=False, methods=['get'])
    def best_sellers(self, request):
        """Get best selling products"""
        products = self.get_queryset().order_by('-sales_count')[:10]
        serializer = self.get_serializer(products, many=True)
        return Response(serializer.data)
    
    @action(detail=False, methods=['get'])
    def new_arrivals(self, request):
        """Get new arrival products"""
        products = self.get_queryset().order_by('-created_at')[:10]
        serializer = self.get_serializer(products, many=True)
        return Response(serializer.data)
    
    @action(detail=True, methods=['get'])
    def similar(self, request, slug=None):
        """Get similar products"""
        product = self.get_object()
        similar_products = self.get_queryset().filter(
            Q(category=product.category) | Q(brand=product.brand)
        ).exclude(pk=product.pk)[:6]
        
        serializer = self.get_serializer(similar_products, many=True)
        return Response(serializer.data)


class ProductVariantViewSet(viewsets.ReadOnlyModelViewSet):
    """
    List and retrieve product variants
    """
    queryset = ProductVariant.objects.filter(is_active=True).select_related(
        'product', 'size', 'color'
    )
    serializer_class = ProductVariantSerializer

    def get_queryset(self):
        return public_variants().select_related('product__category', 'product__brand', 'size', 'color')
    

    @action(detail=False, methods=['get'])
    def check_availability(self, request):
        """Check availability for multiple variants"""
        variant_ids = [value for value in request.query_params.get('ids', '').split(',') if value.isdecimal()][:100]
        variants = self.get_queryset().filter(id__in=variant_ids)
        
        availability = []
        for variant in variants:
            availability.append({
                'id': variant.id,
                'sku': variant.sku,
                'available_stock': variant.available_stock,
                'is_in_stock': variant.is_in_stock
            })
        
        return Response(availability)


class SizeViewSet(ProtectedDeleteMixin, viewsets.ModelViewSet):
    """List all sizes"""
    queryset = Size.objects.all()
    serializer_class = SizeSerializer

    def get_queryset(self):
        queryset = super().get_queryset()
        return queryset if self.request.user.is_staff else queryset.filter(is_active=True)

    def get_permissions(self):
        return [IsAuthenticatedOrReadOnly()] if self.action in {'list', 'retrieve'} else [IsAdminUser()]


class ColorViewSet(ProtectedDeleteMixin, viewsets.ModelViewSet):
    """List all colors"""
    queryset = Color.objects.all()
    serializer_class = ColorSerializer

    def get_queryset(self):
        queryset = super().get_queryset()
        return queryset if self.request.user.is_staff else queryset.filter(is_active=True)

    def get_permissions(self):
        return [IsAuthenticatedOrReadOnly()] if self.action in {'list', 'retrieve'} else [IsAdminUser()]


class ProductAdminViewSet(ProtectedDeleteMixin, viewsets.ModelViewSet):
    """
    Admin CRUD operations for products
    """
    permission_classes = [IsAdminUser]
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    filterset_class = ProductFilter
    search_fields = ['name', 'description', 'short_description', 'variants__sku']
    ordering_fields = ['created_at', 'base_price', 'sales_count', 'views_count']
    ordering = ['-created_at']
    
    def get_queryset(self):
        # Admin can see all products including inactive ones
        queryset = Product.objects.all().select_related(
            'category__parent', 'brand'
        ).prefetch_related(
            'images',
            'variants__size',
            'variants__color'
        ).annotate(
            total_stock=Sum('variants__stock'),
            variants_count=Count('variants', distinct=True),
            max_price=Max('variants__price')
        )
        return with_catalog_price(queryset)
    
    def get_serializer_class(self):
        if self.action in ['create', 'update', 'partial_update']:
            from .serializers import ProductAdminCreateSerializer
            return ProductAdminCreateSerializer
        elif self.action == 'retrieve':
            return ProductDetailSerializer
        return ProductListSerializer
    
    def create(self, request, *args, **kwargs):
        """Create a new product with variants"""
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        self.perform_create(serializer)
        headers = self.get_success_headers(serializer.data)
        return Response(serializer.data, status=status.HTTP_201_CREATED, headers=headers)
    
    def update(self, request, *args, **kwargs):
        """Update product with variants"""
        partial = kwargs.pop('partial', False)
        instance = self.get_object()
        serializer = self.get_serializer(instance, data=request.data, partial=partial)
        serializer.is_valid(raise_exception=True)
        self.perform_update(serializer)
        
        if getattr(instance, '_prefetched_objects_cache', None):
            # If 'prefetch_related' has been applied to a queryset, we need to
            # forcibly invalidate the prefetch cache on the instance.
            instance._prefetched_objects_cache = {}
            
        return Response(serializer.data)
    
    @action(detail=False, methods=['get'])
    def low_stock(self, request):
        """Get products with low stock"""
        products = self.get_queryset().filter(
            total_stock__lt=10, 
            total_stock__gt=0
        )
        serializer = self.get_serializer(products, many=True)
        return Response(serializer.data)
    
    @action(detail=False, methods=['get']) 
    def out_of_stock(self, request):
        """Get out of stock products"""
        products = self.get_queryset().filter(total_stock=0)
        serializer = self.get_serializer(products, many=True)
        return Response(serializer.data)
    
    @action(detail=True, methods=['post'])
    def photos(self, request, pk=None):
        """Store the gallery as the panel shows it: the first photo is the main one, the rest follow in order."""
        entries, removed = request.data.get('photos'), request.data.get('removed', [])
        whole = lambda value: type(value) is int
        if (not isinstance(entries, list) or not isinstance(removed, list) or not all(map(whole, removed))
                or not all(isinstance(item, dict) and whole(item.get('id')) and (item.get('color') is None or whole(item['color'])) for item in entries)):
            return Response({'photos': ['Send photo ids with an optional colour.']}, status=400)
        ids = [item['id'] for item in entries]
        with transaction.atomic():
            product = Product.objects.select_for_update().get(pk=self.get_object().pk)
            own = {image.pk: image for image in product.images.all()}
            colors = {item.get('color') for item in entries} - {None}
            if len(set(ids)) != len(ids) or not set(ids) <= set(own) or set(ids) & set(removed) \
                    or Color.objects.filter(pk__in=colors).count() != len(colors):
                return Response({'photos': ['Every photo must belong to this product and every colour must exist.']}, status=400)
            product.images.filter(pk__in=removed).delete()
            # Photos added elsewhere in the meantime are kept, after the ones listed here.
            order = ids + [pk for pk in own if pk not in ids and pk not in removed]
            chosen = {item['id']: item['color'] for item in entries if 'color' in item}
            for position, pk in enumerate(order):
                own[pk].order, own[pk].is_primary = position, position == 0
                own[pk].color_id = chosen.get(pk, own[pk].color_id)
            ProductImage.objects.bulk_update([own[pk] for pk in order], ['order', 'is_primary', 'color'])
        return Response(ProductImageSerializer(product.images.all(), many=True, context={'request': request}).data)

    @action(detail=True, methods=['post'])
    def toggle_active(self, request, pk=None):
        """Toggle product active status"""
        product = self.get_object()
        product.is_active = not product.is_active
        product.save()
        serializer = self.get_serializer(product)
        return Response({
            'success': True,
            'is_active': product.is_active,
            'product': serializer.data
        })


class AdminMediaViewSet(viewsets.ModelViewSet):
    queryset = ProductImage.objects.select_related('product').order_by('-id')
    serializer_class = AdminProductImageSerializer
    permission_classes = [IsAdminUser]
    http_method_names = ['get', 'post', 'patch', 'delete', 'head', 'options']

    def list(self, request, *args, **kwargs):
        queryset = self.filter_queryset(self.get_queryset())
        product_id = request.query_params.get('product')
        if product_id:
            queryset = queryset.filter(product_id=product_id)

        page = self.paginate_queryset(queryset)
        objects = page if page is not None else queryset
        data = [
            {
                **ProductImageSerializer(image, context={'request': request}).data,
                'product_id': image.product_id,
                'product_name': image.product.name,
                'product_slug': image.product.slug,
            }
            for image in objects
        ]
        if page is not None:
            return self.get_paginated_response(data)
        return Response(data)
