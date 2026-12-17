const request = require("supertest");
const db = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server-core");
const api = request(require("./app")("test-only-secret"));
let mongo;
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
before(async () => {
  mongo = await MongoMemoryServer.create();
  await db.connect(mongo.getUri());
  await db.model("User").init();
});
after(async () => {
  await db.disconnect();
  await mongo?.stop();
});
const credentials = { name: "Sam", email: "test@example.org", password: "test-password" };
test("signup requires a name and saves it for later email-only sign-in", async () => {
  const login = { email: "signup@example.org", password: credentials.password };
  for (const name of [undefined, "   ", 123, "x".repeat(61)]) {
    await api.post("/api/register").send({ ...login, name }).expect(400);
  }
  await api.post("/api/register").send({ ...login, name: "  Ana María  " }).expect(200);
  const { body } = await api.post("/api/login").send(login).expect(200);
  const profile = await api.get("/api/profile").set("Authorization", "Bearer " + body.token).expect(200);
  assert.equal(profile.body.name, "Ana María");
});
test("profile edits are private, persisted and limited to display fields", async () => {
  await api.get("/api/profile").expect(401);
  await api.patch("/api/profile").send({ name: "X" }).expect(401);
  async function register(email) {
    const { body } = await api
      .post("/api/register")
      .send({ ...credentials, email })
      .expect(200);
    return { Authorization: "Bearer " + body.token };
  }
  const email = "profile@example.org";
  const a = await register(email);
  const b = await register("separate@example.org");
  await api
    .patch("/api/profile")
    .set(a)
    .send({ name: "  Alex ", role: "ML student", bio: "Testing" })
    .expect(200);
  for (const invalid of [
    { email: "other@example.org" },
    { role: 1 },
    { bio: "x".repeat(241) },
    { hash: "x" },
    {},
  ])
    await api.patch("/api/profile").set(a).send(invalid).expect(400);
  assert.deepEqual((await api.get("/api/profile").set(a)).body, {
    email,
    name: "Alex",
    role: "ML student",
    bio: "Testing",
  });
  assert.equal((await api.get("/api/profile").set(b)).body.name, "Sam");
});
test("invalid patches leave the entire report and its history unchanged", async () => {
  const account = await api
    .post("/api/register")
    .send({ ...credentials, email: "validation@example.org" })
    .expect(200);
  const auth = { Authorization: "Bearer " + account.body.token };
  const report = {
    title: "  Original  ",
    description: "Details",
    priority: "Low",
  };
  const { body } = await api
    .post("/api/issues")
    .set(auth)
    .send(report)
    .expect(201);
  assert.equal(body.title, "Original");
  const path = "/api/issues/" + body._id;
  for (const patch of [
    {},
    { title: "Changed", bogus: 1 },
    { owner: "other" },
    [],
    { title: " \t " },
  ]) {
    await api.patch(path).set(auth).send(patch).expect(400);
  }
  const list = await api.get("/api/issues").set(auth).expect(200);
  assert.deepEqual(list.body, [body]);
  const result = await api
    .patch(path)
    .set(auth)
    .send({ title: "  Updated  " })
    .expect(200);
  assert.equal(result.body.title, "Updated");
});
test("assignment grants status access only and reassignment revokes it", async () => {
  async function account(name) {
    const { body } = await api
      .post("/api/register")
      .send({ ...credentials, email: name + "@example.org" })
      .expect(200);
    return { Authorization: "Bearer " + body.token };
  }
  const reporter = await account("reporter");
  const first = await account("first");
  const second = await account("second");
  const list = async (auth) =>
    (await api.get("/api/issues").set(auth).expect(200)).body;
  const report = {
    title: "Blank page",
    description: "Home",
    priority: "Medium",
  };
  await api
    .post("/api/issues")
    .set(reporter)
    .send({ ...report, assigneeEmail: "missing@example.org" })
    .expect(400);
  const { body } = await api
    .post("/api/issues")
    .set(reporter)
    .send({ ...report, assigneeEmail: " FIRST@example.org " })
    .expect(201);
  const path = "/api/issues/" + body._id;
  assert.equal(body.isReporter, true);
  assert.equal(body.assigneeEmail, "first@example.org");
  assert.equal((await list(first))[0].assignedToMe, true);
  assert.deepEqual(await list(second), []);
  for (const edit of [
    { title: "Changed" },
    { assigneeEmail: "" },
    { priority: "Low" },
  ])
    await api.patch(path).set(first).send(edit).expect(403);
  await api.delete(path).set(first).expect(403);
  await api.patch(path).set(first).send({ status: "In progress" }).expect(200);
  assert.equal((await list(reporter))[0].status, "In progress");
  await api
    .patch(path)
    .set(reporter)
    .set("If-Match", '"0"')
    .send({ status: "Open" })
    .expect(409);
  await api
    .patch(path)
    .set(reporter)
    .send({ assigneeEmail: "second@example.org" })
    .expect(200);
  assert.deepEqual(await list(first), []);
  await api.patch(path).set(first).send({ status: "Resolved" }).expect(404);
  assert.equal((await list(second))[0].isReporter, false);
  await api.patch(path).set(reporter).send({ assigneeEmail: "" }).expect(200);
  assert.deepEqual(await list(second), []);
  assert.deepEqual((await list(reporter))[0].history, [
    "Reported",
    "Assigned",
    "In progress",
    "Reassigned",
    "Unassigned",
  ]);
  const current = (await list(reporter))[0];
  await api
    .delete(path)
    .set(reporter)
    .set("If-Match", `"${current.__v}"`)
    .expect(204);
});
test("registration, duplicate email, login and private issue lifecycle", async () => {
  await api.get("/api/issues").expect(401);
  await api.post("/api/register").send(credentials).expect(200);
  await api.post("/api/register").send(credentials).expect(409);
  await api
    .post("/api/login")
    .send({ ...credentials, password: "incorrect" })
    .expect(401);
  const login = await api.post("/api/login").send(credentials).expect(200);
  const auth = { Authorization: "Bearer " + login.body.token };
  const issue = {
    title: "Mobile overflow",
    description: "At 320px",
    priority: "High",
  };
  await api
    .post("/api/issues")
    .set(auth)
    .send({ ...issue, title: " " })
    .expect(400);
  const created = await api
    .post("/api/issues")
    .set(auth)
    .send(issue)
    .expect(201);
  const path = "/api/issues/" + created.body._id;
  const other = await api
    .post("/api/register")
    .send({ ...credentials, email: "other@example.org" });
  await api
    .delete(path)
    .set("Authorization", "Bearer " + other.body.token)
    .expect(404);
  await api.patch(path).set(auth).send({ status: "Unknown" }).expect(400);
  await api.patch(path).set(auth).send({ status: "Resolved" }).expect(200);
  const list = await api.get("/api/issues").set(auth).expect(200);
  assert.deepEqual(list.body[0].history, ["Reported", "Resolved"]);
  await api
    .delete(path)
    .set(auth)
    .set("If-Match", `"${list.body[0].__v}"`)
    .expect(204);
  assert.deepEqual((await api.get("/api/issues").set(auth)).body, []);
});

test("deleting an outdated report preserves the assignee's update", async () => {
  async function register(email) {
    const { body } = await api
      .post("/api/register")
      .send({ ...credentials, email })
      .expect(200);
    return { Authorization: "Bearer " + body.token };
  }
  const owner = await register("author@example.org");
  const member = await register("developer@example.org");
  const { body } = await api
    .post("/api/issues")
    .set(owner)
    .send({
      title: "Checkout",
      description: "Mobile",
      priority: "High",
      assigneeEmail: "developer@example.org",
    })
    .expect(201);
  const path = "/api/issues/" + body._id;
  await api.delete(path).set(owner).expect(428);
  const updated = await api
    .patch(path)
    .set(member)
    .send({ status: "Resolved" })
    .expect(200);
  await api
    .delete(path)
    .set(owner)
    .set("If-Match", `"${body.__v}"`)
    .expect(409);
  const list = await api.get("/api/issues").set(owner).expect(200);
  assert.equal(list.body[0].status, "Resolved");
  await api
    .delete(path)
    .set(owner)
    .set("If-Match", `"${updated.body.__v}"`)
    .expect(204);
  await api.delete(path).set(owner).expect(404);
});
