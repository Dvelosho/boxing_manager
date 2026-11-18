"""URL routes for gym create / detail / stub actions."""

from django.urls import path

from . import views

app_name = "gyms"

urlpatterns = [
    path("gyms/create/", views.gym_create, name="create"),
    path("gyms/<int:pk>/", views.gym_detail, name="detail"),
    path("gyms/<int:pk>/train/", views.gym_train, name="train"),
    path("gyms/<int:pk>/buy-upgrade/", views.gym_buy_upgrade, name="buy_upgrade"),
    path("after-login/", views.gym_gate, name="after_login"),
]
