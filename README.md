# HOS Membership API

Vercel serverless API for Hardy Orchid Society membership applications.

## Endpoints

- `POST /api/send-application` – email completed application to Membership Secretary
- `POST /api/paypal-ipn` – PayPal Instant Payment Notification handler

## Environment variables

Set in Vercel project settings:

- `RESEND_API_KEY` – from https://resend.com
- `MEMBERSHIP_SECRETARY` – moira.tarrant@outlook.com
- `FROM_EMAIL` – onboarding@resend.dev (or verified domain)
- `ALLOWED_ORIGINS` – https://eshemak.github.io
- `PAYPAL_MODE` – live or sandbox
