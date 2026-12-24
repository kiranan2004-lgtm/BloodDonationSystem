"""ASGI config for LifeLink with HTTP and WebSocket routing."""
import os
from django.core.asgi import get_asgi_application

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')
django_asgi_app = get_asgi_application()

from channels.routing import ProtocolTypeRouter, URLRouter
from django.conf import settings
from django.contrib.staticfiles.handlers import ASGIStaticFilesHandler
from communications.routing import websocket_urlpatterns as chat_ws_patterns
from notifications.middleware import JWTAuthMiddleware
from notifications.routing import websocket_urlpatterns as notification_ws_patterns

http_app = ASGIStaticFilesHandler(django_asgi_app) if settings.DEBUG else django_asgi_app

application = ProtocolTypeRouter({
    'http': http_app,
    'websocket': JWTAuthMiddleware(
        URLRouter(notification_ws_patterns + chat_ws_patterns)
    ),
})
