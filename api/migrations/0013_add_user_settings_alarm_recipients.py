from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('api', '0012_alarmevent_last_email_sent_at'),
    ]

    operations = [
        migrations.AddField(
            model_name='usersettings',
            name='alarm_recipients',
            field=models.JSONField(blank=True, default=dict, help_text='Alarm email recipients per gateway'),
        ),
    ]
