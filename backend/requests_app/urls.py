from django.urls import path
from .views import (
    BloodRequestCancelView,
    BloodRequestDetailView,
    BloodRequestExpandSearchView,
    BloodRequestListCreateView,
    BloodRequestResolveView,
    DonorRespondView,
)

urlpatterns = [
    path('', BloodRequestListCreateView.as_view(), name='blood-request-list-create'),
    path('<uuid:pk>/', BloodRequestDetailView.as_view(), name='blood-request-detail'),
    path('<uuid:pk>/expand-search/', BloodRequestExpandSearchView.as_view(), name='blood-request-expand-search'),
    path('<uuid:pk>/cancel/', BloodRequestCancelView.as_view(), name='blood-request-cancel'),
    path('<uuid:pk>/resolve/', BloodRequestResolveView.as_view(), name='blood-request-resolve'),
    path('<uuid:pk>/respond/', DonorRespondView.as_view(), name='blood-request-respond'),
]
