from django.urls import path
from .views import (
    DonorAvailabilityView,
    DonorDirectoryView,
    DonorDonationHistoryView,
    DonorMeView,
    DonorMilestonesAndRemindersView,
    NearbyDonorsView,
)

urlpatterns = [
    path('', DonorDirectoryView.as_view(), name='donor-directory'),
    path('nearby/', NearbyDonorsView.as_view(), name='donor-nearby'),
    path('me/', DonorMeView.as_view(), name='donor-me'),
    path('me/milestones/', DonorMilestonesAndRemindersView.as_view(), name='donor-milestones'),
    path('availability/', DonorAvailabilityView.as_view(), name='donor-availability'),
    path('donations/', DonorDonationHistoryView.as_view(), name='donor-donations'),
]
