import uuid
from html import escape

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import HTMLResponse, RedirectResponse
from sqlalchemy.orm import Session

from .. import models, schemas
from ..config import settings
from ..database import get_db
from ..whatsapp import build_wa_link, is_valid_phone, send_message

router = APIRouter(prefix="/api/invitations", tags=["invitations"])


def _accept_url(token: str) -> str:
    return f"{settings.public_base_url.rstrip('/')}/api/invitations/accept?token={token}"


def _page(title: str, body: str, *, raw: bool = False, cta_href: str | None = None, cta_label: str | None = None) -> str:
    """Render a minimal, self-contained HTML page for the invite-accept flow."""
    content = body if raw else f"<p>{escape(body)}</p>"
    cta = (
        f'<a class="btn" href="{escape(cta_href)}">{escape(cta_label or "Continue")}</a>'
        if cta_href
        else ""
    )
    return f"""<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="robots" content="noindex" />
  <title>{escape(title)} · SplitMate</title>
  <style>
    body {{ font-family: system-ui, -apple-system, sans-serif; margin: 0; background: #0f172a;
           color: #e2e8f0; display: grid; place-items: center; min-height: 100vh; padding: 24px; }}
    .card {{ background: #1e293b; border-radius: 16px; padding: 32px; max-width: 420px; width: 100%;
             box-shadow: 0 20px 60px rgba(0,0,0,.4); text-align: center; }}
    h1 {{ font-size: 1.4rem; margin: 0 0 12px; }}
    p {{ color: #cbd5e1; line-height: 1.5; }}
    button, .btn {{ display: inline-block; margin-top: 20px; padding: 12px 24px; border: 0;
                    border-radius: 10px; background: #25d366; color: #04310f; font-size: 1rem;
                    font-weight: 600; cursor: pointer; text-decoration: none; }}
  </style>
</head>
<body>
  <div class="card">
    <div style="font-size: 2.5rem">💸</div>
    <h1>{escape(title)}</h1>
    {content}
    {cta}
  </div>
</body>
</html>"""


def _invite_body(name: str, token: str) -> str:
    return (
        f"Hi {name}! You've been invited to join our SplitMate group to split shared "
        f"expenses. Tap here to accept and get added automatically:\n{_accept_url(token)}"
    )


def _to_out(inv: models.Invitation) -> schemas.InvitationOut:
    return schemas.InvitationOut(
        id=inv.id,
        name=inv.name,
        phone=inv.phone,
        status=inv.status,
        created_at=inv.created_at,
        accept_url=_accept_url(inv.token),
        whatsapp_url=build_wa_link(inv.phone, _invite_body(inv.name, inv.token)),
    )


@router.get("", response_model=list[schemas.InvitationOut])
def list_invitations(db: Session = Depends(get_db)):
    invites = db.query(models.Invitation).order_by(models.Invitation.created_at.desc()).all()
    return [_to_out(i) for i in invites]


@router.post("", response_model=schemas.InvitationOut, status_code=201)
def create_invitation(payload: schemas.InvitationCreate, db: Session = Depends(get_db)):
    if not is_valid_phone(payload.phone):
        raise HTTPException(
            status_code=422,
            detail="Enter a valid WhatsApp number including the country code (e.g. +91 98765 43210)",
        )

    existing_user = db.query(models.User).filter(models.User.phone == payload.phone).first()
    if existing_user:
        raise HTTPException(status_code=409, detail="This phone is already a member")

    # Re-use an existing pending invite for the same number instead of piling up duplicates.
    existing_invite = (
        db.query(models.Invitation)
        .filter(models.Invitation.phone == payload.phone, models.Invitation.status == "pending")
        .first()
    )
    if existing_invite:
        return _to_out(existing_invite)

    token = uuid.uuid4().hex
    invite = models.Invitation(
        name=payload.name,
        phone=payload.phone,
        upi_id=payload.upi_id,
        token=token,
        status="pending",
    )
    db.add(invite)
    db.commit()
    db.refresh(invite)

    # With the "twilio" provider this actually delivers the invite; otherwise the
    # frontend opens the returned whatsapp_url so the host sends it themselves.
    send_message(invite.phone, _invite_body(invite.name, invite.token))
    return _to_out(invite)


@router.get("/accept", response_class=HTMLResponse)
def accept_invitation_landing(token: str, db: Session = Depends(get_db)):
    """Landing page shown when the invitee taps the link.

    This is deliberately a *non-mutating* GET: WhatsApp (and other chat apps)
    fetch links server-side to render previews, and we must not let that
    auto-accept the invite. The actual acceptance happens via the POST below,
    triggered by the invitee clicking the button on this page.
    """
    invite = db.query(models.Invitation).filter(models.Invitation.token == token).first()
    if not invite:
        return HTMLResponse(_page("Invitation not found", "This invite link is invalid or has been cancelled."), status_code=404)

    if invite.status == "accepted":
        return HTMLResponse(
            _page(
                "You're already in 🎉",
                f"{invite.name}, you've already joined the group.",
                cta_href=f"{settings.frontend_base_url.rstrip('/')}/?joined=1",
                cta_label="Open SplitMate",
            )
        )

    body = f"""
        <p>Hi <strong>{escape(invite.name)}</strong>! You've been invited to join a
        SplitMate group to split shared expenses.</p>
        <form method="post" action="{escape(_accept_url(token))}">
          <button type="submit">Join the group</button>
        </form>
    """
    return HTMLResponse(_page("You're invited to SplitMate", body, raw=True))


@router.post("/accept", response_class=HTMLResponse)
def accept_invitation(token: str, db: Session = Depends(get_db)):
    invite = db.query(models.Invitation).filter(models.Invitation.token == token).first()
    if not invite:
        raise HTTPException(status_code=404, detail="Invitation not found")

    if invite.status != "accepted":
        from datetime import datetime, timezone

        user = db.query(models.User).filter(models.User.phone == invite.phone).first()
        if not user:
            user = models.User(
                name=invite.name,
                phone=invite.phone,
                upi_id=invite.upi_id,
                status="active",
            )
            db.add(user)
        invite.status = "accepted"
        invite.accepted_at = datetime.now(timezone.utc)
        db.commit()

    # Send the person back to the app where they now appear in the member list.
    return RedirectResponse(
        url=f"{settings.frontend_base_url.rstrip('/')}/?joined=1", status_code=303
    )


@router.delete("/{invitation_id}", status_code=204)
def delete_invitation(invitation_id: int, db: Session = Depends(get_db)):
    invite = db.get(models.Invitation, invitation_id)
    if not invite:
        raise HTTPException(status_code=404, detail="Invitation not found")
    db.delete(invite)
    db.commit()
