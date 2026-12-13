# App schemas and private storage in hicarl v2

1. In the [hicarl v2 SQL Editor](https://supabase.com/dashboard/project/sqxgtwepknpzsllfoxee/sql/new), run [cloudbreakr.sql](cloudbreakr.sql) even if you already created the original table. Keep both Hicarl owner hooks enabled. This script moves the table in place and can be rerun.
2. Run [storage.sql](storage.sql) for private bucket and file permissions. If an app bucket already exists on the first run, the script stops before changing policies. Review that bucket before adopting it. Existing files are never moved or deleted.
3. Deploy Hicarl using its existing Supabase URL and publishable key. Sign in as the owner, open **Cloudbreakr admin** in the account panel, then choose **Private storage → Set up folders**. The button creates missing buckets and folder markers through the Storage API. Running it again keeps existing files.

| App | Database schema | Private bucket | Folders |
| --- | --- | --- | --- |
| Hicarl | public | hicarl | avatars, assets, documents |
| Cloudbreakr | cloudbreakr | cloudbreakr | avatars, attachments, reports, exports |
| Portfolio | portfolio | portfolio | images, projects, documents |
| Tools | tools | tools | uploads, exports |
| Status | status | status | assets, incidents |

Only the Hicarl owner can manage these files through the app. Cloudbreakr team access to Storage is not enabled. The storage policies leave unrelated buckets alone. Supabase still manages the shared auth and storage schemas.

The Cloudbreakr schema contains members, roles, activity_logs and an invitations view of pending members. The log records changes from migration onward. The public.cloudbreakr_members view keeps the existing API working with the caller's row-level permissions. No additional schemas need to be exposed in the Data API. Server login settings remain in cloudbreakr_private.

The database checks the signed Google owner claim on each request. A Cloudbreakr admin role gives no Hicarl permissions.

## Member sign-in is separate

For a new login installation, run [cloudbreakr-login.sql](cloudbreakr-login.sql) after the schema migration. Save the returned key privately as CLOUDBREAKR_ACCESS_KEY in the Cloudbreakr project's production environment. Skip this script if login is already configured. Rerunning it rotates the key.

Follow LOGIN.md in the Cloudbreakr repository before deploying it. Its server exchanges Google codes directly, then checks the signed-in identity against the shared database. Members receive only Cloudbreakr cookies. Hicarl's existing hooks continue to reject non-owner sign-ins. The owner is identified by the existing workspace_owner function and requires no invitation.
