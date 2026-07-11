"""
Migration: add viewer_source_email to UserProfile so a viewer account can be
explicitly linked to the account whose settings it should inherit.
"""

from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('api', '0021_viewer_device_sessions'),
    ]

    operations = [
        migrations.AddField(
            model_name='userprofile',
            name='viewer_source_email',
            field=models.EmailField(
                blank=True,
                default='',
                help_text='For viewer accounts: email of the account whose settings this viewer inherits.',
            ),
        ),
    ]
