"""URL routes for Chauch economy and sponsorships."""

from django.urls import path

from . import views

app_name = "economy"

urlpatterns = [
    path("economy/", views.economy_dashboard, name="dashboard"),
    path("economy/gyms/<int:gym_id>/", views.gym_economy, name="gym"),
    path(
        "economy/offers/<int:offer_id>/accept/",
        views.offer_accept,
        name="offer_accept",
    ),
    path(
        "economy/offers/<int:offer_id>/decline/",
        views.offer_decline,
        name="offer_decline",
    ),
    path(
        "economy/gyms/<int:gym_id>/refresh-offers/",
        views.refresh_offers,
        name="refresh_offers",
    ),
]
