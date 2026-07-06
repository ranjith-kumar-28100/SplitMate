"""WhatsApp messaging abstraction.

Two providers are supported:

* ``link`` (default) - no external account required. Instead of sending a
  message server-side, we build a ``https://wa.me/<phone>?text=...`` click-to-chat
  URL. The frontend opens it so the user sends the pre-filled message from their
  own WhatsApp. This works instantly with zero setup.

* ``twilio`` - sends the message server-side through the Twilio WhatsApp API.
  Requires ``TWILIO_ACCOUNT_SID``, ``TWILIO_AUTH_TOKEN`` and
  ``TWILIO_WHATSAPP_FROM`` to be configured.
"""

from __future__ import annotations

import re
from urllib.parse import quote

import httpx

from .config import settings


def normalize_phone(phone: str) -> str:
    """Return digits only (WhatsApp/wa.me expect an international number, no +).

    Strips a leading international dialling prefix ("00" or "+") so a number like
    "0091 98765 43210" becomes "919876543210".
    """
    digits = re.sub(r"\D", "", phone)
    if digits.startswith("00"):
        digits = digits[2:]
    return digits


def is_valid_phone(phone: str) -> bool:
    """A WhatsApp-usable number needs a country code + subscriber number."""
    digits = normalize_phone(phone)
    return 10 <= len(digits) <= 15


def build_wa_link(phone: str, body: str) -> str:
    return f"https://wa.me/{normalize_phone(phone)}?text={quote(body)}"


class WhatsAppResult:
    def __init__(self, whatsapp_url: str, sent: bool):
        self.whatsapp_url = whatsapp_url
        self.sent = sent


def send_message(phone: str, body: str) -> WhatsAppResult:
    """Send (or prepare) a WhatsApp message depending on the configured provider."""
    wa_url = build_wa_link(phone, body)

    if settings.whatsapp_provider == "twilio":
        sent = _send_via_twilio(phone, body)
        return WhatsAppResult(whatsapp_url=wa_url, sent=sent)

    # Default "link" provider: nothing is sent server-side.
    return WhatsAppResult(whatsapp_url=wa_url, sent=False)


def _send_via_twilio(phone: str, body: str) -> bool:
    sid = settings.twilio_account_sid
    token = settings.twilio_auth_token
    sender = settings.twilio_whatsapp_from
    if not (sid and token and sender):
        return False

    url = f"https://api.twilio.com/2010-04-01/Accounts/{sid}/Messages.json"
    data = {
        "From": sender,
        "To": f"whatsapp:+{normalize_phone(phone)}",
        "Body": body,
    }
    try:
        resp = httpx.post(url, data=data, auth=(sid, token), timeout=15.0)
        resp.raise_for_status()
        return True
    except httpx.HTTPError:
        return False
