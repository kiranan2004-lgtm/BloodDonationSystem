from django.urls import path
from .views import (
    AdminBloodBanksListView,
    AdminBloodBankVerificationsListView,
    AdminDashboardView,
    AdminDonorsListView,
    AdminFlagDuplicateRequestView,
    AdminReportHandleView,
    AdminReportsListView,
    AdminRequestsListView,
    AdminRunAutomationView,
    AdminSuspendUserView,
    AdminUsersListView,
    AdminVerifyBloodBankView,
    AdminVerifyDonorView,
)

urlpatterns = [
    path('dashboard/', AdminDashboardView.as_view(), name='admin-dashboard'),
    path('run-automation/', AdminRunAutomationView.as_view(), name='admin-run-automation'),
    path('users/', AdminUsersListView.as_view(), name='admin-users'),
    path('users/<uuid:pk>/suspend/', AdminSuspendUserView.as_view(), name='admin-user-suspend'),
    path('donors/', AdminDonorsListView.as_view(), name='admin-donors'),
    path('donors/<uuid:pk>/verify/', AdminVerifyDonorView.as_view(), name='admin-donor-verify'),
    path('blood-banks/', AdminBloodBanksListView.as_view(), name='admin-blood-banks'),
    path('blood-banks/verifications/', AdminBloodBankVerificationsListView.as_view(), name='admin-blood-bank-verifications'),
    path('blood-banks/<uuid:pk>/verify/', AdminVerifyBloodBankView.as_view(), name='admin-blood-bank-verify'),
    path('requests/', AdminRequestsListView.as_view(), name='admin-requests'),
    path('requests/<uuid:pk>/flag-duplicate/', AdminFlagDuplicateRequestView.as_view(), name='admin-request-flag-duplicate'),
    path('reports/', AdminReportsListView.as_view(), name='admin-reports'),
    path('reports/<uuid:pk>/', AdminReportHandleView.as_view(), name='admin-report-handle'),
]
