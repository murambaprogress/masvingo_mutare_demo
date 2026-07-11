from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [('api', '0025_billing_quote_statuses')]
    operations = [
        migrations.RemoveConstraint(
            model_name='billingsequence', name='unique_billing_sequence',
        ),
        migrations.AddField(
            model_name='billingsequence', name='company_key',
            field=models.CharField(default='hydrogeospatial', max_length=40),
        ),
        migrations.AddConstraint(
            model_name='billingsequence',
            constraint=models.UniqueConstraint(
                fields=('owner', 'company_key', 'document_type', 'year'),
                name='unique_billing_sequence',
            ),
        ),
    ]
