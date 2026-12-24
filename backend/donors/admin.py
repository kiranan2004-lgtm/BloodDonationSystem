from django.contrib import admin
from .models import DonationRecord, DonorProfile

admin.site.register(DonorProfile)
admin.site.register(DonationRecord)
