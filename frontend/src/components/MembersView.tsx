import { useState } from "react";
import { api } from "../api";
import type { Invitation, User } from "../types";
import { formatDate, initials, normalizePhone, openWhatsApp } from "../helpers";

interface Props {
  users: User[];
  invitations: Invitation[];
  onChange: () => void;
  onError: (msg: string) => void;
  showToast: (msg: string) => void;
}

export function MembersView({ users, invitations, onChange, onError, showToast }: Props) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [upi, setUpi] = useState("");
  const [mode, setMode] = useState<"invite" | "direct">("invite");
  const [saving, setSaving] = useState(false);

  const pending = invitations.filter((i) => i.status === "pending");

  async function submit() {
    if (!name.trim()) return onError("Enter a name");
    if (!phone.trim()) return onError("Enter a WhatsApp number (with country code)");
    if (mode === "invite" && normalizePhone(phone).length < 10) {
      return onError("Enter a full WhatsApp number including the country code (e.g. +91 98765 43210)");
    }

    // Open the WhatsApp tab synchronously *now*, while we still have the click
    // gesture — otherwise the popup gets blocked after the awaited API call.
    const waWindow = mode === "invite" ? window.open("", "_blank") : null;

    setSaving(true);
    try {
      if (mode === "direct") {
        await api.createUser({ name: name.trim(), phone: phone.trim(), upi_id: upi.trim() || undefined });
        showToast(`${name.trim()} added.`);
      } else {
        const inv = await api.createInvitation({
          name: name.trim(),
          phone: phone.trim(),
          upi_id: upi.trim() || undefined,
        });
        const opened = openWhatsApp(inv.whatsapp_url, waWindow);
        if (opened) {
          showToast("Opened WhatsApp — send the invite. They'll appear here once they accept.");
        } else {
          // Popups fully blocked: navigate this tab to WhatsApp as a last resort.
          window.location.href = inv.whatsapp_url;
        }
      }
      setName("");
      setPhone("");
      setUpi("");
      onChange();
    } catch (err) {
      waWindow?.close();
      onError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  function resend(inv: Invitation) {
    openWhatsApp(inv.whatsapp_url);
  }

  async function removeInvite(id: number) {
    try {
      await api.deleteInvitation(id);
      onChange();
    } catch (err) {
      onError((err as Error).message);
    }
  }

  async function removeUser(id: number) {
    if (!window.confirm("Remove this member? Their expenses will also be removed.")) return;
    try {
      await api.deleteUser(id);
      onChange();
    } catch (err) {
      onError((err as Error).message);
    }
  }

  return (
    <>
      <div className="section-title">
        <h2>Add someone</h2>
      </div>
      <div className="card">
        <div className="row" style={{ gap: 8, marginBottom: 14 }}>
          <button
            className={`btn ${mode === "invite" ? "" : "ghost"}`}
            style={{ flex: 1 }}
            onClick={() => setMode("invite")}
          >
            Invite via WhatsApp
          </button>
          <button
            className={`btn ${mode === "direct" ? "" : "ghost"}`}
            style={{ flex: 1 }}
            onClick={() => setMode("direct")}
          >
            Add directly
          </button>
        </div>

        <div className="grid cols-3">
          <div className="field">
            <label>Name</label>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Priya" />
          </div>
          <div className="field">
            <label>WhatsApp number</label>
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98765 43210"
            />
          </div>
          <div className="field">
            <label>UPI ID (optional)</label>
            <input value={upi} onChange={(e) => setUpi(e.target.value)} placeholder="priya@upi" />
          </div>
        </div>
        <div className="row" style={{ justifyContent: "flex-end" }}>
          <button className="btn" onClick={submit} disabled={saving}>
            {saving ? "Working…" : mode === "invite" ? "Send WhatsApp invite" : "Add member"}
          </button>
        </div>
        <p className="help">
          {mode === "invite"
            ? "We open WhatsApp with a pre-filled invite. When they tap the link and accept, they're added automatically."
            : "Adds the person straight to the group without an invite."}
        </p>
      </div>

      <div className="section-title">
        <h2>Members ({users.length})</h2>
      </div>
      <div className="card">
        {users.length === 0 ? (
          <div className="empty">No members yet.</div>
        ) : (
          <div className="list">
            {users.map((u) => (
              <div className="row" key={u.id}>
                <div className="row" style={{ gap: 10 }}>
                  <div className="avatar">{initials(u.name)}</div>
                  <div>
                    <div>{u.name}</div>
                    <div className="muted">
                      {u.phone}
                      {u.upi_id ? ` · ${u.upi_id}` : ""}
                    </div>
                  </div>
                </div>
                <button className="btn danger sm" onClick={() => removeUser(u.id)}>
                  Remove
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {pending.length > 0 && (
        <>
          <div className="section-title">
            <h2>Pending invites ({pending.length})</h2>
          </div>
          <div className="card">
            <div className="list">
              {pending.map((inv) => (
                <div className="row" key={inv.id}>
                  <div>
                    <div>{inv.name}</div>
                    <div className="muted">
                      {inv.phone} · invited {formatDate(inv.created_at)}
                    </div>
                  </div>
                  <div className="share-actions">
                    <span className="pill amber">awaiting accept</span>
                    <button className="btn wa sm" onClick={() => resend(inv)}>
                      Resend
                    </button>
                    <button className="btn danger sm" onClick={() => removeInvite(inv.id)}>
                      Cancel
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </>
  );
}
