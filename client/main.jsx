import React, { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import axios from "axios";
import {
  Bug,
  Plus,
  Search,
  ArrowRight,
  CircleDot,
  CheckCircle2,
  Clock,
  Layers,
  X,
  LogOut,
} from "lucide-react";
import "./style.css";

import { selectIssues, priorities } from "./issues.mjs";

const statuses = ["Open", "In progress", "Resolved"];
const filters = ["All issues", ...statuses];
const icons = [Layers, CircleDot, Clock, CheckCircle2];
const api = axios.create({ baseURL: "/api", timeout: 12000 });
const brand = (
  <strong className="flex items-center gap-2 text-xl">
    <Bug size={30} className="bg-lime-300 rounded-lg p-1 text-black" />
    BugTrack
  </strong>
);

function App() {
  const [token, setToken] = useState(sessionStorage.token);
  const [register, setRegister] = useState(true);
  const [issues, setIssues] = useState([]);
  const [filter, setFilter] = useState("All issues");
  const [query, setQuery] = useState("");
  const [priority, setPriority] = useState("All");
  const [mine, setMine] = useState(false);
  const [editing, setEditing] = useState(null);
  const [conflict, setConflict] = useState(false);
  const [titleError, setTitleError] = useState(false);
  function edit(issue) {
    setTitleError(false);
    setEditing(issue);
  }
  const [error, fail] = useState("");
  const [busy, lock] = useState(false);
  const auth = { headers: { Authorization: "Bearer " + token } };
  function logout() {
    setConflict(false);
    sessionStorage.removeItem("token");
    setToken(null);
    setIssues([]);
    edit(null);
    setRegister(false);
    fail("");
    resetFilters();
  }
  function resetFilters() {
    setQuery("");
    setFilter(filters[0]);
    setPriority("All");
    setMine(false);
  }
  async function run(action) {
    lock(true);
    fail("");
    try {
      await action();
    } catch (e) {
      if (editing?._id && [404, 409, 428].includes(e.response?.status))
        setConflict(true);
      if (token && e.response?.status === 401) logout();
      fail(
        e.response?.data?.error ||
          "Cannot reach the API. Check your connection and retry.",
      );
    } finally {
      lock(false);
    }
  }
  useEffect(() => {
    if (token)
      run(async () => setIssues((await api.get("/issues", auth)).data));
  }, [token]);
  function submit(event) {
    event.preventDefault();
    if (busy || conflict) return;
    const data = Object.fromEntries(new FormData(event.currentTarget));
    if (token && typeof data.title === "string") {
      data.title = data.title.trim();
      if (!data.title) {
        setTitleError(true);
        event.currentTarget.elements.namedItem("title").focus();
        return;
      }
    }
    run(async () => {
      if (!token) {
        const response = await api.post(
          register ? "/register" : "/login",
          data,
        );
        sessionStorage.token = response.data.token;
        setToken(response.data.token);
      } else {
        if (editing._id) {
          const updated = await api.patch("/issues/" + editing._id, data, {
            headers: { ...auth.headers, "If-Match": `"${editing.__v}"` },
          });
          setIssues(
            issues.map((i) => (i._id === editing._id ? updated.data : i)),
          );
        } else {
          const created = await api.post("/issues", data, auth);
          setIssues([created.data, ...issues]);
          resetFilters();
        }
        edit(null);
      }
    });
  }
  function remove() {
    if (confirm("Permanently delete this issue?"))
      run(async () => {
        await api.delete("/issues/" + editing._id, {
          headers: { ...auth.headers, "If-Match": `"${editing.__v}"` },
        });
        setIssues(issues.filter((i) => i._id !== editing._id));
        edit(null);
      });
  }
  function reloadIssue() {
    if (!confirm("Discard local changes and load the latest issue?")) return;
    run(async () => {
      const { data } = await api.get("/issues", auth);
      const latest = data.find((item) => item._id === editing._id);
      setIssues(data);
      setConflict(false);
      edit(latest || null);
      if (!latest)
        fail("This issue was removed or is no longer shared with you.");
    });
  }
  const warning = error && (
    <p role="alert" className="text-red-700 my-3">
      {error}
    </p>
  );
  if (!token)
    return (
      <main className="login">
        <section className="pitch">
          {brand}
          <div>
            <small>ISSUE TRACKER</small>
            <h1>
              Report.
              <br />
              Track.
              <br />
              <span>Resolve.</span>
            </h1>
          </div>
          <div className="flex gap-2">
            {statuses.map((s, i) => (
              <aside key={s}>
                <b>0{i + 1}</b>
                {s}
              </aside>
            ))}
          </div>
        </section>
        <form onSubmit={submit} className="w-full max-w-sm m-auto p-6">
          <h2>{register ? "Create account" : "Welcome back"}</h2>
          <p>
            {register
              ? "Start your private issue tracker."
              : "Sign in to your issue tracker."}
          </p>
          <label>
            Email
            <input
              name="email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              required
            />
          </label>
          <label>
            Password
            <input
              name="password"
              type="password"
              autoComplete={register ? "new-password" : "current-password"}
              minLength={8}
              placeholder="At least 8 characters"
              required
            />
          </label>
          {warning}
          <button disabled={busy} className="primary w-full mt-6">
            {register ? "Create account" : "Sign in"}
            <ArrowRight size={18} />
          </button>
          <button
            disabled={busy}
            className="w-full mt-3"
            type="button"
            onClick={() => {
              setRegister(!register);
              fail("");
            }}
          >
            {register
              ? "Already registered? Sign in"
              : "New here? Create account"}
          </button>
        </form>
      </main>
    );
  const scoped = mine ? issues.filter((issue) => issue.assignedToMe) : issues;
  const { visible, counts } = selectIssues(scoped, filter, query, priority);
  const filtered = mine || filter !== filters[0] || query || priority !== "All";
  const statusOnly = editing?.isReporter === false;
  return (
    <>
      <header>
        {brand}
        <button disabled={busy} onClick={logout}>
          <LogOut size={16} />
          Sign out
        </button>
      </header>
      <main className="max-w-5xl mx-auto px-4 md:px-5 py-6 md:py-10">
        <div className="row">
          <h2>Overview</h2>
          <button className="primary" disabled={busy} onClick={() => edit({})}>
            <Plus size={18} />
            Report bug
          </button>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 my-7">
          {filters.map((s, n) => {
            const Icon = icons[n];
            return (
              <button
                key={s}
                className={"metric " + (s === filter ? "selected" : "")}
                aria-pressed={s === filter}
                onClick={() => setFilter(s)}
              >
                <span className="row">
                  {s}
                  <Icon size={18} />
                </span>
                <strong className="text-3xl">
                  {scoped.filter((i) => !n || i.status === s).length}
                </strong>
              </button>
            );
          })}
        </div>
        <section className="bg-white border border-gray-200 rounded-2xl p-5">
          <div className="row mb-4 flex-wrap">
            <div className="flex flex-wrap gap-3 items-center">
              <h3>{filter}</h3>
              <label className="mine">
                <input
                  type="checkbox"
                  checked={mine}
                  onChange={(e) => setMine(e.target.checked)}
                />
                Assigned to me
              </label>
            </div>
            <div className="search-field">
              <Search size={17} />
              <input
                aria-label="Search issues"
                placeholder="Search issues"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
          </div>
          <div
            className="priority-bar"
            role="group"
            aria-label="Filter by priority"
          >
            <span>Priority</span>
            {["All", ...priorities].map((level) => (
              <button
                key={level}
                aria-pressed={priority === level}
                onClick={() => setPriority(level)}
              >
                {level !== "All" && <i className={level} aria-hidden="true" />}
                {level} <span>{counts[level]}</span>
              </button>
            ))}
            {filtered && (
              <button className="reset" onClick={resetFilters}>
                Clear filters
              </button>
            )}
          </div>
          <span className="sr-only" role="status">
            {visible.length} matching issues
          </span>
          {!editing && warning}
          {visible.length > 0 && (
            <div className="issue-columns" aria-hidden="true">
              <span>Issue / assignee</span>
              <span>Priority</span>
              <span>Status</span>
            </div>
          )}
          {visible.map((i) => (
            <button className="issue" key={i._id} onClick={() => edit(i)}>
              <span className="flex-1 text-left wrap-anywhere">
                {i.title}
                <span className="block mt-1 text-xs font-normal text-gray-600">
                  {i.assignedToMe
                    ? "Assigned to you"
                    : i.assigneeEmail || "Unassigned"}
                </span>
              </span>
              <b data-level={i.priority}>{i.priority}</b>
              <span className="issue-status" data-status={i.status}>
                {i.status}
              </span>
              <ArrowRight size={16} />
            </button>
          ))}
          {!visible.length && (
            <p className="text-center py-12">
              {busy
                ? "Loading…"
                : issues.length
                  ? "No matching issues."
                  : "No issues yet. Report a bug to get started."}
            </p>
          )}
        </section>
      </main>
      {editing && (
        <dialog
          ref={(node) => {
            if (node && !node.open) node.showModal();
          }}
          onCancel={(e) => {
            e.preventDefault();
            if (!busy) {
              setConflict(false);
              edit(null);
              fail("");
            }
          }}
        >
          <form key={editing.__v} onSubmit={submit}>
            <div className="row">
              <h3>{editing._id ? "Issue details" : "Report a bug"}</h3>
              <button
                aria-label="Close"
                type="button"
                disabled={busy}
                onClick={() => {
                  setConflict(false);
                  edit(null);
                  fail("");
                }}
              >
                <X />
              </button>
            </div>
            <label>
              Title
              <input
                name="title"
                disabled={statusOnly}
                aria-invalid={titleError}
                aria-describedby="title-error"
                onInvalid={() => setTitleError(true)}
                onChange={(event) => {
                  if (event.target.value.trim()) setTitleError(false);
                }}
                defaultValue={editing.title}
                required
                maxLength={120}
              />
            </label>
            <div id="title-error" role="alert" className="text-sm text-red-700">
              {titleError && "Enter a title that contains more than spaces."}
            </div>
            <label>
              Description
              <textarea
                name="description"
                disabled={statusOnly}
                defaultValue={editing.description}
                rows={4}
                maxLength={3000}
              />
            </label>
            <label>
              Priority
              <select
                name="priority"
                disabled={statusOnly}
                defaultValue={editing.priority || "Medium"}
              >
                {priorities.map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
            </label>
            {statusOnly ? (
              <p>Assigned to you. You can change the status.</p>
            ) : (
              <label>
                Assignee email (optional)
                <input
                  type="email"
                  name="assigneeEmail"
                  defaultValue={editing.assigneeEmail || ""}
                  placeholder="teammate@example.com"
                  autoComplete="off"
                />
                <span className="block mt-2 text-xs font-normal text-gray-600">
                  This BugTrack account can read the issue and update status.
                  Clear to unassign.
                </span>
              </label>
            )}
            {editing._id && (
              <>
                <label>
                  Status
                  <select name="status" defaultValue={editing.status}>
                    {statuses.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </label>
                <p className="my-4">Activity · {editing.history.join(" → ")}</p>
              </>
            )}
            {warning}
            {conflict && (
              <button type="button" disabled={busy} onClick={reloadIssue}>
                Discard changes and reload
              </button>
            )}
            <div className="row mt-6">
              {editing._id && !statusOnly && (
                <button
                  className="text-red-700"
                  disabled={busy || conflict}
                  type="button"
                  onClick={remove}
                >
                  Delete
                </button>
              )}
              <button disabled={busy || conflict} className="primary ml-auto">
                Save issue
              </button>
            </div>
          </form>
        </dialog>
      )}
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
