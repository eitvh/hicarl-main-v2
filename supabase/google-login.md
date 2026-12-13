# Google login for hicarl.

Use the same Google web client as Cloudbreakr and the Supabase Google provider. Register each homepage used for sign-in in Google Auth Platform → Clients → Authorized redirect URIs. Keep the existing Supabase and Cloudbreakr callbacks.

- `http://localhost:5173/` for Vite development
- `https://www.hicarl.dev/` for the canonical site
- `https://hicarl.dev/` only if serving the site at the bare domain too

Keep GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET on the server in .env locally and in Vercel for production. The homepage posts the returned code and state to /api/google. Supabase verifies the Google ID token with a nonce and issues the session. On hosts without direct sign-in, the same Google button uses the original Supabase redirect flow. Both paths use the same owner and backup checks. No SQL or key rotation is required for this change.
