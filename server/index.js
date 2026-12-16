const db = require("mongoose");
const createApp = require("./app");
const { randomBytes } = require("node:crypto");
if (require("node:fs").existsSync(".env")) process.loadEnvFile();
async function start() {
  let { MONGODB_URI, JWT_SECRET } = process.env;
  if (!MONGODB_URI) {
    const { MongoMemoryServer } = require("mongodb-memory-server-core");
    MONGODB_URI = (await MongoMemoryServer.create()).getUri();
    JWT_SECRET = randomBytes(32).toString("hex");
    console.warn(
      "Temporary database. Restarting clears all accounts and issues.",
    );
  }
  if (!JWT_SECRET || JWT_SECRET.length < 32)
    throw Error("Set JWT_SECRET (32+ characters)");
  await db.connect(MONGODB_URI);
  createApp(JWT_SECRET).listen(3001, "127.0.0.1", () =>
    console.log("API ready on port 3001"),
  );
}
start().catch((error) => {
  console.error("Startup failed:", error.name);
  process.exit(1);
});
