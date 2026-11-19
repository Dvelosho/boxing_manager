from django.contrib import admin

from .models import Boxer


@admin.register(Boxer)
class BoxerAdmin(admin.ModelAdmin):
    list_display = (
        "nombre",
        "apodo",
        "gym",
        "categoria_peso",
        "estado",
        "popularidad",
        "victorias",
        "derrotas",
        "empates",
        "edad",
        "activo",
        "fecha_alta",
    )
    list_filter = ("categoria_peso", "estado", "activo", "gym")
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
            "Skills técnicos",
            {
                "fields": (
                    "jab",
                    "cross",
                    "hook",
                    "uppercut",
                    "defensa",
                    "movimiento",
                    "tecnicas_aprendidas",
                    "combos_aprendidos",
                )
            },
        ),
        (
            "Físico",
            {"fields": ("fuerza", "vitalidad", "velocidad", "agilidad")},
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
