# React + Vite

## Supabase setup

1. Copy `.env.example` to `.env.local` and set `VITE_SUPABASE_URL` and
   `VITE_SUPABASE_ANON_KEY` to the project's Supabase URL and publishable key.
2. Apply the SQL files in `supabase/migrations/` to the Supabase project in
   filename order (for example, with the Supabase SQL Editor).
3. Ensure Realtime is enabled for the tables added by the schema migration. It
   adds the feed, forum, and news tables to `supabase_realtime`.

The app uses Supabase Auth for accounts and profiles, and Supabase tables for
maps, votes, reviews, forum threads, replies, and news. Keep service-role keys
out of the browser; the client only uses the publishable key.

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.
