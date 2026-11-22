"""URL routes for boxer create / summary / detail / delete."""

from django.urls import path

from . import api, views

app_name = "boxers"

urlpatterns = [
    path("gyms/<int:gym_id>/boxers/create/", views.boxer_create, name="create"),
    path("boxers/<int:pk>/created/", views.boxer_created, name="created"),
    path("boxers/<int:pk>/eliminar/", views.boxer_delete, name="delete"),
    path("api/boxers/random-name/", views.api_random_name, name="api_random_name"),
    path("api/boxers/<int:pk>/", api.api_boxer_profile, name="api_profile"),
    path("boxers/<int:pk>/", views.boxer_detail, name="detail"),
]
