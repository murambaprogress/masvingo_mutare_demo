from django.db import migrations, models


STATUSES = [
    ('draft', 'Draft'), ('sent', 'Sent'), ('viewed', 'Viewed'),
    ('accepted', 'Accepted'), ('declined', 'Declined'), ('invoiced', 'Invoiced'),
    ('paid', 'Paid'), ('overdue', 'Overdue'), ('cancelled', 'Cancelled'),
]


class Migration(migrations.Migration):
    dependencies = [('api', '0024_billing_sequence')]
    operations = [
        migrations.AlterField(
            model_name='billingdocument', name='status',
            field=models.CharField(choices=STATUSES, default='draft', max_length=12),
        ),
        migrations.AlterField(
            model_name='billingstatusevent', name='status',
            field=models.CharField(choices=STATUSES, max_length=12),
        ),
    ]
