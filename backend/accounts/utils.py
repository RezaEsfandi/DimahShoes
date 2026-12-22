import requests
from django.conf import settings
import logging

logger = logging.getLogger(__name__)


def send_console_sms(mobile, message):
    """
    Console SMS provider for development - prints OTP to console
    """
    print("\n" + "="*60)
    print("📱 SMS SENT (Development Mode)")
    print("="*60)
    print(f"To: {mobile}")
    print(f"Message: {message}")
    print("="*60 + "\n")
    logger.info(f"Development SMS sent to {mobile}: {message}")
    return True


def send_sms(mobile, message):
    """
    Send SMS using configured provider
    """
    provider = settings.SMS_PROVIDER
    
    try:
        if provider == 'console':
            return send_console_sms(mobile, message)
        elif provider == 'kavenegar':
            return send_kavenegar_sms(mobile, message)
        elif provider == 'ghasedak':
            return send_ghasedak_sms(mobile, message)
        elif provider == 'custom':
            return send_custom_sms(mobile, message)
        else:
            logger.error(f"Unknown SMS provider: {provider}")
            return False
    except Exception as e:
        logger.error(f"SMS sending error: {str(e)}")
        return False


def send_kavenegar_sms(mobile, message):
    """Send SMS using Kavenegar API"""
    api_key = settings.KAVENEGAR_API_KEY
    sender = getattr(settings, 'KAVENEGAR_SENDER', '2000660110')
    
    if not api_key:
        logger.warning("Kavenegar API key not configured")
        return False
    
    url = f"https://api.kavenegar.com/v1/{api_key}/sms/send.json"
    
    data = {
        'sender': sender,
        'receptor': mobile,
        'message': message
    }
    
    try:
        response = requests.post(url, data=data, timeout=10)
        response.raise_for_status()
        logger.info(f"SMS sent successfully to {mobile}")
        return True
    except requests.RequestException as e:
        logger.error(f"Kavenegar SMS error: {str(e)}")
        return False


def send_ghasedak_sms(mobile, message):
    """Send SMS using Ghasedak API"""
    api_key = settings.GHASEDAK_API_KEY
    
    if not api_key:
        logger.warning("Ghasedak API key not configured")
        return False
    
    url = "https://api.ghasedak.me/v2/sms/send/simple"
    
    headers = {
        'apikey': api_key,
        'Content-Type': 'application/x-www-form-urlencoded'
    }
    
    data = {
        'receptor': mobile,
        'message': message
    }
    
    try:
        response = requests.post(url, headers=headers, data=data, timeout=10)
        response.raise_for_status()
        return True
    except requests.RequestException as e:
        logger.error(f"Ghasedak SMS error: {str(e)}")
        return False


def send_custom_sms(mobile, message):
    """Send SMS using custom API"""
    api_url = settings.SMS_API_URL
    api_key = settings.SMS_API_KEY
    
    if not api_url or not api_key:
        logger.warning("Custom SMS API not configured")
        return False
    
    headers = {
        'Authorization': f'Bearer {api_key}',
        'Content-Type': 'application/json'
    }
    
    data = {
        'mobile': mobile,
        'message': message
    }
    
    try:
        response = requests.post(api_url, headers=headers, json=data, timeout=10)
        response.raise_for_status()
        return True
    except requests.RequestException as e:
        logger.error(f"Custom SMS error: {str(e)}")
        return False


def send_order_notification_to_owner(order):
    """
    Send order notification SMS to site owner using Kavenegar Lookup (Template)
    """
    owner_mobile = getattr(settings, 'SITE_OWNER_MOBILE', None)
    if not owner_mobile:
        logger.warning("Site owner mobile not configured")
        return False
    
    sms_provider = settings.SMS_PROVIDER
    
    # For console mode
    if sms_provider == 'console':
        items_count = order.items.count()
        total_amount = f"{order.total:,}"
        customer_name = order.shipping_full_name
        customer_mobile = order.shipping_mobile
        
        message = (
            f"سفارش جديد ثبت شد\n"
            f"شماره سفارش: {order.id}\n"
            f"مشتري: {customer_name}\n"
            f"موبايل: {customer_mobile}\n"
            f"تعداد: {items_count} محصول\n"
            f"مبلغ: {total_amount} تومان"
        )
        
        logger.info(f"Sending order notification to owner: {owner_mobile}")
        return send_sms(owner_mobile, message)
    
    # For Ghasedak API
    if sms_provider == 'ghasedak':
        api_key = settings.GHASEDAK_API_KEY
        line_number = getattr(settings, 'GHASEDAK_LINE_NUMBER', '')
        
        if not api_key:
            logger.warning("Ghasedak API key not configured")
            return send_console_sms(owner_mobile, f"سفارش جديد {order.id}")
        
        items_count = order.items.count()
        total_amount = f"{order.total:,}"
        customer_name = order.shipping_full_name
        
        message = f"سفارش جديد {order.id} - {customer_name} - {items_count} محصول - {total_amount} تومان"
        
        url = "https://gateway.ghasedak.me/rest/api/v1/WebService/SendSingleSMS"
        headers = {
            'ApiKey': api_key,
            'Content-Type': 'application/json'
        }
        
        data = {
            'message': message,
            'receptor': owner_mobile,
            'linenumber': line_number,
            'senddate': '',
            'checkid': str(order.id)
        }
        
        try:
            response = requests.post(url, json=data, headers=headers, timeout=10)
            result = response.json()
            
            if result.get('IsSuccess'):
                logger.info(f"Ghasedak order notification sent to {owner_mobile}")
                return True
            else:
                logger.error(f"Ghasedak order notification error: {result}")
                return send_console_sms(owner_mobile, message)
        except Exception as e:
            logger.error(f"Ghasedak order notification error: {str(e)}")
            return send_console_sms(owner_mobile, message)
    
    # For Kavenegar - use simple send
    api_key = settings.KAVENEGAR_API_KEY
    if not api_key:
        logger.warning("Kavenegar API key not configured")
        return False
    
    items_count = order.items.count()
    total_amount = f"{order.total:,}"
    customer_name = order.shipping_full_name
    
    # Simple message for Kavenegar
    message = f"سفارش جديد {order.id} - {customer_name} - {items_count} محصول - {total_amount} تومان"
    
    url = f"https://api.kavenegar.com/v1/{api_key}/sms/send.json"
    sender = getattr(settings, 'KAVENEGAR_SENDER', '2000660110')
    
    data = {
        'sender': sender,
        'receptor': owner_mobile,
        'message': message
    }
    
    try:
        response = requests.post(url, data=data, timeout=10)
        result = response.json()
        
        if result.get('return', {}).get('status') == 200:
            logger.info(f"Order notification sent successfully to {owner_mobile}")
            return True
        else:
            logger.error(f"Kavenegar order notification error: {result}")
            # Fallback to console
            return send_console_sms(owner_mobile, message)
    except Exception as e:
        logger.error(f"Kavenegar order notification error: {str(e)}")
        # Fallback to console
        return send_console_sms(owner_mobile, message)

