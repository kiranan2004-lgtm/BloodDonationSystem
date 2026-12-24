"""ASGI config for LifeLink with HTTP and WebSocket routing."""
import os
from django.core.asgi import get_asgi_application

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')
django_asgi_app = get_asgi_application()

from channels.routing import ProtocolTypeRouter, URLRouter
from communications.routing import websocket_urlpatterns as chat_ws_patterns
from notifications.middleware import JWTAuthMiddleware
from notifications.routing import websocket_urlpatterns as notification_ws_patterns

application = ProtocolTypeRouter({
    'http': django_asgi_app,
    'websocket': JWTAuthMiddleware(
        URLRouter(notification_ws_patterns + chat_ws_patterns)
    ),
})
