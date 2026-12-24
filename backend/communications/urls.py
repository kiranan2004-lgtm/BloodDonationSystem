from django.urls import path
from .views import (
    AppointmentListCreateView,
    AppointmentQRCheckInView,
    AppointmentUpdateView,
    ConversationListCreateView,
    ConversationMessagesView,
    InvitationListCreateView,
    InvitationRespondView,
)

urlpatterns = [
    path('invitations/', InvitationListCreateView.as_view(), name='invitation-list-create'),
    path('invitations/<uuid:pk>/respond/', InvitationRespondView.as_view(), name='invitation-respond'),
    path('appointments/', AppointmentListCreateView.as_view(), name='appointment-list-create'),
    path('appointments/qr-checkin/', AppointmentQRCheckInView.as_view(), name='appointment-qr-checkin'),
    path('appointments/<uuid:pk>/', AppointmentUpdateView.as_view(), name='appointment-update'),
    path('conversations/', ConversationListCreateView.as_view(), name='conversation-list-create'),
    path('conversations/<uuid:pk>/messages/', ConversationMessagesView.as_view(), name='conversation-messages'),
]
