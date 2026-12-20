# SkillSwap 15

Mobile-first React + Vite skill-exchange app.

## Run locally
```bash
npm install
cp .env.example .env.local
npm run dev
```

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in `.env.local`.

## Supabase setup
1. Open the Supabase SQL Editor for your project.
2. Run the complete script in `supabase/schema.sql`.
3. In Supabase Dashboard, open Authentication settings and enable **Anonymous Sign-Ins**. The MVP uses a persistent anonymous account per browser; email / Google login is not implemented yet.
4. In Project Settings → API, copy the Publishable key into `VITE_SUPABASE_PUBLISHABLE_KEY`.

## Vercel setup
In Vercel → Project → Settings → Environment Variables, add:
- `VITE_SUPABASE_URL` = `https://lmigfspqijodvebymfai.supabase.co`
- `VITE_SUPABASE_PUBLISHABLE_KEY` = your Supabase publishable key

Apply to Production (and Preview if needed), save, then redeploy.

## Current backend scope
- Supabase anonymous authentication with a persistent browser session.
- Profiles, skill tags, Time Coin balance, and shared requests stored in Supabase.
- Database RPCs debit one coin when publishing, let another user claim an open request, and award one coin when the helper completes it.
- Row Level Security is enabled for profiles and requests.
- Request feed uses Supabase Realtime.

The session chat is still a local demo and does not sync between users. Email / Google authentication, file uploads, moderation, dispute handling, and robust session recovery are not implemented. Test the coin flow with separate browser profiles before inviting users.
