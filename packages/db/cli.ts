import { migrate, seed } from "./bootstrap";
import { pool } from "./core";
try {
  const command = process.argv[2];
  if (command === "migrate") await migrate();
  else if (command === "seed") await seed();
  else throw new Error("INVALID_COMMAND");
  console.log("shero_dev", command, "ok");
} finally {
  await pool.end();
}
