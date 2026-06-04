// Idea and script by Andreas Hagi (instagram.com/hagiandreas)
const fs = require("fs");
const path = require("path");
const cfg = path.join(__dirname, "config.json");
try {
  const c = JSON.parse(fs.readFileSync(cfg, "utf8"));
  process.stdout.write(String(c.port || 8080));
} catch {
  process.stdout.write("8080");
}
