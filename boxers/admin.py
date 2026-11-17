from django.contrib import admin

from .models import Boxer


@admin.register(Boxer)
class BoxerAdmin(admin.ModelAdmin):
    list_display = ("nombre", "gym", "activo", "fecha_alta")
    list_filter = ("activo",)
    search_fields = ("nombre", "gym__nombre")
    autocomplete_fields = ("gym",)
    readonly_fields = ("fecha_alta",)
