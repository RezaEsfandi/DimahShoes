"""Legacy architecture reference.

The executable Django models live in the installed domain apps:

- accounts.models
- products.models
- orders.models
- payments.models
- reviews.models

This module intentionally defines no Django models.  The original prototype
contained duplicate model definitions here, which could create conflicting
table/model declarations if imported accidentally.
"""
