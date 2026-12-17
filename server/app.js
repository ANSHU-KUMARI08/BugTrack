const express = require("express");
const db = require("mongoose");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");

const User = db.model("User", {
  email: { type: String, unique: true, required: true },
  hash: { type: String, required: true },
  name: { type: String, trim: true, maxlength: 60, default: "" },
  role: { type: String, trim: true, maxlength: 60, default: "" },
  bio: { type: String, trim: true, maxlength: 240, default: "" },
});
const Issue = db.model(
  "Issue",
  new db.Schema(
    {
      owner: { type: db.ObjectId, required: true, index: true },
      assignee: { type: db.ObjectId, index: true },
      assigneeEmail: String,
      title: { type: String, trim: true, required: true, maxlength: 120 },
      description: { type: String, maxlength: 3000 },
      priority: {
        type: String,
        enum: ["Low", "Medium", "High"],
        required: true,
      },
      status: {
        type: String,
        enum: ["Open", "In progress", "Resolved"],
        default: "Open",
        required: true,
      },
      history: [String],
    },
    { timestamps: true, optimisticConcurrency: true },
  ),
);

const editableFields = ["title", "description", "priority", "status"];
const patchFields = new Set([...editableFields, "assigneeEmail"]);

function accessibleBy(id) {
  return { $or: [{ owner: id }, { assignee: id }] };
}

function present(issue, viewer) {
  const { owner, assignee, ...fields } = issue.toObject();
  return {
    ...fields,
    isReporter: owner.equals(viewer),
    assignedToMe: !!assignee?.equals(viewer),
  };
}

async function assign(issue, email) {
  if (typeof email !== "string") return false;
  const address = email.trim().toLowerCase();
  if (address === (issue.assigneeEmail || "")) return true;
  const user = address
    ? await User.findOne({ email: address }).select("_id")
    : null;
  if (address && !user) return false;
  const event = issue.assignee ? "Reassigned" : "Assigned";
  issue.assignee = user?._id;
  issue.assigneeEmail = address || undefined;
  issue.history.push(user ? event : "Unassigned");
  return true;
}

module.exports = function createApp(secret) {
  const app = express();
  app.use(express.json({ limit: "32kb" }));
  app.post(["/api/register", "/api/login"], async (req, res) => {
    const { email, password } = req.body || {};
    if (
      typeof email !== "string" ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      typeof password !== "string" ||
      password.length < 8 ||
      Buffer.byteLength(password) > 72
    )
      return res.status(400).json({
        error:
          "Enter a valid email and a password of 8 characters or more (max 72 bytes).",
      });
    const address = email.toLowerCase();
    let user;
    if (req.path === "/api/register") {
      const name = typeof req.body.name === "string" ? req.body.name.trim() : "";
      if (!name || name.length > 60)
        return res.status(400).json({ error: "Enter a name of 1 to 60 characters." });
      user = await User.create({
        name,
        email: address,
        hash: await bcrypt.hash(password, 12),
      });
    } else {
      user = await User.findOne({ email: address });
      if (!user || !(await bcrypt.compare(password, user.hash)))
        return res.status(401).json({ error: "Incorrect email or password." });
    }
    res.json({
      token: jwt.sign({ sub: user.id }, secret, { expiresIn: "8h" }),
    });
  });

  app.use(["/api/issues", "/api/profile"], (req, res, next) => {
    try {
      req.owner = jwt.verify(
        req.get("Authorization")?.split(" ")[1],
        secret,
      ).sub;
    } catch {
      return res.status(401).json({ error: "Please sign in again." });
    }
    next();
  });
  const publicFields = "email name role bio -_id";
  app.get("/api/profile", async (req, res) => {
    const profile = await User.findById(req.owner).select(publicFields);
    if (!profile)
      return res.status(401).json({ error: "Please sign in again." });
    res.json(profile);
  });
  app.patch("/api/profile", async (req, res) => {
    const changes = req.body || {};
    const keys = Object.keys(changes);
    if (
      !keys.length ||
      keys.some(
        (key) =>
          !["name", "role", "bio"].includes(key) ||
          typeof changes[key] !== "string" ||
          changes[key].trim().length > (key === "bio" ? 240 : 60),
      )
    )
      return res
        .status(400)
        .json({
          error: "Use up to 60 characters for name and role and 240 for bio.",
        });
    const profile = await User.findByIdAndUpdate(
      req.owner,
      { $set: changes },
      { returnDocument: "after", runValidators: true },
    ).select(publicFields);
    if (!profile)
      return res.status(401).json({ error: "Please sign in again." });
    res.json(profile);
  });
  app.get("/api/issues", async (req, res) => {
    const issues = await Issue.find(accessibleBy(req.owner)).sort({
      createdAt: -1,
    });
    res.json(issues.map((issue) => present(issue, req.owner)));
  });
  app.post("/api/issues", async (req, res) => {
    const { title, description, priority } = req.body || {};
    if (typeof title !== "string" || typeof description !== "string")
      return res
        .status(400)
        .json({ error: "Provide a title and description." });
    const issue = new Issue({
      title,
      description,
      priority,
      owner: req.owner,
      history: ["Reported"],
    });
    if (!(await assign(issue, req.body.assigneeEmail ?? "")))
      return res.status(400).json({
        error: "Enter a registered BugTrack email or leave it blank.",
      });
    res.status(201).json(present(await issue.save(), req.owner));
  });
  app.use("/api/issues/:id", async (req, res, next) => {
    const id = req.params.id;
    req.issue =
      db.isObjectIdOrHexString(id) &&
      (await Issue.findOne({ _id: id, ...accessibleBy(req.owner) }));
    if (!req.issue) return res.status(404).json({ error: "Issue not found." });
    next();
  });
  app.patch("/api/issues/:id", async (req, res) => {
    const issue = req.issue;
    const body = req.body || {};
    const keys = Object.keys(body);
    if (
      Array.isArray(body) ||
      !keys.length ||
      keys.some((key) => !patchFields.has(key))
    )
      return res
        .status(400)
        .json({ error: "Send one or more editable issue fields only." });
    if (req.get("If-Match") && req.get("If-Match") !== `"${issue.__v}"`)
      return res
        .status(409)
        .json({ error: "Issue changed. Refresh and try again." });
    if (!issue.owner.equals(req.owner) && keys.some((key) => key !== "status"))
      return res
        .status(403)
        .json({ error: "Assignees can only change status." });
    if (
      Object.hasOwn(body, "assigneeEmail") &&
      !(await assign(issue, body.assigneeEmail))
    )
      return res.status(400).json({
        error: "Enter a registered BugTrack email or leave it blank.",
      });
    for (const key of editableFields) {
      if (!Object.hasOwn(req.body || {}, key)) continue;
      if (typeof req.body[key] !== "string")
        return res.status(400).json({ error: "Invalid field." });
      issue[key] = req.body[key];
      if (issue.isModified(key))
        issue.history.push(key === "status" ? issue.status : "Updated " + key);
    }
    res.json(present(await issue.save(), req.owner));
  });
  app.delete("/api/issues/:id", async (req, res) => {
    if (!req.issue.owner.equals(req.owner))
      return res
        .status(403)
        .json({ error: "Only the reporter can delete this issue." });
    const version = req.get("If-Match");
    if (!version)
      return res
        .status(428)
        .json({ error: "Refresh the issue before deleting it." });
    const { _id, __v } = req.issue;
    // Check again in the write so an update after the middleware read also wins.
    if (
      version !== `"${__v}"` ||
      !(await Issue.deleteOne({ _id, owner: req.owner, __v })).deletedCount
    )
      return res
        .status(409)
        .json({ error: "Issue changed. Nothing was deleted." });
    res.sendStatus(204);
  });
  app.use((err, req, res, next) => {
    if (err.name === "VersionError")
      return res
        .status(409)
        .json({ error: "Issue changed. Refresh and try again." });
    if (err.code === 11000)
      return res.status(409).json({ error: "Email already registered." });
    if (
      err.name === "ValidationError" ||
      err.status === 400 ||
      err.status === 413
    )
      return res
        .status(400)
        .json({ error: "Check the title, description, priority and status." });
    res.status(500).json({ error: "Unable to complete request." });
  });
  return app;
};
