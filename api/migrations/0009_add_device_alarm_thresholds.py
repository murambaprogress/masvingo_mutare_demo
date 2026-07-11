from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("api", "0008_alarm_notification_recipients"),
    ]

    operations = [
        migrations.AddField(
            model_name="device",
            name="ai1_invert_level_alarm",
            field=models.FloatField(blank=True, help_text="AI1 low level alarm threshold in meters", null=True),
        ),
        migrations.AddField(
            model_name="device",
            name="ai2_invert_level_alarm",
            field=models.FloatField(blank=True, help_text="AI2 low level alarm threshold in meters", null=True),
        ),
        migrations.AddField(
            model_name="device",
            name="ai3_invert_level_alarm",
            field=models.FloatField(blank=True, help_text="AI3 low level alarm threshold in meters", null=True),
        ),
        migrations.AddField(
            model_name="device",
            name="ai1_full_supply_alarm",
            field=models.FloatField(blank=True, help_text="AI1 high level alarm threshold in meters", null=True),
        ),
        migrations.AddField(
            model_name="device",
            name="ai2_full_supply_alarm",
            field=models.FloatField(blank=True, help_text="AI2 high level alarm threshold in meters", null=True),
        ),
        migrations.AddField(
            model_name="device",
            name="ai3_full_supply_alarm",
            field=models.FloatField(blank=True, help_text="AI3 high level alarm threshold in meters", null=True),
        ),
    ]
