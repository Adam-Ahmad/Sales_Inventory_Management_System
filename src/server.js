const http = require("http");
const config = require("./config/env");
const db = require("./config/db");
const createApp = require("./app");

const app = createApp();
const server = http.createServer(app);

let shuttingDown = false;

async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;

  console.log(
    JSON.stringify({
      level: "info",
      event: "shutdown_initiated",
      signal,
      timestamp: new Date().toISOString(),
    }),
  );

  const forceExit = setTimeout(() => {
    console.error("Forced exit after shutdown timeout");
    process.exit(1);
  }, 10_000);
  forceExit.unref();

  server.close(async () => {
    try {
      await db.close();
      console.log(
        JSON.stringify({
          level: "info",
          event: "shutdown_complete",
          timestamp: new Date().toISOString(),
        }),
      );
      process.exit(0);
    } catch (err) {
      console.error("Error closing DB pool:", err.message);
      process.exit(1);
    }
  });
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));

process.on("unhandledRejection", (reason) => {
  console.error(
    JSON.stringify({
      level: "error",
      event: "unhandled_rejection",
      reason: reason instanceof Error ? reason.message : String(reason),
      timestamp: new Date().toISOString(),
    }),
  );
});

process.on("uncaughtException", (err) => {
  console.error(
    JSON.stringify({
      level: "fatal",
      event: "uncaught_exception",
      message: err.message,
      stack: err.stack,
      timestamp: new Date().toISOString(),
    }),
  );
  shutdown("uncaughtException");
});

server.listen(config.port, () => {
  console.log(
    JSON.stringify({
      level: "info",
      event: "server_started",
      url: `http://localhost:${config.port}`,
      environment: config.nodeEnv,
      timestamp: new Date().toISOString(),
    }),
  );
});
