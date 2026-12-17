import React, { useState } from "react";
import { X, Check, LogOut } from "lucide-react";

export function Signal() {
  return (
    <svg className="signal" viewBox="-260 -260 520 520" aria-hidden="true">
      <g fill="none" stroke="currentColor" strokeWidth="1.1">
        {Array.from({ length: 96 }, (_, i) => {
          const angle = (i * Math.PI) / 48;
          return (
            <ellipse
              key={i}
              rx={92 + 31 * Math.sin(3 * angle)}
              ry="51"
              cx="113"
              transform={`rotate(${i * 3.75}) rotate(${i * 1.875} 113 0)`}
            />
          );
        })}
      </g>
    </svg>
  );
}

export function Avatar({ profile }) {
  const words = (profile.name || profile.email.split("@")[0])
    .split(/[ ._-]+/)
    .filter(Boolean);
  return (
    <span className="avatar" aria-hidden="true">
      {words
        .slice(0, 2)
        .map((word) => Array.from(word)[0])
        .join("")
        .toUpperCase() || "B"}
    </span>
  );
}

export function Profile({
  profile,
  busy,
  warning,
  save,
  close,
  logout,
  issues,
}) {
  const [draft, setDraft] = useState(profile);
  function field(key, maxLength = 60) {
    return {
      maxLength,
      value: draft[key],
      onChange: (e) => setDraft({ ...draft, [key]: e.target.value }),
    };
  }
  const { name, role, bio } = draft;
  return (
    <dialog
      aria-labelledby="profile-heading"
      ref={(node) => {
        if (node && !node.open) node.showModal();
      }}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) close();
      }}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (!busy) save({ name, role, bio });
        }}
      >
        <div className="row">
          <h3 id="profile-heading">My profile</h3>
          <button
            type="button"
            aria-label="Close profile"
            disabled={busy}
            onClick={close}
          >
            <X size={20} />
          </button>
        </div>
        <div className="identity">
          <Avatar profile={draft} />
          <div>
            <strong>{name.trim() || "My account"}</strong>
            <div>{profile.email}</div>
            <div>
              {issues.filter((i) => i.isReporter).length} reported ·{" "}
              {issues.filter((i) => i.assignedToMe).length} assigned to me
            </div>
          </div>
        </div>
        <label>
          Display name
          <input
            autoComplete="name"
            placeholder="Your name"
            {...field("name")}
          />
        </label>
        <label>
          Role
          <input placeholder="e.g. AI & ML student" {...field("role")} />
        </label>
        <label>
          Bio<span className="float-right font-normal">{bio.length}/240</span>
          <textarea
            rows={3}
            placeholder="What are you working on?"
            {...field("bio", 240)}
          />
        </label>
        {warning}
        <div className="row mt-6">
          <button type="button" disabled={busy} onClick={logout}>
            <LogOut size={16} />
            Sign out
          </button>
          <button className="primary" disabled={busy}>
            <Check size={16} />
            {busy ? "Saving…" : "Save profile"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
