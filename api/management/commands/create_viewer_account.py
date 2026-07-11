"""
Management command: create (or update) the operations viewer account.

Usage:
    python manage.py create_viewer_account
"""

from django.contrib.auth.models import User
from django.core.management.base import BaseCommand, CommandError

from api.models import UserProfile


class Command(BaseCommand):
    help = "Create or update the operations viewer account for masvingo."

    EMAIL = "operations@masvingocctelemetry.org"
    SOURCE_EMAIL = "water@masvingocctelemetry.org"

    def add_arguments(self, parser):
        parser.add_argument('--password', required=True, help='Temporary viewer password')

    def handle(self, *args, **options):
        user, created = User.objects.get_or_create(
            email=self.EMAIL,
            defaults={
                'username': self.EMAIL,
                'first_name': 'Operations',
                'last_name': 'Viewer',
                'is_active': True,
                'is_staff': False,
            },
        )

        if not created:
            # Ensure the account is active and not staff
            user.username = self.EMAIL
            user.first_name = 'Operations'
            user.last_name = 'Viewer'
            user.is_active = True
            user.is_staff = False

        password = options.get('password')
        if not password:
            raise CommandError('Pass a temporary password with --password')
        user.set_password(password)
        user.save()

        profile, _ = UserProfile.objects.get_or_create(
            user=user,
            defaults={
                'entity_name': 'Masvingo CC Telemetry',
                'contact': '',
                'location': 'Masvingo',
                'representative': 'Operations Viewer',
                'address': '',
                'project': 'masvingo',
                'is_email_verified': True,
                'is_viewer': True,
            },
        )

        # Always ensure viewer flag, email-verified, and source email are set
        profile.is_viewer = True
        profile.is_email_verified = True
        profile.viewer_source_email = self.SOURCE_EMAIL
        profile.save(update_fields=['is_viewer', 'is_email_verified', 'viewer_source_email'])

        action = "Created" if created else "Updated"
        self.stdout.write(
            self.style.SUCCESS(
                f"{action} viewer account: {self.EMAIL}"
            )
        )
