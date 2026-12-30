# True Beauty AI

Mobile-first web app: selfie in, personal style guide out. Plan: [docs/plan.md](docs/plan.md).

```sh
npm run dev        # local server
npm run typecheck
npm test           # no external services needed
npm run build      # static site in dist/
```

Run `npm ci` first. Needs Node 26.

## Connect a real Supabase project (operator only)

1. Create a project at supabase.com.
2. In Authentication settings, turn on anonymous sign-ins.
3. Run `supabase/migrations/20261231000000_init.sql` in the SQL editor.
4. Copy `.env.example` to `.env.local`, fill in the project URL and anon key, and restart `npm run dev`.

The bot check on sign-in is not built yet, so do not publish the app with anonymous sign-ins on.
