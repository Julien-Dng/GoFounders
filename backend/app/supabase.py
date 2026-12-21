"""Accès Supabase côté serveur : vérification du jeton utilisateur et lecture du contexte."""

from datetime import UTC, datetime, timedelta
from typing import Any

import logging

import httpx

from .models import UserContext

logger = logging.getLogger(__name__)


class SupabaseError(Exception):
    pass


class SupabaseClient:
    def __init__(self, url: str, service_role_key: str, http: httpx.AsyncClient) -> None:
        self._url = url.rstrip("/")
        self._key = service_role_key
        self._http = http

    async def get_user_id(self, access_token: str) -> str | None:
        """Renvoie l'id de l'utilisateur si le jeton Supabase est valide, sinon None."""
        response = await self._http.get(
            f"{self._url}/auth/v1/user",
            headers={"apikey": self._key, "Authorization": f"Bearer {access_token}"},
        )
        if response.status_code != 200:
            logger.warning("Jeton refusé par Supabase (%s) : %s", response.status_code, response.text[:200])
            return None
        user_id = response.json().get("id")
        return user_id if isinstance(user_id, str) else None

    def _service_headers(self) -> dict[str, str]:
        # Ancienne clé service_role (JWT « eyJ… ») : aussi en Bearer. Nouvelle clé « sb_secret_… » :
        # uniquement dans apikey, Supabase refuse une clé qui n'est pas un JWT dans Authorization.
        headers = {"apikey": self._key}
        if self._key.startswith("eyJ"):
            headers["Authorization"] = f"Bearer {self._key}"
        return headers

    async def _select(self, table: str, params: dict[str, str]) -> list[dict[str, Any]]:
        response = await self._http.get(
            f"{self._url}/rest/v1/{table}",
            params=params,
            headers=self._service_headers(),
        )
        if response.status_code != 200:
            raise SupabaseError(f"Lecture {table} impossible ({response.status_code}) : {response.text[:300]}")
        rows = response.json()
        return rows if isinstance(rows, list) else []

    async def get_role(self, user_id: str) -> str | None:
        rows = await self._select("profiles", {"id": f"eq.{user_id}", "select": "role"})
        role = rows[0].get("role") if rows else None
        return role if isinstance(role, str) else None

    async def has_active_ma_access(self, user_id: str) -> bool:
        """Même règle que l'appli : fonction Supabase has_active_ma_access (accès repreneur non expiré)."""
        response = await self._http.post(
            f"{self._url}/rest/v1/rpc/has_active_ma_access",
            json={"target_user": user_id},
            headers=self._service_headers(),
        )
        if response.status_code != 200:
            raise SupabaseError(f"has_active_ma_access impossible ({response.status_code}) : {response.text[:300]}")
        return response.json() is True

    async def consume_ai_analysis(self, user_id: str, free_limit: int) -> bool:
        """Ancien quota mensuel d'analyses (plus utilisé : l'analyse est partagée par annonce, voir get_listing_analysis)."""
        response = await self._http.post(
            f"{self._url}/rest/v1/rpc/consume_ai_analysis",
            json={"target_user": user_id, "free_limit": free_limit},
            headers=self._service_headers(),
        )
        if response.status_code != 200:
            raise SupabaseError(f"consume_ai_analysis impossible ({response.status_code}) : {response.text[:300]}")
        return response.json() is True

    async def load_listing_for_analysis(self, listing_id: str) -> dict[str, Any] | None:
        """Dossier d'une annonce relue (pas un brouillon), sans owner_id ni contact_info (jamais transmis au modèle).
        Un repreneur qui a payé garde son dossier quel que soit le statut de l'annonce (retirée, vendue…)."""
        rows = await self._select(
            "ma_listings",
            {
                "id": f"eq.{listing_id}",
                "status": "neq.draft",
                "select": "id,sector,region,type,revenue,margin,age,price_min,price_max,public_summary,sale_reason,confidential_description,"
                "revenue_year,revenue_history,team_size,owner_hours_per_week,monthly_visitors,acquisition_channels,included_assets,growth_notes,"
                "activity_kind,sector_metrics",
            },
        )
        return rows[0] if rows else None

    # IA de la reprise (2026-12-22-ia-analyse-partagee.sql) -----------------------------------------------
    async def get_listing_analysis(self, listing_id: str) -> dict[str, Any] | None:
        rows = await self._select(
            "ma_listing_analyses", {"listing_id": f"eq.{listing_id}", "select": "input_hash,analysis,metrics,generated_at"}
        )
        return rows[0] if rows else None

    async def save_listing_analysis(self, listing_id: str, input_hash: str, analysis: dict[str, Any], metrics: dict[str, Any], generated_at: str) -> None:
        response = await self._http.post(
            f"{self._url}/rest/v1/ma_listing_analyses",
            params={"on_conflict": "listing_id"},
            json={"listing_id": listing_id, "input_hash": input_hash, "analysis": analysis, "metrics": metrics, "generated_at": generated_at},
            headers={**self._service_headers(), "Prefer": "resolution=merge-duplicates,return=minimal"},
        )
        if response.status_code not in (200, 201, 204):
            raise SupabaseError(f"Enregistrement de l'analyse impossible ({response.status_code}) : {response.text[:300]}")

    async def consume_listing_ai_use(self, listing_id: str, user_id: str, limit: int) -> int | None:
        """Générations utilisées après celle-ci ; -1 si la limite est atteinte ; None si l'annonce n'est pas au membre."""
        try:
            used = await self._rpc("consume_listing_ai_use", {"p_listing": listing_id, "p_user": user_id, "p_limit": limit})
        except SupabaseError as error:
            if "ANNONCE_INTROUVABLE" in str(error):
                return None
            raise
        return int(used)

    async def refund_listing_ai_use(self, listing_id: str) -> None:
        await self._rpc("refund_listing_ai_use", {"p_listing": listing_id})

    async def flag_listing_for_ai(self, listing_id: str, reason: str) -> None:
        """Signalement montré aux admins pendant la relecture (2026-12-22b-ia-protections.sql)."""
        await self._rpc("flag_listing_for_ai", {"p_listing": listing_id, "p_reason": reason[:300]})

    async def consume_ai_budget(self, kind: str, limit: int) -> bool:
        return bool(await self._rpc("consume_ai_budget", {"p_kind": kind, "p_limit": limit}))

    async def load_user_context(self, user_id: str) -> UserContext | None:
        profiles = await self._select("profiles", {"id": f"eq.{user_id}", "select": "*"})
        if not profiles:
            return None
        profile = profiles[0]
        role = profile.get("role", "")

        week_ago = (datetime.now(UTC) - timedelta(days=7)).isoformat()
        conversations = await self._select(
            "conversations",
            {"or": f"(participant_a.eq.{user_id},participant_b.eq.{user_id})", "select": "id,created_at"},
        )
        project = None
        if role == "entrepreneur":
            projects = await self._select(
                "projects", {"owner_id": f"eq.{user_id}", "is_active": "eq.true", "select": "*", "limit": "1"}
            )
            project = projects[0] if projects else None

        # Profils proposés par la recherche : talents pour un porteur de projet, projets pour un talent.
        if role == "entrepreneur":
            pool = len(await self._select("profiles", {"role": "eq.talent", "select": "id"}))
        elif role == "talent":
            pool = len(await self._select("projects", {"is_active": "eq.true", "select": "id"}))
        else:
            pool = len(await self._select("ma_listings", {"status": "eq.active", "select": "id"}))

        own_listings = 0
        if role == "seller":
            own_listings = len(await self._select("ma_listings", {"owner_id": f"eq.{user_id}", "select": "id"}))

        return UserContext.from_rows(
            profile=profile,
            project=project,
            conversation_count=len(conversations),
            new_conversations_this_week=sum(1 for c in conversations if (c.get("created_at") or "") >= week_ago),
            marketplace_pool=pool,
            own_listings=own_listings,
        )

    async def _rpc(self, name: str, payload: dict[str, Any]) -> Any:
        response = await self._http.post(
            f"{self._url}/rest/v1/rpc/{name}",
            json=payload,
            headers=self._service_headers(),
        )
        if response.status_code not in (200, 204):
            raise SupabaseError(f"{name} impossible ({response.status_code}) : {response.text[:300]}")
        return response.json() if response.content else None

    async def get_billing_profile(self, user_id: str) -> dict[str, Any] | None:
        """Rôle, e-mail et client Stripe du membre (lecture serveur uniquement)."""
        rows = await self._select("profiles", {"id": f"eq.{user_id}", "select": "role,email,stripe_customer_id"})
        return rows[0] if rows else None

    async def set_stripe_customer(self, user_id: str, customer_id: str) -> None:
        response = await self._http.patch(
            f"{self._url}/rest/v1/profiles",
            params={"id": f"eq.{user_id}"},
            json={"stripe_customer_id": customer_id},
            headers=self._service_headers(),
        )
        if response.status_code not in (200, 204):
            raise SupabaseError(f"Enregistrement du client Stripe impossible ({response.status_code}) : {response.text[:300]}")

    async def has_approved_listing_access(self, listing_id: str, user_id: str) -> bool:
        """Demande d'accès au dossier acceptée par le cédant (2026-10-28-lancement.sql)."""
        return bool(await self._rpc("has_approved_listing_access", {"p_listing": listing_id, "p_user": user_id}))

    # File d'e-mails (email_outbox) -------------------------------------------------------------------
    async def list_pending_emails(self, limit: int) -> list[dict[str, Any]]:
        return await self._select(
            "email_outbox",
            {"sent_at": "is.null", "attempts": "lt.5", "order": "created_at.asc", "limit": str(limit),
             "select": "id,user_id,template,payload,attempts"},
        )

    async def get_email_recipient(self, user_id: str) -> dict[str, Any] | None:
        rows = await self._select("profiles", {"id": f"eq.{user_id}", "select": "email,display_name"})
        return rows[0] if rows else None

    async def _patch_outbox(self, email_id: str, values: dict[str, Any]) -> None:
        response = await self._http.patch(
            f"{self._url}/rest/v1/email_outbox",
            params={"id": f"eq.{email_id}"},
            json=values,
            headers=self._service_headers(),
        )
        if response.status_code not in (200, 204):
            raise SupabaseError(f"Mise à jour de la file d'e-mails impossible ({response.status_code}) : {response.text[:300]}")

    async def mark_email_sent(self, email_id: str) -> None:
        await self._patch_outbox(email_id, {"sent_at": datetime.now(UTC).isoformat(), "last_error": None})

    async def mark_email_failed(self, email_id: str, attempts: int, error: str) -> None:
        await self._patch_outbox(email_id, {"attempts": attempts, "last_error": error})

    async def has_purchased(self, user_id: str, products: frozenset[str]) -> bool:
        """Le membre a-t-il déjà souscrit l'une de ces offres (pour n'accorder l'essai gratuit qu'une fois) ?"""
        rows = await self._select(
            "payments",
            {"user_id": f"eq.{user_id}", "product": f"in.({','.join(sorted(products))})", "select": "id", "limit": "1"},
        )
        return bool(rows)

    async def trial_claimed(self, *, email_hash: str | None = None, card_fingerprint: str | None = None) -> bool:
        """Un essai gratuit pro a-t-il déjà été accordé à cette adresse e-mail ou à cette carte ?"""
        for column, value in (("email_hash", email_hash), ("card_fingerprint", card_fingerprint)):
            if value and await self._select("pro_trial_claims", {column: f"eq.{value}", "select": "id", "limit": "1"}):
                return True
        return False

    async def record_trial_claim(self, *, email_hash: str | None, card_fingerprint: str | None, subscription_id: str) -> None:
        response = await self._http.post(
            f"{self._url}/rest/v1/pro_trial_claims",
            json={"email_hash": email_hash, "card_fingerprint": card_fingerprint, "stripe_subscription_id": subscription_id},
            headers={**self._service_headers(), "Prefer": "return=minimal"},
        )
        if response.status_code >= 300:
            raise SupabaseError(f"Essai non enregistré ({response.status_code})")

    async def can_unlock_listing(self, user_id: str, listing_id: str) -> bool:
        """Annonce publiée, engagement de confidentialité accepté et dossier pas encore débloqué (avant de faire payer
        la mise en relation). Brouillon, annonce à corriger, refusée, retirée ou vendue : aucun nouveau paiement.
        Dossier renforcé : accord du cédant exigé, vérifié par la fonction SQL can_unlock_listing
        (2026-12-20-dossiers-renforces-delais-credit.sql) ; sans elle (migration pas encore passée), règle d'avant."""
        response = await self._http.post(
            f"{self._url}/rest/v1/rpc/can_unlock_listing",
            json={"p_user": user_id, "p_listing": listing_id},
            headers=self._service_headers(),
        )
        if response.status_code == 200:
            return response.json() is True
        if response.status_code != 404:
            raise SupabaseError(f"can_unlock_listing impossible ({response.status_code}) : {response.text[:300]}")
        published = await self._select(
            "ma_listings",
            {"id": f"eq.{listing_id}", "status": "eq.active", "reviewed_at": "not.is.null", "select": "id"},
        )
        if not published:
            return False
        rows = await self._select(
            "ma_access_requests",
            {
                "listing_id": f"eq.{listing_id}",
                "buyer_id": f"eq.{user_id}",
                "status": "in.(pending,approved)",
                "contact_unlocked_at": "is.null",
                "select": "id",
            },
        )
        return bool(rows)

    async def owns_listing(self, user_id: str, listing_id: str) -> bool:
        rows = await self._select("ma_listings", {"id": f"eq.{listing_id}", "owner_id": f"eq.{user_id}", "select": "id"})
        return bool(rows)

    async def apply_purchase(
        self,
        *,
        user_id: str,
        product: str,
        listing_id: str | None,
        evidence: str | None,
        period_end: str | None,
        reference: str,
        amount_cents: int | None,
        subscription_id: str | None,
    ) -> bool:
        """Accorde les droits d'un paiement confirmé (idempotent côté Supabase) ; False si déjà appliqué."""
        result = await self._rpc(
            "apply_purchase",
            {
                "p_user": user_id,
                "p_product": product,
                "p_listing": listing_id,
                "p_evidence": evidence,
                "p_period_end": period_end,
                "p_reference": reference,
                "p_amount_cents": amount_cents,
                "p_subscription": subscription_id,
            },
        )
        return result is True

    async def extend_subscription(self, user_id: str, product: str, period_end: str) -> None:
        await self._rpc("extend_subscription", {"p_user": user_id, "p_product": product, "p_period_end": period_end})

    async def end_subscription(self, user_id: str, product: str) -> None:
        await self._rpc("end_subscription", {"p_user": user_id, "p_product": product})
