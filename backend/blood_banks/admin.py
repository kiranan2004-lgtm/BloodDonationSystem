from django.contrib import admin
from .models import (
    BloodBank,
    BloodBankVerification,
    BloodDonationCamp,
    BloodInventoryItem,
    CampRegistration,
)

admin.site.register(BloodBank)
admin.site.register(BloodBankVerification)
admin.site.register(BloodInventoryItem)
admin.site.register(BloodDonationCamp)
admin.site.register(CampRegistration)
