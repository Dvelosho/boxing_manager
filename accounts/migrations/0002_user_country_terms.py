# Generated manually for manager country / terms fields + default Site

from django.db import migrations, models


def set_default_site(apps, schema_editor):
    Site = apps.get_model("sites", "Site")
    Site.objects.update_or_create(
        id=1,
        defaults={
            "domain": "127.0.0.1:8000",
            "name": "JuegoBoxeo",
        },
    )


def noop_reverse(apps, schema_editor):
    pass


class Migration(migrations.Migration):
    dependencies = [
        ("accounts", "0001_initial"),
        ("sites", "0002_alter_domain_unique"),
    ]

    operations = [
        migrations.AddField(
            model_name="user",
            name="country",
            field=models.CharField(
                blank=True,
                help_text="Country or region of the manager.",
                max_length=100,
            ),
        ),
        migrations.AddField(
            model_name="user",
            name="terms_accepted",
            field=models.BooleanField(
                default=False,
                help_text="Whether the manager accepted the terms and conditions.",
            ),
        ),
        migrations.AddField(
            model_name="user",
            name="terms_accepted_at",
            field=models.DateTimeField(
                blank=True,
                help_text="When the terms were accepted.",
                null=True,
            ),
        ),
        migrations.RunPython(set_default_site, noop_reverse),
    ]
