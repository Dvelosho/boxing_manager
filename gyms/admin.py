from django.contrib import admin

from .models import Gym


@admin.register(Gym)
class GymAdmin(admin.ModelAdmin):
    list_display = ("nombre", "manager", "ubicacion", "nivel", "recursos", "fecha_creacion")
    list_filter = ("nivel",)
    search_fields = ("nombre", "ubicacion", "manager__username", "manager__display_name")
    autocomplete_fields = ("manager",)
    readonly_fields = ("fecha_creacion",)
