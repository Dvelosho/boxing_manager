"""Seed two default NPC boxers available as match opponents."""

from django.db import migrations


def forwards(apps, schema_editor):
    # Import live helpers so seed stays in sync with catalog / create_boxer.
    from boxers.default_rivals import seed_default_rivals

    seed_default_rivals()


def backwards(apps, schema_editor):
    User = apps.get_model("accounts", "User")
    Gym = apps.get_model("gyms", "Gym")
    Boxer = apps.get_model("boxers", "Boxer")
    try:
        manager = User.objects.get(username="npc_rivals")
    except User.DoesNotExist:
        return
    gym_ids = list(Gym.objects.filter(manager=manager).values_list("pk", flat=True))
    Boxer.objects.filter(gym_id__in=gym_ids).delete()
    Gym.objects.filter(pk__in=gym_ids).delete()
    manager.delete()


class Migration(migrations.Migration):
    dependencies = [
        ("boxers", "0011_boxer_fk_configuracion_combate"),
        ("gyms", "0003_economy_chauch_sponsors"),
        ("accounts", "0004_economy_chauch_sponsors"),
    ]

    operations = [
        migrations.RunPython(forwards, backwards),
    ]
