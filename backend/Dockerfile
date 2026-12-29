# Image du back Python (IA et Stripe) pour Cloudflare Containers (linux/amd64) ou tout hébergeur de conteneurs.
# Aucun secret dans l'image : les variables sont transmises au démarrage par le Worker (worker/index.ts).
FROM python:3.13-slim

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PORT=8000
WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY app ./app

RUN useradd --create-home --uid 10001 api
USER api

EXPOSE 8000
CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT} --proxy-headers --forwarded-allow-ips='*'"]
