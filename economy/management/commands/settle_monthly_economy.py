"""
Run the monthly Chauch balance / settlement for all (or filtered) gyms.

Usage:
  python manage.py settle_monthly_economy
  python manage.py settle_monthly_economy --year 2026 --month 11
  python manage.py settle_monthly_economy --force
  python manage.py settle_monthly_economy --manager-id 1
  python manage.py settle_monthly_economy --gym-id 3
  python manage.py settle_monthly_economy --no-offers

Schedule monthly via cron (e.g. 1st of each month). Idempotent per gym/month.
Also expires stale contracts/offers and can generate new sponsor offers.
See README for details.
"""

from django.core.management.base import BaseCommand, CommandError

from economy.services import settle_monthly_economy


class Command(BaseCommand):
    help = (
        "Settle monthly Chauch income/expenses for gyms "
        "(salaries, maintenance, equipment stub, sponsorships) "
        "and optionally generate sponsor offers."
    )

    def add_arguments(self, parser):
        parser.add_argument(
            "--year",
            type=int,
            default=None,
            help="Calendar year to settle (default: current local year).",
        )
        parser.add_argument(
            "--month",
            type=int,
            default=None,
            help="Calendar month 1–12 (default: current local month).",
        )
        parser.add_argument(
            "--force",
            action="store_true",
            help="Re-run settlement bookkeeping even if the month was already settled "
            "(ledger references stay idempotent).",
        )
        parser.add_argument(
            "--manager-id",
            type=int,
            default=None,
            help="Limit to one manager (accounts.User pk).",
        )
        parser.add_argument(
            "--gym-id",
            type=int,
            default=None,
            help="Limit to one gym.",
        )
        parser.add_argument(
            "--no-offers",
            action="store_true",
            help="Skip generating new sponsor offers during settlement.",
        )

    def handle(self, *args, **options):
        year = options["year"]
        month = options["month"]
        if (year is None) ^ (month is None):
            raise CommandError("Provide both --year and --month, or neither.")
        if month is not None and not (1 <= month <= 12):
            raise CommandError("--month must be between 1 and 12.")

        result = settle_monthly_economy(
            year=year,
            month=month,
            manager_id=options["manager_id"],
            gym_id=options["gym_id"],
            force=options["force"],
            generate_offers=not options["no_offers"],
        )
        self.stdout.write(
            self.style.SUCCESS(
                f"Settled {result.settlements} gym(s), skipped={result.skipped}, "
                f"net Chauch={result.total_net}."
            )
        )
        for line in result.details[:80]:
            self.stdout.write(f"  - {line}")
