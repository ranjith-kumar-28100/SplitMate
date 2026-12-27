import { useState } from "react";
import { api } from "../api";
import type { Invitation, User } from "../types";
import { formatDate, normalizePhone, openWhatsApp } from "../helpers";
import { Avatar, Modal, Segmented } from "./ui";

interface Props {
  users: User[];
  invitations: Invitation[];
  me: number | null;
  onChange: () => void;
  onRemove: (user: User) => void;
  showToast: (msg: string, error?: boolean) => void;
}

export function MembersView({ users, invitations, me, onChange, onRemove, showToast }: Props) {
  const [adding, setAdding] = useState(false);
  const pending = invitations.filter((i) => i.status === "pending");

  async function cancelInvite(id: number) {
    try {
      await api.deleteInvitation(id);
      showToast("Invite cancelled.");
      onChange();
    } catch (err) {
      showToast((err as Error).message, true);
    }
  }

  return (
    <>
      <section>
        <div className="section-head">
          <h2>{users.length === 1 ? "1 member" : `${users.length} members`}</h2>
          <button className="btn soft" onClick={() => setAdding(true)}>
            Add someone
          </button>
        </div>
        <div className="card rows">
          {users.length === 0 && <p className="empty">Nobody here yet. Add yourself first, then your friends.</p>}
          {users.map((u) => (
            <div className="row" key={u.id}>
              <Avatar id={u.id} name={u.name} />
              <div className="row-main">
                <span className="name">
                  {u.name}
                  {u.id === me && <span className="muted"> (you)</span>}
                </span>
                <span className="sub muted contact">
                  <span>{u.phone}</span>
                  <span>{u.upi_id ?? "No UPI ID"}</span>
                </span>
              </div>
              <button className="btn quiet danger" onClick={() => onRemove(u)} aria-label={`Remove ${u.name}`}>
                Remove
              </button>
            </div>
          ))}
        </div>
      </section>

      {pending.length > 0 && (
        <section>
          <h2>Waiting to join</h2>
          <div className="card rows">
            {pending.map((inv) => (
              <div className="row wrap" key={inv.id}>
                <div className="row-main">
                  <span className="name">{inv.name}</span>
                  <span className="sub muted contact">
                    <span>{inv.phone}</span>
                    <span>Invited {formatDate(inv.created_at)}</span>
                  </span>
                </div>
                <div className="share-actions">
                  <button className="btn quiet danger" onClick={() => cancelInvite(inv.id)}>
                    Cancel invite
                  </button>
                  <button className="btn soft" onClick={() => openWhatsApp(inv.whatsapp_url)}>
                    Send again
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {adding && <AddMemberModal onClose={() => setAdding(false)} onSaved={onChange} showToast={showToast} />}
    </>
  );
}

interface AddProps {
  onClose: () => void;
  onSaved: () => void;
  showToast: (msg: string, error?: boolean) => void;
}

function AddMemberModal({ onClose, onSaved, showToast }: AddProps) {
  const [mode, setMode] = useState<"invite" | "direct">("invite");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [upi, setUpi] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (!name.trim()) return setError("Enter their name.");
    if (normalizePhone(phone).length < 10) {
      return setError("Enter the full WhatsApp number with country code, like +91 98765 43210.");
    }
    setError(null);

    // Open the WhatsApp tab synchronously *now*, while we still have the click
    // gesture — otherwise the popup gets blocked after the awaited API call.
    const waWindow = mode === "invite" ? window.open("", "_blank") : null;
    const data = { name: name.trim(), phone: phone.trim(), upi_id: upi.trim() || undefined };

    setSaving(true);
    try {
      if (mode === "direct") {
        await api.createUser(data);
        showToast(`${data.name} added.`);
      } else {
        const inv = await api.createInvitation(data);
        if (openWhatsApp(inv.whatsapp_url, waWindow)) {
          showToast(`Send the message in WhatsApp. ${data.name} joins after accepting.`);
        } else {
          showToast("Invite saved, but your browser blocked WhatsApp. Press “Send again” to open it.", true);
        }
      }
      onSaved();
      onClose();
    } catch (err) {
      waWindow?.close();
      setError((err as Error).message);
      setSaving(false);
    }
  }

  return (
    <Modal
      title="Add someone"
      dirty={!!(name || phone || upi)}
      busy={saving}
      error={error}
      onEdit={() => setError(null)}
      onClose={onClose}
      onSubmit={submit}
      footer={
        <button className="btn big" disabled={saving}>
          {saving ? "Adding…" : mode === "invite" ? "Invite on WhatsApp" : "Add member"}
        </button>
      }
    >
      <Segmented
        label="How to add them"
        value={mode}
        onChange={setMode}
        options={[
          { value: "invite", label: "Send an invite" },
          { value: "direct", label: "Add now" },
        ]}
      />
      <p className="muted lead">
        {mode === "invite"
          ? "WhatsApp opens with an invite ready to send. They join when they accept it."
          : "They're added straight away, with no message."}
      </p>
      <label className="field">
        <span>Name</span>
        <input data-autofocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Priya" maxLength={120} />
      </label>
      <label className="field">
        <span>WhatsApp number</span>
        <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 98765 43210" maxLength={32} />
      </label>
      <label className="field">
        <span>UPI ID (optional)</span>
        <input value={upi} onChange={(e) => setUpi(e.target.value)} placeholder="priya@upi" autoCapitalize="none" />
      </label>
    </Modal>
  );
}
