"""URL routes for training planner."""

from django.urls import path

from . import views

app_name = "training"

urlpatterns = [
    path(
        "boxers/<int:boxer_id>/training/",
        views.weekly_planner,
        name="weekly",
    ),
    path(
        "boxers/<int:boxer_id>/training/sessions/add/",
        views.session_add,
        name="session_add",
    ),
    path(
        "boxers/<int:boxer_id>/training/sessions/drop/",
        views.session_drop,
        name="session_drop",
    ),
    path(
        "boxers/<int:boxer_id>/training/sessions/<int:session_id>/delete/",
        views.session_delete,
        name="session_delete",
    ),
    path(
        "gyms/<int:gym_id>/training/",
        views.gym_training_hub,
        name="gym_hub",
    ),
]
