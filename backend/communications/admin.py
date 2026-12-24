from django.contrib import admin
from .models import Conversation, DonationAppointment, DonationInvitation, Message

admin.site.register(DonationInvitation)
admin.site.register(DonationAppointment)
admin.site.register(Conversation)
admin.site.register(Message)
