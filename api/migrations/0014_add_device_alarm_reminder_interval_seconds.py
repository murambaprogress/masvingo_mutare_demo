from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('api', '0013_add_user_settings_alarm_recipients'),
    ]

    operations = [
        migrations.AddField(
            model_name='device',
            name='ai1_alarm_reminder_interval_seconds',
            field=models.IntegerField(blank=True, null=True, help_text='AI1 alarm reminder interval in seconds'),
        ),
        migrations.AddField(
            model_name='device',
            name='ai2_alarm_reminder_interval_seconds',
            field=models.IntegerField(blank=True, null=True, help_text='AI2 alarm reminder interval in seconds'),
        ),
        migrations.AddField(
            model_name='device',
            name='ai3_alarm_reminder_interval_seconds',
            field=models.IntegerField(blank=True, null=True, help_text='AI3 alarm reminder interval in seconds'),
        ),
    ]
