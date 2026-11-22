"""Seed the two default NPC rival boxers for match scheduling."""

from django.core.management.base import BaseCommand

from boxers.default_rivals import seed_default_rivals


class Command(BaseCommand):
    help = (
        "Crea (idempotente) el Gimnasio Rivales y dos boxers NPC con estilos "
        "distintos para usar como oponentes al programar combates."
    )

    def add_arguments(self, parser):
        parser.add_argument(
            "--force",
            action="store_true",
            help="Recrea los rivales aunque ya existan.",
        )

    def handle(self, *args, **options):
        rivals = seed_default_rivals(force=bool(options.get("force")))
        self.stdout.write(self.style.SUCCESS(f"Rivales listos: {len(rivals)}"))
        for boxer in rivals:
            self.stdout.write(
                f"  - {boxer.display_name} "
                f"(F{boxer.fuerza}/A{boxer.agilidad}/V{boxer.vitalidad}, "
                f"{boxer.get_postura_combate_display()} / "
                f"{boxer.get_guardia_preferida_display()})"
            )
