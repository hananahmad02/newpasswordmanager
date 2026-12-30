# Password Security Analyzer & Generator

A minimal white-theme password utility with:

- Password strength analyzer
- Strength indicators, weakness detection and security recommendations
- Secure password generator with length and character-set options
- Secure user accounts (registration, login, logout)
- Saved generator preferences per user
- PostgreSQL/Supabase database (Users and Security_Preferences tables)

Analyzed and generated passwords are never stored. Only user email, a password hash, and generator preferences are persisted.

## Tech Stack

- React + Vite (frontend)
- Node.js/Express-compatible serverless functions (backend)
- PostgreSQL or Supabase (database)
- Node built-in `crypto` (scrypt password hashing and secure sessions)

## Local Development

1. Copy `.env.example` to `.env` and set `DATABASE_URL`.
2. Install dependencies:
   ```bash
   npm install
   ```
3. Create the database tables:
   ```bash
   npm run migrate
   ```
4. Start development:
   ```bash
   npm run dev
   ```
5. Open `http://localhost:5173`.

## API

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/health` | Database health check |
| `POST` | `/api/analyze` | Analyze a password |
| `POST` | `/api/generate` | Generate a secure password |
| `POST` | `/api/auth/register` | Create account |
| `POST` | `/api/auth/login` | Sign in |
| `POST` | `/api/auth/logout` | Sign out |
| `GET` | `/api/auth/me` | Get current user and preferences |
| `GET` | `/api/preferences` | Get saved generator settings |
| `PUT` | `/api/preferences` | Save generator settings |

## Deploy to Vercel

1. Push the project to GitHub.
2. Import the repository into Vercel.
3. Add environment variable `DATABASE_URL` using a PostgreSQL or Supabase connection string.
4. Run the schema once against the database:
   ```bash
   npm run migrate
   ```
5. Deploy.

The Vercel build uses `npm run build` and serves the frontend from `dist` while the API runs from `/api`.
