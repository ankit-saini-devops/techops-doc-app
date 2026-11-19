# TechOps Documentation Portal

A learning-oriented full-stack portal: React + Vite frontend, Node.js/Express REST API, SQLite persistence, JWT authentication, Nginx reverse proxy, and PM2 process supervision. Target deployment: Ubuntu 24.04 on AWS EC2.

## Architecture

```text
Browser
  | HTTP :80 / HTTPS :443
  v
Nginx
  |-- /              -> /var/www/techops-portal (React static build)
  |-- /api/*         -> http://127.0.0.1:3000 (Express)
                              |
                              v
                         SQLite database
```

Nginx is the only public application entry point. Node listens on loopback port 3000 and should not be exposed in the EC2 security group.

## Repository layout

- `frontend/` React application built with Vite
- `backend/` Express API, SQLite database and seed script
- `deployment/nginx/` Nginx virtual-host configuration
- `deployment/ecosystem.config.cjs` PM2 process definition

## Requirements

- Node.js 20 LTS or newer, npm
- Ubuntu 24.04 for the EC2 deployment
- Nginx and PM2 on the server

## Run locally

Open two terminals from the repository root.

### 1. Backend

```bash
cd backend
cp .env.example .env
# Replace JWT_SECRET with a unique random value (at least 32 characters).
openssl rand -hex 32
npm install
npm run seed
npm run dev
```

Put the generated value into `backend/.env`. API health check: `curl http://127.0.0.1:3000/api/health`.

### 2. Frontend

```bash
cd frontend
npm install
npm run dev
```

Open the Vite URL shown in the terminal (normally http://localhost:5173). Vite proxies `/api` requests to the backend on port 3000.

### Demo accounts

- Administrator: `admin@example.com` / `Admin@12345`
- Read-only user: `user@example.com` / `User@12345`

These are demonstration credentials only. Change/remove them before exposing the app to the public internet. The seed script uses INSERT OR IGNORE, so re-running it does not reset an existing account password.

## API reference

All endpoints except login and health require `Authorization: Bearer <accessToken>`.

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| GET | `/api/health` | Public | API health |
| POST | `/api/auth/login` | Public | Get JWT access token |
| GET | `/api/auth/me` | Authenticated | Current identity |
| GET | `/api/dashboard/stats` | Authenticated | Portal counts |
| GET | `/api/docs` | Authenticated | List documents |
| GET | `/api/docs/:id` | Authenticated | Get one document |
| POST | `/api/docs` | Admin | Create document |
| PUT | `/api/docs/:id` | Admin | Update document |
| DELETE | `/api/docs/:id` | Admin | Delete document |
| GET | `/api/users` | Admin | List users |

### Test with curl

Login and capture the token:

```bash
TOKEN=$(curl -sS -X POST http://localhost:3000/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"admin@example.com","password":"Admin@12345"}' | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>process.stdout.write(JSON.parse(s).accessToken))')
```

Use it to call protected endpoints:

```bash
curl -sS http://localhost:3000/api/docs -H "Authorization: Bearer $TOKEN"
curl -sS http://localhost:3000/api/dashboard/stats -H "Authorization: Bearer $TOKEN"
curl -sS http://localhost:3000/api/users -H "Authorization: Bearer $TOKEN"
```

Create a document:

```bash
curl -X POST http://localhost:3000/api/docs \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"title":"Incident response","category":"Operations","content":"Record impact, timeline, mitigation and follow-up actions."}'
```

## Deploy to AWS EC2 (Ubuntu 24.04)

### 1. EC2 networking

In the instance security group:
- SSH TCP 22: allow only your trusted source IP, or avoid opening SSH and use AWS Systems Manager Session Manager when the instance is configured for it.
- HTTP TCP 80: allow the intended client networks (commonly 0.0.0.0/0 for a public demo).
- HTTPS TCP 443: allow when TLS is configured.
- Do **not** add an inbound rule for TCP 3000.

Use an IAM instance role with the required Systems Manager permissions if connecting through Session Manager. The instance also needs the SSM Agent and outbound connectivity to Systems Manager endpoints.

### 2. Connect to the instance

Use one of the methods enabled for your instance:
- SSH from your workstation: `ssh -i /path/to/key.pem ubuntu@EC2_PUBLIC_IP`
- EC2 Instance Connect from the AWS console (if supported/configured)
- Systems Manager: AWS Console → Systems Manager → Session Manager → Start session

The Linux login user for standard Ubuntu EC2 images is normally `ubuntu`.

### 3. Install packages

```bash
sudo apt update
sudo apt upgrade -y
sudo apt install -y nginx git curl build-essential python3
```

Install Node.js 20 LTS using the official NodeSource setup for Ubuntu 24.04 or an approved organization package source. Verify:

```bash
node --version
npm --version
nginx -v
```

Install PM2:

```bash
sudo npm install -g pm2
pm2 --version
```

### 4. Clone the repository

```bash
sudo mkdir -p /opt/techops-portal
sudo chown -R ubuntu:ubuntu /opt/techops-portal
git clone https://github.com/ankit-saini-devops/demo-app.git /opt/techops-portal
cd /opt/techops-portal
```

If the repository is private, configure GitHub access securely (prefer a fine-grained read-only deploy key or a short-lived credential helper). Never put a personal access token in a clone URL, shell history, README, or source file.

### 5. Configure and start the backend

```bash
cd /opt/techops-portal/backend
cp .env.example .env
nano .env
```

Set a unique secret:

```bash
openssl rand -hex 32
```

Paste the generated value as JWT_SECRET. For this same-server Nginx setup, leave CORS_ORIGIN unset or set it to the exact frontend origin. Keep the file private:

```bash
chmod 600 .env
npm install
npm run seed
```

The first npm install creates package-lock.json. Keep that lockfile in Git for repeatable deployments; if it is not present yet, run `npm install` once instead of `npm install`.

Start under PM2:

```bash
cd /opt/techops-portal
pm2 start deployment/ecosystem.config.cjs
pm2 save
pm2 startup
```

Run the exact sudo command printed by `pm2 startup`, then run `pm2 save` again. Verify the local API:

```bash
curl http://127.0.0.1:3000/api/health
pm2 status
pm2 logs techops-portal-api --lines 50
```

### 6. Build and publish the frontend

```bash
cd /opt/techops-portal/frontend
npm install
npm run build
sudo mkdir -p /var/www/techops-portal
sudo rsync -a --delete dist/ /var/www/techops-portal/
sudo chown -R www-data:www-data /var/www/techops-portal
```

### 7. Configure Nginx

```bash
sudo cp /opt/techops-portal/deployment/nginx/techops-portal.conf /etc/nginx/sites-available/techops-portal
sudo ln -sfn /etc/nginx/sites-available/techops-portal /etc/nginx/sites-enabled/techops-portal
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t
sudo systemctl enable nginx
sudo systemctl reload nginx
```

Browse to `http://EC2_PUBLIC_IP`. For a production hostname, set `server_name` to the domain and configure TLS (for example, Certbot with a valid DNS record) before accepting credentials over the public internet.

## Updating after a GitHub push

```bash
cd /opt/techops-portal
git pull --ff-only
cd backend && npm install
cd ../frontend && npm install && npm run build
sudo rsync -a --delete dist/ /var/www/techops-portal/
pm2 restart techops-portal-api
sudo nginx -t && sudo systemctl reload nginx
```

If package-lock.json is not committed yet, use npm install until the lockfiles have been generated and committed.

## Troubleshooting checklist

- Site returns 502: `sudo systemctl status nginx`, `pm2 status`, `pm2 logs techops-portal-api`, `curl http://127.0.0.1:3000/api/health`.
- Site returns 403/404: check Nginx root, ownership, build output, enabled site and `sudo nginx -t`.
- Login returns 401: verify seeded account, password, system time, JWT_SECRET and token expiry.
- API cannot open SQLite: check backend working directory, DB_PATH, directory ownership and free disk space.
- API works locally but not through Nginx: inspect `/var/log/nginx/error.log` and access log; confirm proxy path and loopback listener.
- Check host health: `df -h`, `free -h`, `uptime`, `top`, `systemctl --failed`.

## Security and production notes

This is a training demo, not a fully hardened production identity platform. Before production use: replace demo credentials, use HTTPS, store secrets outside Git with restrictive permissions or a secret manager, add rate limiting and audit logging, implement account lifecycle/password reset and token revocation, validate all input, configure backups and restore tests for SQLite, and establish patching/monitoring. Browser localStorage is used for this demo's access token; evaluate an HttpOnly Secure SameSite cookie design for a real application. Never expose port 3000 to the internet.


## Optional OneDrive links on documentation records

Administrators can now paste an optional OneDrive or SharePoint sharing URL when creating or editing a documentation record. The URL is stored in the SQLite `docs.onedrive_url` column, returned by `GET /api/docs` and `GET /api/docs/:id`, and shown as an **Open OneDrive file or folder** link in the portal.

The API accepts the optional `onedrive_url` field on `POST /api/docs` and `PUT /api/docs/:id`. It must be a valid HTTP or HTTPS URL no longer than 2048 characters. Send `null` or an empty string to clear it. Example request body:

```json
{
  "title": "Linux server troubleshooting",
  "category": "Linux",
  "content": "Operational notes and commands...",
  "onedrive_url": "https://1drv.ms/..."
}
```

**Important:** this first iteration saves and opens the sharing link; it does not download, preview, index, or read the OneDrive file inside the portal. Anyone opening the link must already have permission in Microsoft OneDrive/SharePoint. Do not paste links that grant broad public access unless that is intentional.

### Deploy this update to the existing EC2 instance

The SQLite startup migration adds `docs.onedrive_url` to an existing database without dropping existing documentation. After pulling the latest code, restart the backend and rebuild the frontend:

```bash
cd /opt/techops-portal
git pull --ff-only
cd backend && npm install
cd ../frontend && npm install && npm run build
sudo rsync -a --delete dist/ /var/www/techops-portal/
pm2 restart techops-portal-api
pm2 logs techops-portal-api --lines 30
```

The database migration runs when the backend starts. Check the backend logs for any migration error before testing the form.
