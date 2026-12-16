// A separate loopback-only demo. Never load .env or use the Atlas database.
const { randomBytes } = require("node:crypto");
const express = require("express");
const db = require("mongoose");
const bcrypt = require("bcrypt");
const { MongoMemoryServer } = require("mongodb-memory-server-core");
const createApp = require("./app");

async function start() {
  const mongo = await MongoMemoryServer.create();
  await db.connect(mongo.getUri());
  const hash = await bcrypt.hash("DemoOnly123", 12);
  const [alex, sam] = await db
    .model("User")
    .create(
      ["alex", "sam"].map((name) => ({ email: name + "@example.org", hash })),
    );
  const reports = [
    [
      "Checkout button clipped on mobile",
      "High",
      "Open",
      alex,
      sam,
      "At 320px wide, the last word of the checkout button is cut off.",
    ],
    [
      "Search results reset after switching tabs",
      "Medium",
      "In progress",
      sam,
      alex,
      "Enter a query, switch tabs and return. The search field is empty.",
    ],
    [
      "Profile photo stretches on upload",
      "Low",
      "Resolved",
      alex,
      null,
      "Upload a landscape photo and check its aspect ratio.",
    ],
    [
      "Invoice PDF omits shipping costs",
      "High",
      "In progress",
      alex,
      alex,
      "Compare the invoice total with the order confirmation.",
    ],
    [
      "Duplicate notifications on refresh",
      "Medium",
      "Open",
      alex,
      null,
      "Refresh the inbox twice to reproduce.",
    ],
    [
      "Missing keyboard focus on filters",
      "Low",
      "Resolved",
      alex,
      sam,
      "Tab between filter buttons and check the focus ring.",
    ],
  ];
  for (const [
    title,
    priority,
    status,
    owner,
    assignee,
    description,
  ] of reports.reverse()) {
    await db.model("Issue").create({
      title,
      priority,
      status,
      description,
      owner: owner._id,
      assignee: assignee?._id,
      assigneeEmail: assignee?.email,
      history: [
        "Reported",
        ...(assignee ? ["Assigned"] : []),
        ...(status === "Open" ? [] : [status]),
      ],
    });
  }
  const app = createApp(randomBytes(32).toString("hex"));
  app.use(express.static("client/dist"));
  app.listen(4189, "127.0.0.1", () => {
    console.log("Temporary demo at http://127.0.0.1:4189");
    console.log(
      "Sign in as alex@example.org or sam@example.org with DemoOnly123",
    );
  });
}

start().catch((error) => {
  console.error("Demo failed:", error.name);
  process.exit(1);
});
