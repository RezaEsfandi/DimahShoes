from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [('accounts', '0002_contactmessage_newslettersubscriber_sitesetting')]

    operations = [migrations.AddField(model_name='otpverification', name='attempts',
                                     field=models.PositiveSmallIntegerField(default=0))]
