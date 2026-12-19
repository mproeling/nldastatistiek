# nldastatistiek

Broncode van de leeromgeving op https://nldastatistiek.nl. De stack bestaat uit een React-frontend, Express-API, PostgreSQL met pgvector, n8n en Caddy.

## Inhoud

- `src/`, `public/`: frontend
- `api/`: API en databasemodel
- `n8n/`: workflowdefinities zonder gekoppelde credentials
- `docker-compose.yml`, `Dockerfile`, `Caddyfile`: huidige serverconfiguratie

## Opstarten

Maak lokaal een `.env` met ten minste `DB_PASSWORD`, `JWT_SECRET`, `N8N_PASSWORD`, `N8N_SUMMARY_SECRET` en `LETSENCRYPT_EMAIL`. Pas de domeinnaam in `Caddyfile` en de n8n-URL's in `docker-compose.yml` aan voor een andere host. Start dan met `docker compose up -d --build`.

Importeer de workflows uit `n8n/` in n8n en koppel zelf OpenAI- en PostgreSQL-credentials. Vervang `REPLACE_WITH_N8N_SUMMARY_SECRET` in de quizworkflow met dezelfde waarde als `N8N_SUMMARY_SECRET` in `.env`. Publiceer de benodigde webhooks.

## Data buiten deze repository

De productiegegevens, RAG-vectorindex, geüploade boeken, examendocumenten en geheimen zitten niet in Git. `api/exams/exams.json` bevat daarom een lege lijst; plaats voor de tentamen-oefenfunctie de eigen examendata en PDF's in `api/exams/` voordat je de API bouwt.

De publieke repository is geen back-up van de productiedatabase of n8n-credentials.
