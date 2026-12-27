import { useState } from "react";
import { api } from "../api";
import type { MessagePreview, User } from "../types";
import { firstName, money } from "../helpers";
import { Avatar, Modal, Segmented } from "./ui";

interface Props {
  users: User[];
  defaultPayerId: number;
  onClose: () => void;
  onSaved: () => void;
  showToast: (msg: string, error?: boolean) => void;
}

export function AddExpenseModal({ users, defaultPayerId, onClose, onSaved, showToast }: Props) {
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [payerId, setPayerId] = useState(defaultPayerId);
  const [selected, setSelected] = useState(() => new Set(users.map((u) => u.id)));
  const [split, setSplit] = useState<"equal" | "custom">("equal");
  const [customAmounts, setCustomAmounts] = useState<Record<number, string>>({});
  const [notes, setNotes] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [notify, setNotify] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [messages, setMessages] = useState<MessagePreview[] | null>(null);
  const [opened, setOpened] = useState<Set<string>>(new Set());

  const total = parseFloat(amount) || 0;
  const equalShare = selected.size > 0 ? total / selected.size : 0;
  const assigned = [...selected].reduce((sum, id) => sum + (parseFloat(customAmounts[id]) || 0), 0);
  const left = Math.round((total - assigned) * 100) / 100;
  const dirty = !!(description || amount || notes || file);

  function toggle(id: number) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  async function submit() {
    if (!description.trim()) return setError("Say what it was for.");
    if (total <= 0) return setError("Enter an amount above ₹0.");
    if (selected.size === 0) return setError("Pick at least one person to split with.");
    if (split === "custom" && Math.abs(left) > 0.01) {
      return setError(
        left > 0
          ? `${money(left)} still needs to go to someone.`
          : `The shares add up to ${money(-left)} more than the total.`
      );
    }

    setError(null);
    setSaving(true);
    let expenseId: number;
    try {
      const expense = await api.createExpense({
        description: description.trim(),
        amount: total,
        payer_id: payerId,
        notes: notes.trim() || undefined,
        ...(split === "custom"
          ? { shares: [...selected].map((id) => ({ user_id: id, amount: parseFloat(customAmounts[id]) || 0 })) }
          : { participant_ids: [...selected] }),
      });
      expenseId = expense.id;
    } catch (err) {
      setError((err as Error).message);
      setSaving(false);
      return;
    }

    // The expense exists from here on. A later problem must not invite a second save.
    onSaved();
    const problems: string[] = [];
    if (file) {
      await api
        .uploadInvoice(expenseId, file)
        .then(onSaved)
        .catch((err: Error) => problems.push(`the receipt didn't upload (${err.message})`));
    }
    let unsent: MessagePreview[] = [];
    if (notify) {
      await api
        .notifyExpense(expenseId)
        .then((all) => (unsent = all.filter((m) => !m.sent)))
        .catch((err: Error) => problems.push(`the messages weren't sent (${err.message})`));
    }
    setSaving(false);
    if (problems.length) showToast(`Expense added, but ${problems.join(" and ")}.`, true);
    else showToast("Expense added.");
    if (unsent.length) setMessages(unsent);
    else onClose();
  }

  // Browsers block several pop-ups at once, so each person gets their own link to tap.
  if (messages) {
    return (
      <Modal
        key="messages"
        title="Tell everyone their share"
        onClose={onClose}
        onSubmit={onClose}
        footer={<button className="btn">Done</button>}
      >
        <p className="muted lead">Each button opens WhatsApp with the message ready to send.</p>
        <div className="rows">
          {messages.map((m) => (
            <div className="row" key={m.to_phone}>
              <span className="row-main">
                <span className="name">{m.to_name}</span>
                <span className="sub muted">{m.to_phone}</span>
              </span>
              <a
                className={`btn ${opened.has(m.to_phone) ? "quiet" : "soft"}`}
                href={m.whatsapp_url}
                target="_blank"
                rel="noreferrer"
                aria-label={`Message ${m.to_name} on WhatsApp`}
                onClick={() => setOpened((prev) => new Set(prev).add(m.to_phone))}
              >
                {opened.has(m.to_phone) ? "Opened" : "Message"}
              </a>
            </div>
          ))}
        </div>
      </Modal>
    );
  }

  return (
    <Modal
      key="form"
      title="Add expense"
      full
      dirty={dirty}
      busy={saving}
      error={error}
      onEdit={() => setError(null)}
      onClose={onClose}
      onSubmit={submit}
      footer={
        <button className="btn big" disabled={saving}>
          {saving ? "Adding…" : total > 0 ? `Add ${money(total)}` : "Add expense"}
        </button>
      }
    >
      <label className="field">
        <span>What was it for?</span>
        <input
          data-autofocus
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Dinner at Toit"
          maxLength={255}
        />
      </label>

      <div className="pair">
        <label className="field">
          <span>Amount</span>
          <span className="amount-input">
            <i aria-hidden="true">₹</i>
            <input
              type="number"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0"
              min="0"
              step="0.01"
            />
          </span>
        </label>
        <label className="field">
          <span>Who paid?</span>
          <select value={payerId} onChange={(e) => setPayerId(Number(e.target.value))}>
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="split-head">
        <h3>Split between</h3>
        <Segmented
          label="How to split"
          value={split}
          onChange={setSplit}
          options={[
            { value: "equal", label: "Equally" },
            { value: "custom", label: "By amount" },
          ]}
        />
      </div>
      <div className="people">
        {users.map((u) => {
          const on = selected.has(u.id);
          return (
            <div className={`person ${on ? "" : "off"}`} key={u.id}>
              <label>
                <input type="checkbox" checked={on} onChange={() => toggle(u.id)} />
                <Avatar id={u.id} name={u.name} />
                <span className="name">{u.name}</span>
              </label>
              {on && split === "equal" && <span className="muted">{money(equalShare)}</span>}
              {on && split === "custom" && (
                <input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="0.01"
                  placeholder="0"
                  aria-label={`${u.name}'s share in rupees`}
                  value={customAmounts[u.id] ?? ""}
                  onChange={(e) => setCustomAmounts((prev) => ({ ...prev, [u.id]: e.target.value }))}
                />
              )}
            </div>
          );
        })}
      </div>
      {split === "custom" && total > 0 && (
        <p className={`remaining ${left === 0 ? "good" : left < 0 ? "bad" : "muted"}`} role="status">
          {left === 0 ? "Everything is shared out." : left > 0 ? `${money(left)} left to share out` : `${money(-left)} too much`}
        </p>
      )}

      <details className="extras">
        <summary>Add a receipt or note</summary>
        <label className="field">
          <span>Receipt (photo or PDF)</span>
          <input type="file" accept="image/*,.pdf" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </label>
        <label className="field">
          <span>Note</span>
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
        </label>
      </details>

      <label className="check">
        <input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} />
        <span>
          Tell people their share on WhatsApp
          <small>Everyone in the split except {firstName(users.find((u) => u.id === payerId)?.name ?? "the payer")}, who paid.</small>
        </span>
      </label>
    </Modal>
  );
}
