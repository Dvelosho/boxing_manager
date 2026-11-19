"""URL configuration for boxing_manager project."""

from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path

urlpatterns = [
    path("admin/", admin.site.urls),
    path("accounts/", include("allauth.urls")),
    path("", include("matches.urls")),
    path("", include("economy.urls")),
    path("", include("training.urls")),
    path("", include("boxers.urls")),
    path("", include("gyms.urls")),
    path("", include("accounts.urls")),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
