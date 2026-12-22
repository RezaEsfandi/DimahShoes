"""Legacy OTP reference module.

The active authentication implementation lives in:
- accounts.models
- accounts.serializers
- accounts.views
- accounts.utils
- config.settings (JWT/SMS configuration)

The original prototype duplicated the OTP flow in this file and had diverged
from the production API. This module intentionally contains no executable
authentication implementation.
"""
