import threading
import time
from typing import Any

import jwt
from django.conf import settings
from jwt import PyJWKClient
from rest_framework import authentication, exceptions

from .models import Profile, UserRole

_jwk_lock = threading.Lock()
_jwk_clients: dict[str, PyJWKClient] = {}

_CACHE_TTL = 30.0
_user_lock = threading.Lock()
_user_cache: dict[str, tuple[float, "AuthenticatedErpUser"]] = {}


class AuthenticatedErpUser:
    """Lightweight DRF user backed by Supabase Auth UUID and public.profiles."""

    def __init__(self, profile: Profile, roles: list[str], claims: dict[str, Any]):
        self.id = str(profile.id)
        self.pk = self.id
        self.email = profile.email
        self.full_name = profile.full_name
        self.profile = profile
        self.roles = roles
        self.claims = claims
        self.is_active = profile.is_active
        self.is_authenticated = True
        self.is_staff = "super_admin" in roles or "admin" in roles
        self.is_superuser = "super_admin" in roles

    def has_role(self, slug: str) -> bool:
        return slug in self.roles

    def __str__(self) -> str:
        return self.email


def _get_jwk_client(jwks_url: str, force_refresh: bool = False) -> PyJWKClient:
    with _jwk_lock:
        client = None if force_refresh else _jwk_clients.get(jwks_url)
        if client is None:
            client = PyJWKClient(jwks_url, cache_keys=True, timeout=10)
            _jwk_clients[jwks_url] = client
        return client


class SupabaseJWTAuthentication(authentication.BaseAuthentication):
    """Verify Supabase Auth Bearer JWTs against the project's JWKS endpoint."""

    def authenticate(self, request):
        auth_header = request.META.get("HTTP_AUTHORIZATION", "")
        if not auth_header.startswith("Bearer "):
            return None

        token = auth_header.split(" ", 1)[1].strip()
        if not token:
            return None

        supabase_url = settings.SUPABASE_URL
        if not supabase_url:
            raise exceptions.AuthenticationFailed("SUPABASE_URL is not configured on backend.")

        jwks_url = f"{supabase_url}/auth/v1/.well-known/jwks.json"
        try:
            jwk_client = _get_jwk_client(jwks_url)
            try:
                signing_key = jwk_client.get_signing_key_from_jwt(token)
            except jwt.exceptions.PyJWKClientError:
                jwk_client = _get_jwk_client(jwks_url, force_refresh=True)
                signing_key = jwk_client.get_signing_key_from_jwt(token)

            claims = jwt.decode(
                token,
                signing_key.key,
                algorithms=["ES256", "RS256", "EdDSA"],
                audience=settings.SUPABASE_JWT_AUDIENCE,
                issuer=f"{supabase_url}/auth/v1",
                leeway=10,
            )
        except jwt.ExpiredSignatureError:
            raise exceptions.AuthenticationFailed("Supabase access token expired.")
        except Exception as exc:
            raise exceptions.AuthenticationFailed(f"Invalid Supabase token: {exc}")

        if claims.get("is_anonymous") is True:
            raise exceptions.AuthenticationFailed("Anonymous sessions are not permitted.")

        sub = str(claims.get("sub") or "").strip()
        if not sub:
            raise exceptions.AuthenticationFailed("Token missing subject claim.")

        now = time.monotonic()
        with _user_lock:
            cached = _user_cache.get(sub)
            if cached and cached[0] > now:
                return (cached[1], token)

        try:
            profile = Profile.objects.get(id=sub)
        except Profile.DoesNotExist:
            raise exceptions.AuthenticationFailed("No ERP profile found for this user.")

        if not profile.is_active:
            raise exceptions.AuthenticationFailed("Account is pending Super Admin activation.")

        role_slugs = list(
            UserRole.objects.filter(user_id=profile.id)
            .select_related("role")
            .values_list("role__slug", flat=True)
        )
        erp_user = AuthenticatedErpUser(profile=profile, roles=role_slugs, claims=claims)

        with _user_lock:
            _user_cache[sub] = (now + _CACHE_TTL, erp_user)

        return (erp_user, token)
