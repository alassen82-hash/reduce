// Owner-only password reset, run on the PC (AC-1c):
//   npm run reset-password -- <username>
import { createInterface } from "node:readline";
import { Writable } from "node:stream";
import { resetPassword } from "@/server/accounts";

// one readline for both questions; typed characters are not echoed
let muted = false;
const output = new Writable({
  write(chunk, _enc, cb) {
    if (!muted) process.stdout.write(chunk);
    cb();
  },
});
const rl = createInterface({ input: process.stdin, output, terminal: process.stdin.isTTY ?? false });

// lines can arrive before they're asked for (e.g. piped input), so queue them
const pending: string[] = [];
const waiting: ((line: string) => void)[] = [];
rl.on("line", (line) => {
  const next = waiting.shift();
  if (next) next(line);
  else pending.push(line);
});

function askHidden(question: string): Promise<string> {
  process.stdout.write(question);
  muted = true;
  return new Promise((resolve) => {
    const done = (answer: string) => {
      muted = false;
      process.stdout.write("\n");
      resolve(answer);
    };
    const queued = pending.shift();
    if (queued !== undefined) done(queued);
    else waiting.push(done);
  });
}

async function main(): Promise<number> {
  const username = process.argv[2];
  if (!username) {
    console.error("Brug: npm run reset-password -- <brugernavn>");
    return 2;
  }
  const password = await askHidden(`Ny adgangskode til ${username}: `);
  const again = await askHidden("Gentag adgangskoden: ");
  if (password !== again) {
    console.error("Adgangskoderne er ikke ens. Intet er ændret.");
    return 1;
  }
  const res = await resetPassword(username, password);
  if (!res.ok) {
    console.error(res.error === "unknown-user" ? `Ukendt brugernavn: ${username}` : "Adgangskoden skal være mindst 8 tegn.");
    return 1;
  }
  console.log(`Adgangskoden for ${username} er ændret, og brugeren er logget ud på alle enheder.`);
  return 0;
}

main()
  .then((code) => {
    rl.close();
    process.exit(code);
  })
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
