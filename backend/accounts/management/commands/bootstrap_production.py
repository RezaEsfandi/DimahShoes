"""Idempotent first administrator bootstrap; values arrive through environment."""
import os
import re

from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.management.base import BaseCommand, CommandError
from django.core.validators import validate_email
from django.db import transaction


class Command(BaseCommand):
    help = 'Create the first administrator from BOOTSTRAP_ADMIN_* environment variables without resetting users.'

    @transaction.atomic
    def handle(self, *args, **options):
        email = os.environ.get('BOOTSTRAP_ADMIN_EMAIL', '').strip().lower()
        mobile = os.environ.get('BOOTSTRAP_ADMIN_MOBILE', '').strip()
        password = os.environ.get('BOOTSTRAP_ADMIN_PASSWORD', '')
        try:
            validate_email(email)
        except ValidationError:
            raise CommandError('BOOTSTRAP_ADMIN_EMAIL requires a valid email address')
        if not re.fullmatch(r'09[0-9]{9}', mobile):
            raise CommandError('BOOTSTRAP_ADMIN_MOBILE requires an Iranian mobile number')
        User = get_user_model()
        existing = list(User.objects.select_for_update().filter(email__iexact=email))
        by_mobile = User.objects.select_for_update().filter(mobile=mobile).first()
        if existing or by_mobile:
            if len(existing) == 1 and by_mobile and existing[0].pk == by_mobile.pk and by_mobile.is_staff and by_mobile.is_superuser and by_mobile.is_active:
                self.stdout.write('Existing administrator preserved; credentials were not changed.')
                return
            raise CommandError('Bootstrap identity conflicts with an existing account; no user was changed.')
        # This command is intentionally for the first administrator only.
        if User.objects.filter(is_superuser=True).exists():
            raise CommandError('An administrator already exists; manage further staff through the administrator interface.')
        user = User(mobile=mobile, email=email, is_staff=True, is_superuser=True, is_active=True)
        try:
            validate_password(password, user)
        except ValidationError:
            raise CommandError('BOOTSTRAP_ADMIN_PASSWORD does not meet password policy')
        user.set_password(password)
        user.full_clean(exclude=['last_login'])
        user.save()
        self.stdout.write('First administrator created. No catalog, financial, or shipping data was added.')
