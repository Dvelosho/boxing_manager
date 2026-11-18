from django.contrib import admin

from .models import Gym, GymFacility


class GymFacilityInline(admin.TabularInline):
    model = GymFacility
    extra = 0
    fields = ("codigo", "nombre", "nivel", "activa")


@admin.register(Gym)
class GymAdmin(admin.ModelAdmin):
    list_display = (
        "nombre",
        "manager",
        "ubicacion",
        "nivel",
        "capacidad_maxima",
        "recursos",
        "popularidad",
        "calidad_entrenamiento",
        "has_kinesiologo_display",
        "has_nutricionista_display",
        "fecha_creacion",
    )
    list_filter = ("nivel", "capacidad_maxima")
    search_fields = (
        "nombre",
        "ubicacion",
        "manager__username",
        "manager__display_name",
        "kinesiologo",
        "nutricionista",
    )
    autocomplete_fields = ("manager",)
    readonly_fields = ("fecha_creacion",)
    inlines = (GymFacilityInline,)
    fieldsets = (
        (
            None,
            {
                "fields": (
                    "manager",
                    "nombre",
                    "ubicacion",
                    "descripcion",
                    "logo",
                )
            },
        ),
        (
            "Recursos y capacidad",
            {
                "fields": (
                    "nivel",
                    "recursos",
                    "popularidad",
                    "capacidad_maxima",
                    "calidad_entrenamiento",
                    "upgrade_capacity_level",
                    "upgrade_training_level",
                )
            },
        ),
        (
            "Cuerpo técnico",
            {
                "fields": ("kinesiologo", "nutricionista"),
                "description": "Slots lean: kinesiólogo y nutricionista (más tipos después).",
            },
        ),
        ("Meta", {"fields": ("fecha_creacion",)}),
    )

    @admin.display(boolean=True, description="Kinesiólogo")
    def has_kinesiologo_display(self, obj: Gym) -> bool:
        return obj.has_kinesiologo

    @admin.display(boolean=True, description="Nutricionista")
    def has_nutricionista_display(self, obj: Gym) -> bool:
        return obj.has_nutricionista


@admin.register(GymFacility)
class GymFacilityAdmin(admin.ModelAdmin):
    list_display = ("nombre", "codigo", "gym", "nivel", "activa")
    list_filter = ("activa", "nivel")
    search_fields = ("nombre", "codigo", "gym__nombre")
    autocomplete_fields = ("gym",)
