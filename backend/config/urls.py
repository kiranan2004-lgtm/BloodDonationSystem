from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path

from administration.views import ReportCreateView
from core.views import ApiRootHealthView, KarnatakaDistrictListView, KarnatakaLocationSearchView
from requests_app.views import DonorResponseHistoryView

urlpatterns = [
    path('', ApiRootHealthView.as_view(), name='backend-root'),
    path('admin/', admin.site.urls),
    path('api/', ApiRootHealthView.as_view(), name='api-root'),
    path('api/health/', ApiRootHealthView.as_view(), name='api-health'),
    path('api/districts/', KarnatakaDistrictListView.as_view(), name='karnataka-districts'),
    path('api/locations/search/', KarnatakaLocationSearchView.as_view(), name='karnataka-location-search'),
    path('api/auth/', include('accounts.urls')),
    path('api/donors/', include('donors.urls')),
    path('api/donor/responses/', DonorResponseHistoryView.as_view(), name='donor-responses-history'),
    path('api/requests/', include('requests_app.urls')),
    path('api/blood-banks/', include('blood_banks.urls')),
    path('api/communications/', include('communications.urls')),
    path('api/notifications/', include('notifications.urls')),
    path('api/admin/', include('administration.urls')),
    path('api/reports/', ReportCreateView.as_view(), name='report-create'),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
