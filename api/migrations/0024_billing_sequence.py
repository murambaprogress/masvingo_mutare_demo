from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):
    dependencies = [('api', '0023_billing_documents')]
    operations = [
        migrations.CreateModel(
            name='BillingSequence',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('document_type', models.CharField(choices=[('invoice', 'Invoice'), ('quotation', 'Quotation')], max_length=12)),
                ('year', models.PositiveIntegerField()),
                ('last_number', models.PositiveIntegerField(default=0)),
                ('owner', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='billing_sequences', to='auth.user')),
            ],
            options={'db_table': 'billing_sequences'},
        ),
        migrations.AddConstraint(
            model_name='billingsequence',
            constraint=models.UniqueConstraint(fields=('owner', 'document_type', 'year'), name='unique_billing_sequence'),
        ),
    ]
