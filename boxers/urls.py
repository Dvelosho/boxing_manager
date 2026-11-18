"""URL routes for boxer create / summary / detail."""

from django.urls import path

from . import views

app_name = "boxers"

urlpatterns = [
    path("gyms/<int:gym_id>/boxers/create/", views.boxer_create, name="create"),
    path("boxers/<int:pk>/created/", views.boxer_created, name="created"),
    path("boxers/<int:pk>/", views.boxer_detail, name="detail"),
]
