from django.db import migrations, models
import django.db.models.deletion
import django.utils.timezone


class Migration(migrations.Migration):

    dependencies = [
        ("api", "0007_add_calibrated_readings_and_tank_radius"),
    ]

    operations = [
        migrations.CreateModel(
            name="AlarmNotificationRecipient",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("email", models.EmailField(max_length=254)),
                ("name", models.CharField(blank=True, default="", max_length=120)),
                ("is_active", models.BooleanField(default=True)),
                ("created_at", models.DateTimeField(default=django.utils.timezone.now)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                (
                    "device",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="alarm_recipients",
                        to="api.device",
                    ),
                ),
            ],
            options={
                "db_table": "alarm_notification_recipients",
            },
        ),
        migrations.AddIndex(
            model_name="alarmnotificationrecipient",
            index=models.Index(fields=["device", "email"], name="alarm_noti_device__0a4f9a_idx"),
        ),
        migrations.AddConstraint(
            model_name="alarmnotificationrecipient",
            constraint=models.UniqueConstraint(fields=("device", "email"), name="uniq_alarm_recipient_device_email"),
        ),
    ]
