from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from .models import Notification
from .serializers import NotificationSerializer


def create_and_push_notification(recipient, notification_type, title, message, related_request=None):
    """Persist an in-app notification and push it to the user's Channels WebSocket group."""
    notification = Notification.objects.create(
        recipient=recipient,
        notification_type=notification_type,
        title=title,
        message=message,
        related_request=related_request,
    )
    channel_layer = get_channel_layer()
    if channel_layer is not None:
        try:
            payload = NotificationSerializer(notification).data
            payload['id'] = str(payload['id'])
            if payload.get('related_request'):
                payload['related_request'] = str(payload['related_request'])
            async_to_sync(channel_layer.group_send)(
                f'user_{recipient.id}',
                {
                    'type': 'notify_event',
                    'payload': payload,
                },
            )
        except Exception:
            # Never break transactional workflows if WebSocket delivery fails; API polling remains reliable.
            pass
    return notification
