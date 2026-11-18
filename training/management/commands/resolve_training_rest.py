"""
Apply planned training impacts at rest (21:00 in each manager's timezone).

Usage:
  python manage.py resolve_training_rest
  python manage.py resolve_training_rest --force
  python manage.py resolve_training_rest --manager-id 1
  python manage.py resolve_training_rest --boxer-id 3

Schedule this hourly (cron) so managers whose local clock has passed 21:00
get that day's sessions resolved. See README for timezone assumptions.
"""

from django.core.management.base import BaseCommand

from training.services import resolve_rest_at_21


class Command(BaseCommand):
    help = (
        "Resolve daily training plans at/after 21:00 in each manager's "
        "official timezone (User.timezone, default Europe/Madrid)."
    )

    def add_arguments(self, parser):
        parser.add_argument(
            "--force",
            action="store_true",
            help="Resolve today's unresolved plans even before 21:00 local time.",
        )
        parser.add_argument(
            "--manager-id",
            type=int,
            default=None,
            help="Limit to one manager (accounts.User pk).",
        )
        parser.add_argument(
            "--boxer-id",
            type=int,
            default=None,
            help="Limit to one boxer.",
        )

    def handle(self, *args, **options):
        result = resolve_rest_at_21(
            force=options["force"],
            manager_id=options["manager_id"],
            boxer_id=options["boxer_id"],
        )
        self.stdout.write(
            self.style.SUCCESS(
                f"Resolved {result.daily_plans} day(s), "
                f"applied {result.sessions_applied} session(s), "
                f"injuries={result.injuries}, skipped={result.skipped}."
            )
        )
        for line in result.details[:50]:
            self.stdout.write(f"  - {line}")
