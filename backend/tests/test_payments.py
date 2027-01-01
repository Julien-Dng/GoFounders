import asyncio
import hashlib
import hmac
import json
import os
import time
from collections import defaultdict, deque
from urllib.parse import parse_qs

import httpx
import pytest

os.environ.setdefault("SUPABASE_URL", "https://test.supabase.co")
os.environ.setdefault("SUPABASE_SERVICE_ROLE_KEY", "service-key")

from fastapi.testclient import TestClient  # noqa: E402

from app.config import Settings, get_settings  # noqa: E402
from app.main import app, get_stripe, get_supabase  # noqa: E402
from app.payments import StripeClient, StripeCustomerMissing, StripeError, WebhookSignatureError, checkout_params, encode_form, verify_webhook  # noqa: E402

AUTH = {"Authorization": "Bearer valid"}
LISTING_ID = "22222222-2222-2222-2222-222222222222"
SECRET = "whsec_test"


class FakeSupabase:
    def __init__(self, role: str = "buyer", customer: str | None = None, owns: bool = True, can_unlock: bool = True, purchased: bool = False) -> None:
        self.purchased = purchased
        self.role = role
        self.customer = customer
        self.owns = owns
        self.can_unlock = can_unlock
        self.purchases: list[dict] = []
        self.extended: list[tuple] = []
        self.ended: list[tuple] = []

    async def get_user_id(self, token: str) -> str | None:
        return "user-1" if token == "valid" else None

    async def get_billing_profile(self, user_id: str) -> dict | None:
        return {"role": self.role, "email": "a@b.fr", "stripe_customer_id": self.customer}

    async def set_stripe_customer(self, user_id: str, customer_id: str) -> None:
        self.customer = customer_id

    async def owns_listing(self, user_id: str, listing_id: str) -> bool:
        return self.owns

    async def can_unlock_listing(self, user_id: str, listing_id: str) -> bool:
        return self.can_unlock

    async def has_purchased(self, user_id: str, products: frozenset[str]) -> bool:
        return self.purchased

    claimed_emails: set = set()
    claimed_cards: set = set()

    async def trial_claimed(self, *, email_hash=None, card_fingerprint=None) -> bool:
        return (email_hash is not None and email_hash in self.claimed_emails) or (card_fingerprint is not None and card_fingerprint in self.claimed_cards)

    async def record_trial_claim(self, *, email_hash, card_fingerprint, subscription_id) -> None:
        self.recorded = (email_hash, card_fingerprint, subscription_id)

    async def apply_purchase(self, **kwargs) -> bool:
        self.purchases.append(kwargs)
        return True

    async def extend_subscription(self, user_id: str, product: str, period_end: str) -> None:
        self.extended.append((user_id, product, period_end))

    async def end_subscription(self, user_id: str, product: str) -> None:
        self.ended.append((user_id, product))


class FakeStripe:
    def __init__(self) -> None:
        self.sessions: list[dict] = []
        self.customers = 0

    async def vat_rate_id(self) -> str:
        return "txr_20"

    async def create_customer(self, user_id: str, email: str | None) -> str:
        self.customers += 1
        return "cus_new"

    async def create_checkout_session(self, params: dict) -> str:
        self.sessions.append(params)
        return "https://checkout.stripe.com/c/pay/cs_test"

    async def create_portal_session(self, customer_id: str, return_url: str) -> str:
        return "https://billing.stripe.com/p/session/test"


@pytest.fixture
def client_for():
    def build(supabase: FakeSupabase, stripe: FakeStripe | None = None) -> TestClient:
        app.dependency_overrides[get_supabase] = lambda: supabase
        app.dependency_overrides[get_stripe] = lambda: stripe or FakeStripe()
        app.dependency_overrides[get_settings] = lambda: Settings(
            supabase_url="https://test.supabase.co",
            supabase_service_role_key="service-key",
            stripe_webhook_secret=SECRET,
            site_url="https://foundeel.com",
        )
        app.state.request_log = defaultdict(deque)
        return TestClient(app)

    yield build
    app.dependency_overrides.clear()


def signed(event: dict, secret: str = SECRET, timestamp: int | None = None) -> tuple[bytes, str]:
    payload = json.dumps(event).encode()
    timestamp = timestamp or int(time.time())
    signature = hmac.new(secret.encode(), f"{timestamp}.".encode() + payload, hashlib.sha256).hexdigest()
    return payload, f"t={timestamp},v1={signature}"


# --- Outils ------------------------------------------------------------------------------------


def test_encode_form_nested():
    pairs = encode_form({"mode": "payment", "line_items": [{"quantity": 1, "price_data": {"unit_amount": 100}}], "x": None})
    assert ("line_items[0][quantity]", "1") in pairs
    assert ("line_items[0][price_data][unit_amount]", "100") in pairs
    assert all(name != "x" for name, _ in pairs)


def test_verify_webhook_accepts_valid_signature():
    payload, header = signed({"type": "ping"})
    verify_webhook(payload, header, SECRET)


@pytest.mark.parametrize(
    "header_builder",
    [
        lambda payload: None,
        lambda payload: "t=1,v1=abc",
        lambda payload: signed({"type": "ping"}, secret="autre")[1],
        lambda payload: signed({"type": "ping"}, timestamp=int(time.time()) - 3600)[1],
    ],
)
def test_verify_webhook_rejects_bad_signatures(header_builder):
    payload, _ = signed({"type": "ping"})
    with pytest.raises(WebhookSignatureError):
        verify_webhook(payload, header_builder(payload), SECRET)


def test_checkout_params_subscription_carries_metadata():
    params = checkout_params("PRO_ACCOUNT", user_id="u", customer_id="cus", vat_rate_id="txr_20", site_url="https://x.fr", listing_id=None, evidence=None)
    assert params["mode"] == "subscription"
    assert params["line_items"][0]["price_data"]["recurring"] == {"interval": "month"}
    assert params["subscription_data"]["metadata"] == {"user_id": "u", "product": "PRO_ACCOUNT"}
    assert params["success_url"].startswith("https://x.fr/paiement/merci?session_id=")
    assert params["success_url"].endswith("&produit=PRO_ACCOUNT")


def test_checkout_params_seller_offer_names_listing():
    params = checkout_params("FEATURE_7D", user_id="u", customer_id="cus", vat_rate_id="txr_20", site_url="https://x.fr", listing_id="abc", evidence=None)
    assert params["success_url"].endswith("&produit=FEATURE_7D&annonce=abc")


# --- Création de session -----------------------------------------------------------------------


def test_checkout_requires_login(client_for):
    assert client_for(FakeSupabase()).post("/api/paiements/session", json={"product": "MA_ACCESS"}).status_code == 401


def test_buyer_gets_checkout_url_and_customer_is_saved(client_for):
    supabase, stripe = FakeSupabase("buyer"), FakeStripe()
    response = client_for(supabase, stripe).post("/api/paiements/session", json={"product": "MA_ACCESS"}, headers=AUTH)
    assert response.status_code == 200
    assert response.json()["url"].startswith("https://checkout.stripe.com/")
    assert supabase.customer == "cus_new"
    session = stripe.sessions[0]
    assert session["metadata"]["product"] == "MA_ACCESS"
    assert session["line_items"][0]["price_data"]["unit_amount"] == 14900


def test_existing_customer_is_reused(client_for):
    stripe = FakeStripe()
    client_for(FakeSupabase("buyer", customer="cus_old"), stripe).post("/api/paiements/session", json={"product": "MA_PLUS"}, headers=AUTH)
    assert stripe.customers == 0
    assert stripe.sessions[0]["customer"] == "cus_old"


class StripeWithoutCustomer(FakeStripe):
    """Compte Stripe qui ne connaît pas le client enregistré (« cus_old », venu d'un autre compte)."""

    async def create_checkout_session(self, params: dict) -> str:
        if params["customer"] == "cus_old":
            raise StripeCustomerMissing("No such customer: 'cus_old'")
        return await super().create_checkout_session(params)

    async def create_portal_session(self, customer_id: str, return_url: str) -> str:
        raise StripeCustomerMissing("No such customer: 'cus_old'")


def test_unknown_customer_is_recreated_once(client_for):
    supabase, stripe = FakeSupabase("buyer", customer="cus_old"), StripeWithoutCustomer()
    response = client_for(supabase, stripe).post("/api/paiements/session", json={"product": "PRO"}, headers=AUTH)
    assert response.status_code == 200
    assert stripe.customers == 1
    assert supabase.customer == "cus_new"
    assert [session["customer"] for session in stripe.sessions] == ["cus_new"]


def test_portal_with_unknown_customer_is_404(client_for):
    response = client_for(FakeSupabase("buyer", customer="cus_old"), StripeWithoutCustomer()).post("/api/paiements/portail", headers=AUTH)
    assert response.status_code == 404


@pytest.mark.parametrize(
    ("status_code", "body", "expected"),
    [
        (400, {"error": {"code": "resource_missing", "param": "customer", "message": "No such customer: 'cus_old'"}}, StripeCustomerMissing),
        (400, {"error": {"code": "resource_missing", "param": "price", "message": "No such price"}}, StripeError),
        (403, {"error": {"message": "permissions"}}, StripeError),
        (502, None, StripeError),
    ],
)
def test_stripe_errors_are_told_apart(status_code, body, expected):
    def handler(_: httpx.Request) -> httpx.Response:
        return httpx.Response(status_code, json=body) if body else httpx.Response(status_code, text="<html>Bad gateway</html>")

    async def run() -> None:
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as http:
            await StripeClient("rk_test_x", http).create_portal_session("cus_old", "https://site.test")

    with pytest.raises(StripeError) as caught:
        asyncio.run(run())
    assert type(caught.value) is expected


def test_wrong_role_is_refused(client_for):
    # Les comptes pro n'achètent ni les dossiers ni l'offre PRO des associés ; les membres, pas les offres pros.
    for role, product in (("pro", "MA_ACCESS"), ("pro", "PRO"), ("seller", "PRO_DIRECTORY")):
        stripe = FakeStripe()
        response = client_for(FakeSupabase(role), stripe).post("/api/paiements/session", json={"product": product}, headers=AUTH)
        assert response.status_code == 403
        assert stripe.sessions == []


def test_premium_and_unknown_offers_are_refused(client_for):
    client = client_for(FakeSupabase("entrepreneur"))
    assert client.post("/api/paiements/session", json={"product": "PREMIUM"}, headers=AUTH).status_code == 400
    assert client.post("/api/paiements/session", json={"product": "GRATUIT"}, headers=AUTH).status_code == 400


def test_listing_offer_requires_own_listing(client_for):
    client = client_for(FakeSupabase("seller", owns=False))
    response = client.post("/api/paiements/session", json={"product": "FEATURE_7D", "listing_id": LISTING_ID}, headers=AUTH)
    assert response.status_code == 404


def test_intro_checkout_for_an_accepted_request(client_for):
    supabase, stripe = FakeSupabase("buyer"), FakeStripe()
    response = client_for(supabase, stripe).post("/api/paiements/session", json={"product": "INTRO", "listing_id": LISTING_ID}, headers=AUTH)
    assert response.status_code == 200
    session = stripe.sessions[0]
    assert session["line_items"][0]["price_data"]["unit_amount"] == 5000
    assert session["metadata"]["listing_id"] == LISTING_ID
    assert session["cancel_url"].endswith(f"/ma/annonce/{LISTING_ID}?paiement=annule")
    assert session["success_url"].endswith(f"/ma/annonce/{LISTING_ID}?paiement=merci")


def test_intro_refused_without_accepted_request(client_for):
    stripe = FakeStripe()
    response = client_for(FakeSupabase("buyer", can_unlock=False), stripe).post("/api/paiements/session", json={"product": "INTRO", "listing_id": LISTING_ID}, headers=AUTH)
    assert response.status_code == 409
    assert stripe.sessions == []


def test_intro_requires_listing_and_member(client_for):
    assert client_for(FakeSupabase("buyer")).post("/api/paiements/session", json={"product": "INTRO"}, headers=AUTH).status_code == 409
    # Un cédant paie aussi les 50 € pour ouvrir le dossier d'une autre entreprise ; un compte pro, non.
    assert client_for(FakeSupabase("seller")).post("/api/paiements/session", json={"product": "INTRO", "listing_id": LISTING_ID}, headers=AUTH).status_code == 200
    assert client_for(FakeSupabase("pro")).post("/api/paiements/session", json={"product": "INTRO", "listing_id": LISTING_ID}, headers=AUTH).status_code == 403


def test_pro_offer_gets_one_month_free_trial(client_for):
    stripe = FakeStripe()
    assert client_for(FakeSupabase("pro"), stripe).post("/api/paiements/session", json={"product": "PRO_DIRECTORY"}, headers=AUTH).status_code == 200
    assert stripe.sessions[0]["subscription_data"]["trial_period_days"] == 30


def test_pro_trial_only_once(client_for):
    stripe = FakeStripe()
    client_for(FakeSupabase("pro", purchased=True), stripe).post("/api/paiements/session", json={"product": "PRO_ACCOUNT"}, headers=AUTH)
    assert "trial_period_days" not in stripe.sessions[0]["subscription_data"]


def test_no_trial_for_other_subscriptions(client_for):
    stripe = FakeStripe()
    client_for(FakeSupabase("entrepreneur"), stripe).post("/api/paiements/session", json={"product": "PRO"}, headers=AUTH)
    assert "trial_period_days" not in stripe.sessions[0]["subscription_data"]


def test_pro_trial_refused_for_an_email_that_already_had_one(client_for):
    # Compte supprimé puis recréé avec la même adresse : pas de second essai.
    from app.payments import email_fingerprint
    supabase, stripe = FakeSupabase("pro"), FakeStripe()
    supabase.claimed_emails = {email_fingerprint("A@B.fr ")}
    client_for(supabase, stripe).post("/api/paiements/session", json={"product": "PRO_DIRECTORY"}, headers=AUTH)
    assert "trial_period_days" not in stripe.sessions[0]["subscription_data"]


class TrialStripe:
    def __init__(self, fingerprint: str | None, trialing: bool = True) -> None:
        self.fingerprint, self.trialing = fingerprint, trialing
        self.ended: list[str] = []

    async def trial_card_fingerprint(self, subscription_id: str):
        return self.fingerprint, self.trialing

    async def end_trial_now(self, subscription_id: str) -> None:
        self.ended.append(subscription_id)


def trial_event() -> dict:
    return {"type": "checkout.session.completed", "data": {"object": {
        "id": "cs_trial", "payment_status": "no_payment_required", "subscription": "sub_1",
        "customer_details": {"email": "avocat@cabinet.fr"},
        "metadata": {"user_id": "user-2", "product": "PRO_DIRECTORY"},
    }}}


def test_trial_with_an_already_used_card_is_charged_now(client_for):
    supabase = FakeSupabase("pro")
    supabase.claimed_cards = {"card_fp"}
    client = client_for(supabase)
    app.state.stripe = TrialStripe("card_fp")
    try:
        assert post_event(client, trial_event()).status_code == 200
        assert app.state.stripe.ended == ["sub_1"]
        assert supabase.purchases[0]["product"] == "PRO_DIRECTORY"
    finally:
        app.state.stripe = None


def test_first_trial_is_recorded(client_for):
    from app.payments import email_fingerprint
    supabase = FakeSupabase("pro")
    client = client_for(supabase)
    app.state.stripe = TrialStripe("card_new")
    try:
        assert post_event(client, trial_event()).status_code == 200
        assert app.state.stripe.ended == []
        assert supabase.recorded == (email_fingerprint("avocat@cabinet.fr"), "card_new", "sub_1")
    finally:
        app.state.stripe = None


def test_verification_requires_evidence(client_for):
    client = client_for(FakeSupabase("seller"))
    response = client.post("/api/paiements/session", json={"product": "VERIFICATION", "listing_id": LISTING_ID, "evidence": "court"}, headers=AUTH)
    assert response.status_code == 422


def test_portal_requires_existing_customer(client_for):
    assert client_for(FakeSupabase("buyer")).post("/api/paiements/portail", headers=AUTH).status_code == 404
    response = client_for(FakeSupabase("buyer", customer="cus_1")).post("/api/paiements/portail", headers=AUTH)
    assert response.status_code == 200
    assert response.json()["url"].startswith("https://billing.stripe.com/")


# --- Webhook ------------------------------------------------------------------------------------


def post_event(client: TestClient, event: dict, secret: str = SECRET):
    payload, header = signed(event, secret)
    return client.post("/api/stripe/webhook", content=payload, headers={"Stripe-Signature": header, "Content-Type": "application/json"})


def test_webhook_rejects_bad_signature(client_for):
    supabase = FakeSupabase()
    response = post_event(client_for(supabase), {"type": "checkout.session.completed"}, secret="autre")
    assert response.status_code == 400
    assert supabase.purchases == []


def test_completed_checkout_applies_purchase(client_for):
    supabase = FakeSupabase()
    event = {
        "type": "checkout.session.completed",
        "data": {"object": {
            "id": "cs_1", "payment_status": "paid", "amount_total": 4900, "subscription": None,
            "metadata": {"user_id": "user-1", "product": "FEATURE_30D", "listing_id": LISTING_ID},
        }},
    }
    assert post_event(client_for(supabase), event).status_code == 200
    purchase = supabase.purchases[0]
    assert purchase["reference"] == "cs_1"
    assert purchase["product"] == "FEATURE_30D"
    assert purchase["listing_id"] == LISTING_ID
    assert purchase["amount_cents"] == 4900


def test_unpaid_checkout_is_ignored(client_for):
    supabase = FakeSupabase()
    event = {"type": "checkout.session.completed", "data": {"object": {"id": "cs_2", "payment_status": "unpaid", "metadata": {"user_id": "u", "product": "PRO"}}}}
    assert post_event(client_for(supabase), event).status_code == 200
    assert supabase.purchases == []


def test_delayed_payment_success_applies_purchase(client_for):
    # Prélèvement SEPA : la session se termine « unpaid », puis Stripe confirme le paiement plus tard.
    supabase = FakeSupabase()
    client = client_for(supabase)
    metadata = {"user_id": "user-1", "product": "MA_ACCESS"}
    completed = {"type": "checkout.session.completed", "data": {"object": {"id": "cs_3", "payment_status": "unpaid", "metadata": metadata}}}
    succeeded = {
        "type": "checkout.session.async_payment_succeeded",
        "data": {"object": {"id": "cs_3", "payment_status": "paid", "amount_total": 14900, "metadata": metadata}},
    }
    assert post_event(client, completed).status_code == 200
    assert supabase.purchases == []
    assert post_event(client, succeeded).status_code == 200
    assert supabase.purchases[0]["reference"] == "cs_3"
    assert supabase.purchases[0]["product"] == "MA_ACCESS"


def test_delayed_payment_failure_grants_nothing(client_for):
    supabase = FakeSupabase()
    event = {"type": "checkout.session.async_payment_failed", "data": {"object": {"id": "cs_4", "metadata": {"user_id": "u", "product": "MA_ACCESS"}}}}
    assert post_event(client_for(supabase), event).status_code == 200
    assert supabase.purchases == []


def test_renewal_extends_subscription(client_for):
    supabase = FakeSupabase()
    event = {
        "type": "invoice.paid",
        "data": {"object": {
            "billing_reason": "subscription_cycle",
            "parent": {"subscription_details": {"metadata": {"user_id": "user-1", "product": "PRO_ACCOUNT"}}},
            "lines": {"data": [{"period": {"end": 1893456000}}]},
        }},
    }
    assert post_event(client_for(supabase), event).status_code == 200
    assert supabase.extended[0][:2] == ("user-1", "PRO_ACCOUNT")
    assert supabase.extended[0][2].startswith("2030-01-01")


def test_first_invoice_is_left_to_checkout(client_for):
    supabase = FakeSupabase()
    event = {"type": "invoice.paid", "data": {"object": {"billing_reason": "subscription_create", "lines": {"data": []}}}}
    assert post_event(client_for(supabase), event).status_code == 200
    assert supabase.extended == []


def test_deleted_subscription_ends_rights(client_for):
    supabase = FakeSupabase()
    event = {"type": "customer.subscription.deleted", "data": {"object": {"metadata": {"user_id": "user-1", "product": "PRO"}}}}
    assert post_event(client_for(supabase), event).status_code == 200
    assert supabase.ended == [("user-1", "PRO")]


def test_stripe_client_sends_a_form_with_the_real_http_client():
    """Sans faux client : httpx doit accepter le corps et l'envoyer encodé en formulaire."""
    seen: dict = {}

    def handler(request: httpx.Request) -> httpx.Response:
        seen["content_type"] = request.headers["content-type"]
        seen["authorization"] = request.headers["authorization"]
        seen["form"] = parse_qs(request.content.decode())
        return httpx.Response(200, json={"id": "cs_1", "url": "https://stripe.test/pay"})

    async def run() -> str:
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as http:
            params = checkout_params(
                "MA_ACCESS", user_id="u1", customer_id="cus_1", vat_rate_id="txr_20", site_url="https://site.test", listing_id=None, evidence=None
            )
            return await StripeClient("sk_test_x", http).create_checkout_session(params)

    assert asyncio.run(run()) == "https://stripe.test/pay"
    assert seen["content_type"] == "application/x-www-form-urlencoded"
    assert seen["authorization"] == "Bearer sk_test_x"
    assert seen["form"]["line_items[0][price_data][unit_amount]"] == ["14900"]
    assert seen["form"]["metadata[product]"] == ["MA_ACCESS"]
    assert seen["form"]["line_items[0][tax_rates][0]"] == ["txr_20"]
    assert seen["form"]["customer_update[address]"] == ["auto"]


# --- TVA ---------------------------------------------------------------------------------------


def test_vat_is_included_in_one_time_and_monthly_prices():
    common = {"user_id": "u", "customer_id": "cus", "vat_rate_id": "txr_20", "site_url": "https://x.fr", "evidence": None}
    once = checkout_params("INTRO", listing_id="abc", **common)
    assert once["line_items"][0]["tax_rates"] == ["txr_20"]
    assert once["line_items"][0]["price_data"]["unit_amount"] == 5000
    monthly = checkout_params("PRO", listing_id=None, **common)
    assert monthly["subscription_data"]["default_tax_rates"] == ["txr_20"]
    assert "tax_rates" not in monthly["line_items"][0]
    for params in (once, monthly):
        assert params["billing_address_collection"] == "required"
        assert params["customer_update"] == {"name": "auto", "address": "auto"}


FRENCH_VAT = {"id": "txr_fr", "percentage": 20.0, "inclusive": True, "country": "FR", "tax_type": "vat"}


@pytest.mark.parametrize(
    ("existing", "expected", "created"),
    [
        ([{**FRENCH_VAT, "id": "txr_10", "percentage": 10.0}, FRENCH_VAT], "txr_fr", 0),
        ([{**FRENCH_VAT, "id": "txr_be", "country": "BE"}], "txr_new", 1),
        ([], "txr_new", 1),
    ],
)
def test_vat_rate_is_reused_or_created_once(existing, expected, created):
    posts: list[dict] = []

    def handler(request: httpx.Request) -> httpx.Response:
        if request.method == "GET":
            assert request.url.params["inclusive"] == "true"
            return httpx.Response(200, json={"data": existing})
        posts.append(parse_qs(request.content.decode()))
        return httpx.Response(200, json={"id": "txr_new"})

    async def run() -> list[str]:
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as http:
            client = StripeClient("rk_test_x", http)
            return [await client.vat_rate_id(), await client.vat_rate_id()]

    assert asyncio.run(run()) == [expected, expected]
    assert len(posts) == created
    if created:
        assert posts[0]["percentage"] == ["20"]
        assert posts[0]["inclusive"] == ["true"]
        assert posts[0]["country"] == ["FR"]


def test_no_payment_without_vat_rate(client_for):
    class StripeWithoutVat(FakeStripe):
        async def vat_rate_id(self) -> str:
            raise StripeError("Stripe tax_rates (403) : permissions")

    stripe = StripeWithoutVat()
    response = client_for(FakeSupabase("buyer"), stripe).post("/api/paiements/session", json={"product": "PRO"}, headers=AUTH)
    assert response.status_code == 502
    assert stripe.sessions == []


@pytest.mark.parametrize(("key", "mode"), [("rk_live_x", "reel"), ("rk_test_x", "test")])
def test_health_tells_live_from_test_without_the_key(monkeypatch, key, mode):
    monkeypatch.setattr(app.state, "ma_ai", None, raising=False)
    monkeypatch.setattr(app.state, "stripe", StripeClient(key, None), raising=False)
    answer = TestClient(app).get("/health")
    assert answer.json() == {"status": "ok", "ia": False, "paiements": True, "mode_paiements": mode}
    assert key not in answer.text
