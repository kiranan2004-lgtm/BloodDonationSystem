from django.core.management.base import BaseCommand
from requests_app.services import expire_stale_requests


class Command(BaseCommand):
    help = 'Expire stale active blood requests whose expiration time has elapsed.'

    def handle(self, *args, **options):
        count = expire_stale_requests()
        self.stdout.write(self.style.SUCCESS(f'Expired {count} stale blood request(s).'))
