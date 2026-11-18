"""allauth adapters for manager accounts."""

from allauth.account.adapter import DefaultAccountAdapter
from allauth.socialaccount.adapter import DefaultSocialAccountAdapter


class AccountAdapter(DefaultAccountAdapter):
    """Customize account flows (redirects, username from email)."""

    def get_login_redirect_url(self, request):
        # Managers without a gym are guided to create their first gym.
        return "/after-login/"

    def get_logout_redirect_url(self, request):
        return "/"

    def get_signup_redirect_url(self, request):
        return "/after-login/"


class SocialAccountAdapter(DefaultSocialAccountAdapter):
    """Google signup still requires manager profile fields via social form."""

    def is_auto_signup_allowed(self, request, sociallogin):
        # Force the social signup form so country + terms are collected.
        return False

    def populate_user(self, request, sociallogin, data):
        user = super().populate_user(request, sociallogin, data)
        name = (data.get("name") or "").strip()
        if name and not user.display_name:
            user.display_name = name[:100]
        return user
