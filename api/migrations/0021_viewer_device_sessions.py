"""
Migration: add is_viewer to UserProfile and create UserDeviceSession model.
"""

from django.conf import settings
from django.db import migrations, models
import django.db.models.deletion
import django.utils.timezone


class Migration(migrations.Migration):

    dependencies = [
        ('api', '0020_remove_flowmeterreading_flow_meter__device__9ea054_idx_and_more'),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        # Add is_viewer flag to UserProfile
        migrations.AddField(
            model_name='userprofile',
            name='is_viewer',
            field=models.BooleanField(
                default=False,
                help_text='Viewer account: read-only access, max 10 concurrent devices',
            ),
        ),

        # Create UserDeviceSession table
        migrations.CreateModel(
            name='UserDeviceSession',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('user', models.ForeignKey(
                    on_delete=django.db.models.deletion.CASCADE,
                    related_name='device_sessions',
                    to=settings.AUTH_USER_MODEL,
                )),
                ('token', models.CharField(
                    db_index=True,
                    help_text='Per-device session token (hex)',
                    max_length=64,
                    unique=True,
                )),
                ('device_info', models.CharField(
                    blank=True,
                    help_text='User-Agent / device description',
                    max_length=500,
                )),
                ('ip_address', models.GenericIPAddressField(blank=True, null=True)),
                ('created_at', models.DateTimeField(default=django.utils.timezone.now)),
                ('last_active', models.DateTimeField(default=django.utils.timezone.now)),
            ],
            options={
                'db_table': 'user_device_sessions',
                'ordering': ['last_active'],
            },
        ),
    ]
