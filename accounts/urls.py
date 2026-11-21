"""URL routes for manager home, terms, and dashboard."""

from django.urls import path

from . import api, views

app_name = "accounts"

urlpatterns = [
    path("", views.home, name="home"),
    path("terms/", views.terms, name="terms"),
    path("dashboard/", views.dashboard, name="dashboard"),
    path("api/dashboard/", api.api_dashboard, name="api_dashboard"),
]
