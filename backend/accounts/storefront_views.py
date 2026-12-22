import io
import uuid
import warnings

from django.core.files.base import ContentFile
from django.core.files.storage import default_storage
from django.db import transaction
from PIL import Image, UnidentifiedImageError
from rest_framework import permissions, status
from rest_framework.exceptions import ValidationError
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import SiteSetting
from .storefront import SETTING_KEY, published_content, validate_content


class StorefrontContentView(APIView):
    authentication_classes = []
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        response = Response(published_content())
        response['Cache-Control'] = 'no-cache'
        return response


class AdminStorefrontContentView(APIView):
    permission_classes = [permissions.IsAdminUser]

    def get(self, request):
        return Response(published_content())

    def put(self, request):
        content = validate_content(request.data)
        with transaction.atomic():
            SiteSetting.objects.update_or_create(key=SETTING_KEY, defaults={'value': content})
        return Response(content)


class AdminStorefrontAssetView(APIView):
    permission_classes = [permissions.IsAdminUser]
    parser_classes = [MultiPartParser, FormParser]

    def post(self, request):
        upload = request.FILES.get('image')
        if not upload or upload.size > 5 * 1024 * 1024:
            raise ValidationError({'image': 'تصویر با حجم حداکثر ۵ مگابایت انتخاب کنید.'})
        try:
            with warnings.catch_warnings():
                warnings.simplefilter('error', Image.DecompressionBombWarning)
                with Image.open(upload) as source:
                    if source.format not in {'PNG', 'JPEG', 'WEBP', 'GIF'}:
                        raise ValueError('Unsupported raster format')
                    width, height = source.size
                    if width > 8000 or height > 8000 or width * height > 16_000_000:
                        raise ValueError('Image dimensions exceeded')
                    source.verify()
                upload.seek(0)
                with Image.open(upload) as source:
                    # Decode and re-encode; ignore supplied name, metadata, and appended content.
                    output = io.BytesIO()
                    source.convert('RGBA' if 'A' in source.getbands() or source.mode == 'P' else 'RGB').save(output, format='PNG')
            if output.tell() > 10 * 1024 * 1024:
                raise ValueError('Decoded image is too large')
        except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError, Image.DecompressionBombWarning):
            raise ValidationError({'image': 'یک تصویر معتبر PNG، JPEG، WEBP یا GIF با ابعاد حداکثر ۸۰۰۰ و ۱۶ میلیون پیکسل انتخاب کنید.'})
        name = default_storage.save(f'storefront/{uuid.uuid4().hex}.png', ContentFile(output.getvalue()))
        return Response({'url': request.build_absolute_uri(default_storage.url(name))}, status=status.HTTP_201_CREATED)
