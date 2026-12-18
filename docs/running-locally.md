# Running Madplan on your PC

Madplan runs only on your own Windows PC. It listens on `127.0.0.1:3000`, so nothing else on your
network can reach it. Phones reach it through **Tailscale**, which gives the PC a private HTTPS
address that only devices signed in to your tailnet can open. Nothing is published to the internet.
The one outside service the app calls is the Claude API, for recipe import.

## 1. One-time setup

1. **Node.js 24 LTS or newer**, from nodejs.org. npm comes with it.
2. In this folder:

   ```powershell
   npm ci
   npm run build
   ```

3. **Settings:** copy `.env.example` to `.env.local` and fill it in:
   - `OPENROUTER_API_KEY`: your OpenRouter key (openrouter.ai → Keys), needed for importing from photos,
     and from pages that have no recipe data. Importing from sites with recipe data works without it.
     The recipe text or photo goes to OpenRouter, which passes it to Claude. Each such import costs
     about $0.02–0.05 in OpenRouter credits with the default model.
   - `OPENROUTER_MODEL` (optional): another model, for example `anthropic/claude-sonnet-5.5` (about half the price).
   - `TAILNET_HOST`: the PC's tailnet name (see step 4), for example `mypc.tail1234.ts.net`.
   - `BACKUP_DIR` (optional): a OneDrive or USB folder for the nightly backup. The default is `data\backups`.

   After changing `.env.local`, run `npm run build` again and restart the service
   (`Restart-Service Madplan`).

## 2. Tailscale

1. Install Tailscale on the PC and on every phone that should use Madplan, and sign in to the same
   tailnet on all of them.
2. On the PC, publish the app inside the tailnet:

   ```powershell
   tailscale serve --bg --https=443 http://127.0.0.1:3000
   ```

   `tailscale serve status` shows the address, `https://<pc>.<tailnet>.ts.net`. Put that host name in
   `TAILNET_HOST`. Tailscale provides the HTTPS certificate, which phones need for copying the invite
   code and for taking photos.
3. **Leave Funnel off.** Don't run `tailscale funnel`: it would put the app on the public internet.

## 3. Run it as a service

From an **elevated** PowerShell (Run as administrator):

```powershell
winget install NSSM.NSSM          # once; then open a new PowerShell
.\scripts\install-service.ps1
```

This creates:

- the Windows service **Madplan**, which starts with Windows and restarts if it stops. Its log is
  `data\logs\service.log`.
- the scheduled task **Madplan nightly** at 03:00. It deletes recipe photos that no recipe uses, then
  backs up the database and photos. Its log is `data\logs\nightly.log`. If the PC was off at 03:00,
  the task runs at the next start.

You can run the script again at any time, for example after a `git pull` and `npm run build`.
`.\scripts\install-service.ps1 -Uninstall` removes both and leaves your data alone.

**Power settings:** the app is only reachable while the PC is on and awake. In *Settings → System →
Power*, set "When plugged in, put my device to sleep after" to *Never*, or to a time that suits you.

## 4. Everyday use

- Open `https://<pc>.<tailnet>.ts.net` on your phone. Add it to the home screen for quick access.
- The first person signs up and creates the household. In *Indstillinger*, share the invite link or
  code with the others.

## 5. Backups and restoring

`npm run backup` makes a backup by hand. Each backup is a folder named like `2026-12-17_030000`, holding
a consistent copy of the database (`app.db`). Photos are copied once into a shared `photos` folder next
to them. Backups older than 14 days are deleted.

To restore:

```powershell
Stop-Service Madplan
Copy-Item data\app.db data\app.db.before-restore      # keep the current one, just in case
Remove-Item data\app.db-wal, data\app.db-shm -ErrorAction SilentlyContinue
Copy-Item <BACKUP_DIR>\2026-12-17_030000\app.db data\app.db
Copy-Item <BACKUP_DIR>\photos\* data\photos -Recurse -Force
Start-Service Madplan
```

## 6. Forgotten password

There's no e-mail, so a password is reset on the PC:

```powershell
npm run reset-password -- <username>
```

It asks for the new password twice (the typing is hidden) and signs that person out everywhere.

## 7. Checklist after setup

Tick these off once on your PC and phone, and note the date.

| Check | How | Result |
|---|---|---|
| App starts with Windows | Restart the PC. Without signing in to the app, open `http://127.0.0.1:3000` on the PC. | ☐ Not yet run |
| Reachable from a phone away from home | Turn off Wi-Fi on the phone, keep Tailscale on, open `https://<pc>.<tailnet>.ts.net`. | ☐ Not yet run |
| Not reachable on the home network | From another device on your Wi-Fi, open `http://<PC's LAN IP>:3000`. It must **not** load. | ☐ Not yet run |
| Not reachable from the internet | `tailscale funnel status` says Funnel is off. | ☐ Not yet run |
| Invite code copy works on the phone | *Indstillinger* → tap the copy icon → paste somewhere. | ☐ Not yet run |
| Photo capture works on the phone | *Opskrifter* → *Importér* → *Tag foto*. | ☐ Not yet run |
| Nightly task ran | The next morning, check `data\logs\nightly.log` and the backup folder. | ☐ Not yet run |
