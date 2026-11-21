from django.contrib import admin

from .models import Boxer


@admin.register(Boxer)
class BoxerAdmin(admin.ModelAdmin):
    list_display = (
        "nombre",
        "apodo",
        "gym",
        "categoria_peso",
        "postura_combate",
        "guardia_preferida",
        "estado",
        "popularidad",
        "victorias",
        "derrotas",
        "empates",
        "edad",
        "activo",
        "fecha_alta",
    )
    list_filter = (
        "categoria_peso",
        "postura_combate",
        "guardia_preferida",
        "estado",
        "activo",
        "gym",
    )
    search_fields = ("nombre", "apodo", "gym__nombre")
    autocomplete_fields = ("gym",)
    readonly_fields = ("fecha_alta",)
    fieldsets = (
        (
            "Básicos",
            {
                "fields": (
                    "gym",
                    "nombre",
                    "apodo",
                    "edad",
                    "peso",
                    "estatura",
                    "alcance",
                    "categoria_peso",
                    "foto",
                    "activo",
                    "fecha_alta",
                )
            },
        ),
        (
            "Primarios (1–100)",
            {"fields": ("fuerza", "agilidad", "vitalidad")},
        ),
        (
            "Derivados (1–100, recalculated on save)",
            {
                "fields": (
                    "daño",
                    "defensa",
                    "velocidad",
                    "equilibrio",
                    "resistencia",
                )
            },
        ),
        (
            "Niveles de entrenamiento (capped by primaries)",
            {
                "fields": (
                    "nivel_entrenamiento_daño",
                    "nivel_entrenamiento_velocidad",
                    "nivel_entrenamiento_resistencia",
                    "nivel_entrenamiento_defensa",
                    "nivel_entrenamiento_equilibrio",
                )
            },
        ),
        (
            "Estilo",
            {
                "fields": (
                    "postura_combate",
                    "guardia_preferida",
                    "habilidades_especiales",
                )
            },
        ),
        (
            "Estado",
            {
                "fields": (
                    "energia",
                    "moral",
                    "salud",
                    "estado",
                    "popularidad",
                    "victorias",
                    "derrotas",
                    "empates",
                )
            },
        ),
        (
            "Entrenamiento (stub)",
            {
                "fields": (
                    "entrenamiento_sesiones",
                    "entrenamiento_progreso",
                    "ultimo_entrenamiento",
                )
            },
        ),
    )
