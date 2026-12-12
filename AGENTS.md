<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Wavelo (migrated app, formerly Nova)
- The chat app lives in src/nova and renders from src/routes/index.tsx with ssr:false, because session, theme and realtime are browser-only.
- The avatars bucket is private (workspace blocks public buckets); show avatars, banners and space icons via useAvatarUrl/AvatarImg signed URLs, never getPublicUrl.
- Usernames are plain text with a unique index on lower(username) (citext is unsupported on Cloud).
- .lovable/migrate-external-project/ledger.json tracks what the import still owes (records, users, files); update it when one lands.
- User-facing name comes from `brand.name` in src/nova/lib.ts; internal identifiers (src/nova, nova.* storage keys, nova_theme, :nv_: codes, DB) keep the old name so saved settings survive.
- All app sounds (message, later call sounds) go through src/nova/sounds.ts: one AudioContext, volume from prefs, pure decision helpers tested in src/test/sounds.test.ts.
- Brand media (logo, sound files) are CDN pointers in src/nova/assets; only favicon.png and apple-touch-icon.png are real files in public/.
