from django.contrib import admin

from .models import Boxer, ConfiguracionCombate, Golpe, Guardia, Postura


@admin.register(Boxer)
class BoxerAdmin(admin.ModelAdmin):
    list_display = (
        "nombre",
        "apodo",
        "gym",
        "categoria_peso",
        "postura_actual",
        "guardia_actual",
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
        "postura_actual",
        "guardia_actual",
        "estado",
        "activo",
        "gym",
    )
    search_fields = ("nombre", "apodo", "gym__nombre")
    autocomplete_fields = ("gym", "postura_actual", "guardia_actual")
    filter_horizontal = ("golpes_preferidos",)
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
                    "postura_actual",
                    "guardia_actual",
                    "golpes_preferidos",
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


@admin.register(Guardia)
class GuardiaAdmin(admin.ModelAdmin):
    list_display = (
        "nombre",
        "bonificacion_defensa",
        "bonificacion_velocidad",
        "bonificacion_daño",
        "penalizacion_defensa",
        "penalizacion_velocidad",
        "penalizacion_daño",
    )
    search_fields = ("nombre",)


@admin.register(Postura)
class PosturaAdmin(admin.ModelAdmin):
    list_display = (
        "nombre",
        "bonificacion_daño",
        "bonificacion_velocidad",
        "bonificacion_defensa",
        "penalizacion_daño",
        "penalizacion_velocidad",
        "penalizacion_defensa",
    )
    search_fields = ("nombre",)


@admin.register(Golpe)
class GolpeAdmin(admin.ModelAdmin):
    list_display = (
        "nombre",
        "costo_energia",
        "daño_base",
        "velocidad_ejecucion",
        "probabilidad_acierto",
    )
    search_fields = ("nombre",)
    list_filter = ("velocidad_ejecucion",)


@admin.register(ConfiguracionCombate)
class ConfiguracionCombateAdmin(admin.ModelAdmin):
    list_display = (
        "boxeador",
        "combate",
        "guardia_elegida",
        "postura_elegida",
        "golpe_1",
        "golpe_2",
        "fecha_configuracion",
    )
    list_filter = ("guardia_elegida", "postura_elegida")
    search_fields = ("boxeador__nombre",)
    autocomplete_fields = (
        "boxeador",
        "combate",
        "guardia_elegida",
        "postura_elegida",
        "golpe_1",
        "golpe_2",
    )
    readonly_fields = ("fecha_configuracion",)
