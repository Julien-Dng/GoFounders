"""API Foundeel : assistant IA contextuel (/coaching-ia), avec OpenAI ou Claude.

Lancement local : uvicorn app.main:app --reload --port 8000
"""

import json
import logging
import time
from collections import defaultdict, deque
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from datetime import UTC, datetime
from typing import Annotated
from uuid import UUID

import anthropic
import httpx
import openai
from fastapi import Depends, FastAPI, Header, HTTPException, Request, status
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from .assistant import Assistant, AssistantUnavailable, LlmBackend
from .config import Settings, get_settings
from .llm_anthropic import AnthropicBackend
from .llm_openai import OpenAIBackend
from .ma_ai import (
    AnalysisResponse,
    DraftRequest,
    DraftResponse,
    ImproveRequest,
    ImproveResponse,
    ListingAnalysis,
    MaAi,
    MaAiUnusable,
    analysis_input_hash,
    compute_metrics,
    listing_injection,
    unsafe_analysis,
)
from .models import ChatRequest, ChatResponse, ContextItem, ContextResponse, UserContext
from .payments import OFFERS, PRO_TRIAL_DAYS, PRO_TRIAL_PRODUCTS, email_fingerprint, StripeClient, StripeCustomerMissing, StripeError, WebhookSignatureError, checkout_params, verify_webhook
from .supabase import SupabaseClient, SupabaseError

logger = logging.getLogger(__name__)

PAID_PLANS = {"PRO", "PREMIUM"}
HISTORY_LIMIT = 20


AI_NOT_CONFIGURED = "L'assistant IA n'est pas encore activé"


def build_backend(settings: Settings) -> LlmBackend | None:
    if not settings.openai_api_key and not settings.anthropic_api_key:
        logger.warning("Aucune clé d'IA : les routes d'IA répondent 503, le reste du back fonctionne")
        return None
    if settings.ai_provider == "openai":
        return OpenAIBackend(openai.AsyncOpenAI(api_key=settings.openai_api_key), settings.openai_model)
    return AnthropicBackend(
        anthropic.AsyncAnthropic(api_key=settings.anthropic_api_key), settings.claude_model, settings.claude_effort
    )


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    settings = get_settings()
    async with httpx.AsyncClient(timeout=10.0) as http:
        app.state.supabase = SupabaseClient(settings.supabase_url, settings.supabase_service_role_key, http)
        backend = build_backend(settings)
        app.state.assistant = Assistant(backend) if backend else None
        app.state.ma_ai = MaAi(backend) if backend else None
        app.state.request_log = defaultdict(deque)
        app.state.stripe = StripeClient(settings.stripe_secret_key, http) if settings.stripe_secret_key else None
        yield


app = FastAPI(title="Foundeel API", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=get_settings().origins,
    allow_methods=["GET", "POST"],
    allow_headers=["Authorization", "Content-Type"],
)


def get_supabase(request: Request) -> SupabaseClient:
    return request.app.state.supabase


def get_assistant(request: Request) -> Assistant:
    assistant = request.app.state.assistant
    if assistant is None:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, AI_NOT_CONFIGURED)
    return assistant


def get_ma_ai(request: Request) -> MaAi:
    ma_ai = request.app.state.ma_ai
    if ma_ai is None:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, AI_NOT_CONFIGURED)
    return ma_ai


async def get_user_id(
    supabase: Annotated[SupabaseClient, Depends(get_supabase)],
    authorization: Annotated[str | None, Header()] = None,
) -> str:
    """Utilisateur Supabase connecté (sans condition de plan)."""
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Connexion requise")

    user_id = await supabase.get_user_id(authorization[7:])
    if user_id is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Session invalide ou expirée")
    return user_id


def enforce_rate_limit(request: Request, key: str, limit: int) -> None:
    """Fenêtre glissante d'une heure, en mémoire (un seul processus) : limite le coût par utilisateur."""
    now = time.monotonic()
    log: deque[float] = request.app.state.request_log[key]
    while log and now - log[0] > 3600:
        log.popleft()
    if len(log) >= limit:
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, "Trop de demandes en peu de temps, réessayez plus tard")
    log.append(now)


async def get_current_context(
    supabase: Annotated[SupabaseClient, Depends(get_supabase)],
    authorization: Annotated[str | None, Header()] = None,
) -> tuple[str, UserContext]:
    """Utilisateur Supabase connecté, abonné PRO ou PREMIUM (vérifié ici, pas seulement côté Angular)."""
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Connexion requise")

    user_id = await supabase.get_user_id(authorization[7:])
    if user_id is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Session invalide ou expirée")

    try:
        context = await supabase.load_user_context(user_id)
    except SupabaseError as error:
        logger.error("Contexte utilisateur illisible : %s", error)
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, "Données du profil indisponibles") from error

    if context is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Profil introuvable")
    if context.plan not in PAID_PLANS:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "L'assistant IA est réservé aux plans PRO et PREMIUM")
    return user_id, context


CurrentContext = Annotated[tuple[str, UserContext], Depends(get_current_context)]


@app.get("/health")
async def health(request: Request) -> dict[str, str | bool]:
    """Le service tourne ; dit aussi si l'IA et les paiements ont leur clé (jamais la clé elle-même)."""
    state = request.app.state
    answer: dict[str, str | bool] = {"status": "ok", "ia": state.ma_ai is not None, "paiements": state.stripe is not None}
    if state.stripe is not None:
        answer["mode_paiements"] = "reel" if state.stripe.live else "test"
    return answer


@app.get("/api/coaching-ia/contexte", response_model=ContextResponse)
async def coaching_context(current: CurrentContext) -> ContextResponse:
    """Ce que l'assistant sait de l'utilisateur, affiché dans le panneau de gauche."""
    _, context = current
    profile = [
        ContextItem(label="Rôle", value=context.role_label),
        ContextItem(label="Plan", value=context.plan),
        ContextItem(label="Localisation", value=context.location or "Non renseignée"),
        ContextItem(label="Profil complété", value=f"{context.profile_complete} %"),
    ]
    pool_label = {
        "entrepreneur": "Talents inscrits",
        "talent": "Projets actifs",
        "buyer": "Annonces M&A actives",
        "seller": "Annonces M&A actives",
    }[context.role]
    activity = [
        ContextItem(label="Conversations", value=str(context.conversation_count)),
        ContextItem(label="Nouvelles cette semaine", value=str(context.new_conversations_this_week)),
        ContextItem(label=pool_label, value=str(context.marketplace_pool)),
    ]
    if context.role == "seller":
        activity.append(ContextItem(label="Mes annonces", value=str(context.own_listings)))

    questions = ["Que dois-je compléter en priorité dans mon profil ?"]
    if context.role in ("entrepreneur", "talent"):
        questions += [
            "Comment rédiger un premier message qui obtient une réponse ?",
            "Quels profils devrais-je contacter en priorité ?",
        ]
    elif context.role == "buyer":
        questions += ["Comment évaluer une annonce M&A avant de contacter le vendeur ?"]
    else:
        questions += ["Comment rendre mon annonce de cession plus attractive ?"]
    return ContextResponse(profile=profile, activity=activity, suggested_questions=questions)


@app.post("/api/coaching-ia/messages", response_model=ChatResponse)
async def coaching_message(
    payload: ChatRequest,
    current: CurrentContext,
    request: Request,
    assistant: Annotated[Assistant, Depends(get_assistant)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> ChatResponse:
    user_id, context = current

    enforce_rate_limit(request, user_id, settings.max_requests_per_hour)

    history = payload.messages[-HISTORY_LIMIT:]
    if history[0].role != "user":
        history = history[1:]

    try:
        return await assistant.reply(context, history)
    except AssistantUnavailable as error:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Assistant momentanément indisponible") from error


# --- Outils IA de la marketplace M&A (refonte « reprise ») -------------------------------------------

MA_AI_REQUESTS_PER_HOUR = 10
# Générations de l'IA pour le cédant, par annonce (préparation et améliorations comprises).
LISTING_AI_LIMIT = 5
DAILY_LIMIT_REACHED = "L'IA a atteint sa limite du jour. Réessayez demain"
# Dossier ou réponse suspects (consigne glissée pour l'IA) : message neutre, annonce signalée aux admins.
ANALYSIS_WITHHELD = "L'analyse n'est pas disponible pour ce dossier pour le moment. Notre équipe vérifie l'annonce"


async def flag_listing(supabase: SupabaseClient, listing_id: str, reason: str) -> None:
    logger.warning("Analyse IA retenue pour l'annonce %s : %s", listing_id, reason)
    try:
        await supabase.flag_listing_for_ai(listing_id, reason)
    except SupabaseError as error:
        logger.error("Signalement impossible : %s", error)


async def use_listing_generation(supabase: SupabaseClient, settings: Settings, listing_id: str, user_id: str) -> int:
    """Décompte une génération sur l'annonce du membre ; renvoie le nombre restant après celle-ci."""
    try:
        if not await supabase.consume_ai_budget("listing", settings.ai_daily_listing_calls):
            raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, DAILY_LIMIT_REACHED)
        used = await supabase.consume_listing_ai_use(listing_id, user_id, LISTING_AI_LIMIT)
    except SupabaseError as error:
        logger.error("Décompte IA illisible : %s", error)
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, "Données de l'annonce indisponibles") from error
    if used is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Annonce introuvable")
    if used < 0:
        raise HTTPException(
            status.HTTP_429_TOO_MANY_REQUESTS,
            f"Vous avez utilisé les {LISTING_AI_LIMIT} générations de l'IA prévues pour cette annonce",
        )
    return LISTING_AI_LIMIT - used


async def give_back_generation(supabase: SupabaseClient, listing_id: str) -> None:
    try:
        await supabase.refund_listing_ai_use(listing_id)
    except SupabaseError as error:
        logger.warning("Génération non rendue : %s", error)


@app.post("/api/ma/annonces/{listing_id}/brouillon", response_model=DraftResponse)
async def ma_listing_draft(
    listing_id: UUID,
    payload: DraftRequest,
    request: Request,
    user_id: Annotated[str, Depends(get_user_id)],
    supabase: Annotated[SupabaseClient, Depends(get_supabase)],
    ma_ai: Annotated[MaAi, Depends(get_ma_ai)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> DraftResponse:
    """Cédant qui prépare son annonce (brouillon déjà enregistré) à partir d'une description libre."""
    enforce_rate_limit(request, f"ma-draft:{user_id}", MA_AI_REQUESTS_PER_HOUR)
    uses_left = await use_listing_generation(supabase, settings, str(listing_id), user_id)
    try:
        draft = await ma_ai.draft_listing(payload.description)
    except MaAiUnusable as error:
        await give_back_generation(supabase, str(listing_id))
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Je n'ai pas pu préparer l'annonce. Reformulez votre description.") from error
    except AssistantUnavailable as error:
        await give_back_generation(supabase, str(listing_id))
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Service IA momentanément indisponible") from error
    return DraftResponse(**draft.model_dump(), uses_left=uses_left)


@app.post("/api/ma/annonces/{listing_id}/ameliorer", response_model=ImproveResponse)
async def ma_listing_improve(
    listing_id: UUID,
    payload: ImproveRequest,
    request: Request,
    user_id: Annotated[str, Depends(get_user_id)],
    supabase: Annotated[SupabaseClient, Depends(get_supabase)],
    ma_ai: Annotated[MaAi, Depends(get_ma_ai)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> ImproveResponse:
    """Cédant : propositions de titre, d'accroche et de description, points forts, détails identifiants, manques."""
    if not payload.has_content():
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Rédigez d'abord quelques lignes de votre annonce")
    enforce_rate_limit(request, f"ma-draft:{user_id}", MA_AI_REQUESTS_PER_HOUR)
    uses_left = await use_listing_generation(supabase, settings, str(listing_id), user_id)
    try:
        improvement = await ma_ai.improve_listing(payload)
    except MaAiUnusable as error:
        await give_back_generation(supabase, str(listing_id))
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Je n'ai pas pu améliorer l'annonce. Réessayez plus tard.") from error
    except AssistantUnavailable as error:
        await give_back_generation(supabase, str(listing_id))
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Service IA momentanément indisponible") from error
    return ImproveResponse(**improvement.model_dump(), uses_left=uses_left)


@app.post("/api/ma/annonces/{listing_id}/analyse", response_model=AnalysisResponse)
async def ma_listing_analysis(
    listing_id: UUID,
    request: Request,
    user_id: Annotated[str, Depends(get_user_id)],
    supabase: Annotated[SupabaseClient, Depends(get_supabase)],
    ma_ai: Annotated[MaAi, Depends(get_ma_ai)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> AnalysisResponse:
    """Membre qui a débloqué ce dossier (50 €) : analyse commune à tous les repreneurs de l'annonce, enregistrée et
    refaite seulement quand le dossier change. Incluse dans les 50 €, sans quota par membre."""
    try:
        unlocked = await supabase.has_approved_listing_access(str(listing_id), user_id)
    except SupabaseError as error:
        logger.error("Accès M&A illisible : %s", error)
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, "Données du profil indisponibles") from error
    if not unlocked:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Débloquez d'abord ce dossier pour l'analyser")

    try:
        listing = await supabase.load_listing_for_analysis(str(listing_id))
        saved = await supabase.get_listing_analysis(str(listing_id)) if listing else None
    except SupabaseError as error:
        logger.error("Annonce illisible : %s", error)
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, "Annonce indisponible") from error
    if listing is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Annonce introuvable")

    metrics = compute_metrics(listing)
    input_hash = analysis_input_hash(listing, metrics)
    if saved and saved.get("input_hash") == input_hash:
        try:
            return AnalysisResponse(
                analysis=ListingAnalysis.model_validate(saved.get("analysis") or {}),
                metrics=metrics,
                generated_at=str(saved.get("generated_at") or ""),
            )
        except ValueError:
            logger.warning("Analyse enregistrée illisible, nouvelle génération")

    suspicious = listing_injection(listing)
    if suspicious:
        await flag_listing(supabase, str(listing_id), f"Consigne suspecte dans le dossier : « {suspicious} »")
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, ANALYSIS_WITHHELD)

    enforce_rate_limit(request, f"ma-analysis:{user_id}", MA_AI_REQUESTS_PER_HOUR)
    try:
        allowed = await supabase.consume_ai_budget("analysis", settings.ai_daily_analyses)
    except SupabaseError as error:
        logger.error("Plafond IA illisible : %s", error)
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, "Données du profil indisponibles") from error
    if not allowed:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, DAILY_LIMIT_REACHED)

    try:
        analysis = await ma_ai.analyse_listing(listing, metrics)
    except MaAiUnusable as error:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Je n'ai pas pu analyser ce dossier. Réessayez plus tard.") from error
    except AssistantUnavailable as error:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Service IA momentanément indisponible") from error

    refusal = unsafe_analysis(analysis)
    if refusal:
        await flag_listing(supabase, str(listing_id), refusal)
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, ANALYSIS_WITHHELD)

    generated_at = datetime.now(UTC).isoformat()
    try:
        await supabase.save_listing_analysis(str(listing_id), input_hash, analysis.model_dump(), metrics.model_dump(), generated_at)
    except SupabaseError as error:
        logger.error("Analyse non enregistrée : %s", error)
    return AnalysisResponse(analysis=analysis, metrics=metrics, generated_at=generated_at)


# --- Paiements Stripe (refonte « reprise ») ----------------------------------------------------------

CHECKOUT_REQUESTS_PER_HOUR = 20


class CheckoutRequest(BaseModel):
    product: str
    listing_id: UUID | None = None
    evidence: str | None = Field(default=None, max_length=3000)


class RedirectResponse(BaseModel):
    url: str


def get_stripe(request: Request) -> StripeClient:
    stripe = request.app.state.stripe
    if stripe is None:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Le paiement en ligne n'est pas encore configuré")
    return stripe


async def ensure_customer(supabase: SupabaseClient, stripe: StripeClient, user_id: str, profile: dict) -> str:
    customer_id = profile.get("stripe_customer_id")
    if isinstance(customer_id, str) and customer_id:
        return customer_id
    return await new_customer(supabase, stripe, user_id, profile)


async def new_customer(supabase: SupabaseClient, stripe: StripeClient, user_id: str, profile: dict) -> str:
    customer_id = await stripe.create_customer(user_id, profile.get("email"))
    await supabase.set_stripe_customer(user_id, customer_id)
    return customer_id


@app.post("/api/paiements/session", response_model=RedirectResponse)
async def create_checkout(
    payload: CheckoutRequest,
    request: Request,
    user_id: Annotated[str, Depends(get_user_id)],
    supabase: Annotated[SupabaseClient, Depends(get_supabase)],
    stripe: Annotated[StripeClient, Depends(get_stripe)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> RedirectResponse:
    """Crée la session Stripe Checkout d'une offre ; les droits sont accordés plus tard par le webhook."""
    offer = OFFERS.get(payload.product)
    if offer is None:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Offre inconnue ou sur devis")

    enforce_rate_limit(request, f"checkout:{user_id}", CHECKOUT_REQUESTS_PER_HOUR)
    try:
        profile = await supabase.get_billing_profile(user_id)
        if profile is None:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Profil introuvable")
        if offer.roles is not None and profile.get("role") not in offer.roles:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Cette offre n'est pas disponible pour votre type de compte")

        listing_id = str(payload.listing_id) if payload.listing_id else None
        if offer.needs_listing and offer.buyer_side:
            # Mise en relation : engagement de confidentialité accepté, dossier pas encore débloqué.
            if listing_id is None or not await supabase.can_unlock_listing(user_id, listing_id):
                raise HTTPException(status.HTTP_409_CONFLICT, "Acceptez d'abord l'engagement de confidentialité, ou ce dossier est déjà ouvert")
        elif offer.needs_listing:
            if listing_id is None or not await supabase.owns_listing(user_id, listing_id):
                raise HTTPException(status.HTTP_404_NOT_FOUND, "Annonce introuvable ou qui ne vous appartient pas")
            if payload.product == "VERIFICATION" and len((payload.evidence or "").strip()) < 20:
                raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Décrivez vos justificatifs (au moins 20 caractères)")

        trial_days = 0
        if (
            payload.product in PRO_TRIAL_PRODUCTS
            and not await supabase.has_purchased(user_id, PRO_TRIAL_PRODUCTS)
            and not await supabase.trial_claimed(email_hash=email_fingerprint(profile.get("email")))
        ):
            trial_days = PRO_TRIAL_DAYS

        # Sans taux de TVA, pas de paiement : la facture serait fausse.
        vat_rate_id = await stripe.vat_rate_id()
        customer_id = await ensure_customer(supabase, stripe, user_id, profile)

        def params_for(customer: str) -> dict:
            return checkout_params(
                payload.product,
                user_id=user_id,
                customer_id=customer,
                vat_rate_id=vat_rate_id,
                site_url=settings.site_url.rstrip("/"),
                listing_id=listing_id if offer.needs_listing else None,
                evidence=payload.evidence,
                trial_days=trial_days,
            )

        try:
            url = await stripe.create_checkout_session(params_for(customer_id))
        except StripeCustomerMissing as error:
            # Client d'un autre compte Stripe (ou des essais) : on en recrée un dans celui-ci, une seule fois.
            logger.warning("Client Stripe recréé : %s", error)
            url = await stripe.create_checkout_session(params_for(await new_customer(supabase, stripe, user_id, profile)))
    except SupabaseError as error:
        logger.error("Profil illisible pour le paiement : %s", error)
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, "Données du profil indisponibles") from error
    except StripeError as error:
        logger.error("Session Stripe impossible : %s", error)
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, "Le paiement est momentanément indisponible") from error
    return RedirectResponse(url=url)


@app.post("/api/paiements/portail", response_model=RedirectResponse)
async def billing_portal(
    user_id: Annotated[str, Depends(get_user_id)],
    supabase: Annotated[SupabaseClient, Depends(get_supabase)],
    stripe: Annotated[StripeClient, Depends(get_stripe)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> RedirectResponse:
    """Portail Stripe : moyens de paiement, factures, résiliation des abonnements."""
    try:
        profile = await supabase.get_billing_profile(user_id)
        customer_id = profile.get("stripe_customer_id") if profile else None
        if not customer_id:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Aucun paiement enregistré pour ce compte")
        url = await stripe.create_portal_session(customer_id, f"{settings.site_url.rstrip('/')}/abonnement")
    except SupabaseError as error:
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, "Données du profil indisponibles") from error
    except StripeCustomerMissing as error:
        logger.warning("Portail demandé pour un client inconnu de ce compte Stripe : %s", error)
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Aucun paiement enregistré pour ce compte") from error
    except StripeError as error:
        logger.error("Portail Stripe impossible : %s", error)
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, "Le portail de facturation est momentanément indisponible") from error
    return RedirectResponse(url=url)


def subscription_metadata(invoice: dict) -> dict:
    """Métadonnées de l'abonnement d'une facture (emplacement selon la version de l'API Stripe)."""
    parent = invoice.get("parent") or {}
    for details in (parent.get("subscription_details"), invoice.get("subscription_details")):
        if isinstance(details, dict) and isinstance(details.get("metadata"), dict) and details["metadata"]:
            return details["metadata"]
    lines = (invoice.get("lines") or {}).get("data") or []
    return lines[0].get("metadata") or {} if lines else {}


def iso(timestamp: int | None) -> str | None:
    return datetime.fromtimestamp(timestamp, UTC).isoformat() if timestamp else None


async def guard_pro_trial(request: Request, supabase: SupabaseClient, subscription_id: str, email: str | None) -> None:
    """Essai gratuit pro : déjà utilisé avec cette carte (autre compte, compte recréé) → facturé tout de suite.
    Sinon, l'essai est mémorisé (empreintes de l'e-mail et de la carte). Une erreur ici ne bloque pas le paiement."""
    stripe = request.app.state.stripe
    if stripe is None:
        return
    try:
        fingerprint, trialing = await stripe.trial_card_fingerprint(subscription_id)
        if not trialing:
            return
        if fingerprint and await supabase.trial_claimed(card_fingerprint=fingerprint):
            await stripe.end_trial_now(subscription_id)
            logger.info("Essai pro refusé (carte déjà utilisée) : %s", subscription_id)
            return
        await supabase.record_trial_claim(email_hash=email_fingerprint(email), card_fingerprint=fingerprint, subscription_id=subscription_id)
    except (StripeError, SupabaseError) as error:
        logger.error("Contrôle de l'essai pro impossible (%s) : %s", subscription_id, error)


@app.post("/api/stripe/webhook")
async def stripe_webhook(
    request: Request,
    supabase: Annotated[SupabaseClient, Depends(get_supabase)],
    settings: Annotated[Settings, Depends(get_settings)],
    stripe_signature: Annotated[str | None, Header()] = None,
) -> dict[str, bool]:
    """Événements Stripe : paiement confirmé, renouvellement, fin d'abonnement. Seule voie qui accorde des droits."""
    if not settings.stripe_webhook_secret:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Webhook Stripe non configuré")

    payload = await request.body()
    try:
        verify_webhook(payload, stripe_signature, settings.stripe_webhook_secret)
    except WebhookSignatureError as error:
        logger.warning("Webhook Stripe refusé : %s", error)
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Signature invalide") from error

    event = json.loads(payload)
    kind = event.get("type")
    obj = (event.get("data") or {}).get("object") or {}

    try:
        # Paiement immédiat (carte) : checkout.session.completed avec payment_status « paid ».
        # Paiement différé (prélèvement SEPA...) : completed arrive « unpaid », puis async_payment_succeeded.
        # apply_purchase est idempotent (référence = identifiant de session) : recevoir les deux ne double rien.
        paid_checkout = (
            kind == "checkout.session.completed" and obj.get("payment_status") in ("paid", "no_payment_required")
        ) or kind == "checkout.session.async_payment_succeeded"
        if paid_checkout:
            metadata = obj.get("metadata") or {}
            if metadata.get("user_id") and metadata.get("product"):
                await supabase.apply_purchase(
                    user_id=metadata["user_id"],
                    product=metadata["product"],
                    listing_id=metadata.get("listing_id") or None,
                    evidence=metadata.get("evidence") or None,
                    period_end=None,
                    reference=obj["id"],
                    amount_cents=obj.get("amount_total"),
                    subscription_id=obj.get("subscription"),
                )
                if metadata["product"] in PRO_TRIAL_PRODUCTS and obj.get("subscription"):
                    await guard_pro_trial(request, supabase, str(obj["subscription"]), (obj.get("customer_details") or {}).get("email"))
        elif kind == "invoice.paid" and obj.get("billing_reason") == "subscription_cycle":
            metadata = subscription_metadata(obj)
            lines = (obj.get("lines") or {}).get("data") or []
            period_end = iso((lines[0].get("period") or {}).get("end")) if lines else None
            if metadata.get("user_id") and metadata.get("product") and period_end:
                await supabase.extend_subscription(metadata["user_id"], metadata["product"], period_end)
        elif kind == "customer.subscription.deleted":
            metadata = obj.get("metadata") or {}
            if metadata.get("user_id") and metadata.get("product"):
                await supabase.end_subscription(metadata["user_id"], metadata["product"])
    except SupabaseError as error:
        # 500 : Stripe renverra l'événement plus tard.
        logger.error("Événement Stripe %s non appliqué : %s", kind, error)
        raise HTTPException(status.HTTP_500_INTERNAL_SERVER_ERROR, "Événement non appliqué") from error

    return {"received": True}
