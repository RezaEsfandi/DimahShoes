"""Legacy product-variant reference module.

The active implementation lives in:
- products.models
- products.serializers
- products.views
- products.filters
- orders.services (inventory reservation lifecycle)

The previous prototype duplicated serializers, views, and stock logic here and
referenced model fields that no longer exist. It is intentionally kept as a
non-executable compatibility/documentation path so older project documents do
not point to a second implementation.
"""
