"""URL routes for match schedule / detail / live fight."""

from django.urls import path

from . import api, views

app_name = "matches"

urlpatterns = [
    path("matches/", views.match_list, name="list"),
    path("matches/schedule/", views.match_schedule, name="schedule"),
    path("matches/<int:pk>/", views.match_detail, name="detail"),
    path("matches/<int:pk>/delete/", views.match_delete, name="delete"),
    path("matches/<int:pk>/simulate/", views.match_simulate, name="simulate"),
    path("matches/<int:pk>/live/", views.match_live, name="live"),
    path("matches/<int:pk>/precombat/", views.match_precombat, name="precombat"),
    path(
        "api/matches/<int:pk>/precombat/",
        api.api_precombat,
        name="api_precombat",
    ),
]
