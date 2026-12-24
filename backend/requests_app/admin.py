from django.contrib import admin
from .models import BloodRequest, DonorResponse

admin.site.register(BloodRequest)
admin.site.register(DonorResponse)
