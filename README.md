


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
