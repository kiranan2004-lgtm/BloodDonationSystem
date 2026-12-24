from django.core.management.base import BaseCommand
from core.automation import run_automated_reminders_and_expiry


class Command(BaseCommand):
    help = 'Run automated request expiry, inventory expiry alerts, and donor/appointment reminders.'

    def handle(self, *args, **options):
        summary = run_automated_reminders_and_expiry()
        self.stdout.write(self.style.SUCCESS(f'Automation completed: {summary}'))
