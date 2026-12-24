import json
from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncWebsocketConsumer
from .models import Conversation
from .services import can_access_conversation


@database_sync_to_async
def user_can_join_conversation(user, conversation_id):
    conv = Conversation.objects.select_related('blood_bank', 'donor__user', 'requester').filter(id=conversation_id).first()
    if not conv:
        return False
    return can_access_conversation(user, conv)


class ChatConsumer(AsyncWebsocketConsumer):
    """Real-time conversation WebSocket consumer enforcing participant authorization."""

    async def connect(self):
        user = self.scope.get('user')
        self.conversation_id = self.scope['url_route']['kwargs']['conversation_id']
        if not user or not user.is_authenticated:
            await self.close(code=4001)
            return
        allowed = await user_can_join_conversation(user, self.conversation_id)
        if not allowed:
            await self.close(code=4003)
            return

        self.group_name = f'chat_{self.conversation_id}'
        await self.channel_layer.group_add(self.group_name, self.channel_name)
        await self.accept()

    async def disconnect(self, close_code):
        if hasattr(self, 'group_name'):
            await self.channel_layer.group_discard(self.group_name, self.channel_name)

    async def chat_message(self, event):
        await self.send(text_data=json.dumps(event['payload']))
