# App schemas and private storage in hicarl v2

For an existing installation, run [member-status.sql](member-status.sql) once to allow inactive accounts. This preserves current members and the Cloudbreakr login key. Pause marks an active member inactive and blocks the next protected request. Resume returns the account to invited until the next Google sign-in. Revoked accounts require a new invitation.

1. In the [hicarl v2 SQL Editor](https://supabase.com/dashboard/project/sqxgtwepknpzsllfoxee/sql/new), run [cloudbreakr.sql](cloudbreakr.sql) even if you already created the original table. Keep both Hicarl owner hooks enabled. This script moves the table in place and can be rerun.
2. Run [storage.sql](storage.sql) for private bucket and file permissions. If an app bucket already exists on the first run, the script stops before changing policies. Review that bucket before adopting it. Existing files are never moved or deleted.
3. Run [hicarl-access.sql](hicarl-access.sql) after the owner hooks and Cloudbreakr schema are installed. It updates the existing signup and access token hooks in place. Keep both enabled. Reapplying owner.sql alone would revert those hooks to primary-only sign-in.
4. Deploy HiCarl with the existing Supabase URL and publishable key. In **Workspace admin → hicarl. → Account access**, add only Google accounts you control. Confirm a backup sign-in in a separate browser session. The primary account can remove backups. Removing a grant blocks new sign-ins, token refreshes and access to the invitation records. It preserves the Supabase Auth user.
5. Manage invitations under **hicarl. × cloudbreakr → Members & access**. Both primary and backup accounts use the same records. Cloudbreakr sign-in still requires its own invitation for backup accounts.

| App | Database schema | Private bucket | Folders |
| --- | --- | --- | --- |
| Hicarl | public | hicarl | avatars, assets, documents |
| Cloudbreakr | cloudbreakr | cloudbreakr | avatars, attachments, reports, exports |
| Portfolio | portfolio | portfolio | images, projects, documents |
| Tools | tools | tools | uploads, exports |
| Status | status | status | assets, incidents |

Manage these existing files in Supabase Storage. The private bucket policies grant access to the primary owner only. Backup and team accounts do not inherit file access.

The Cloudbreakr schema contains members, roles, activity_logs and an invitations view of pending members. The log records changes from migration onward. The public.cloudbreakr_members view keeps the existing API working with the caller's row-level permissions. No additional schemas need to be exposed in the Data API. Server login settings remain in cloudbreakr_private.

The database checks the primary Google owner claim or a current backup grant on each invitation request. A Cloudbreakr admin role gives no HiCarl permissions.

## Member sign-in is separate

For a new login installation, run [cloudbreakr-login.sql](cloudbreakr-login.sql) after the schema migration. Save the returned key privately as CLOUDBREAKR_ACCESS_KEY in the Cloudbreakr project's production environment. Skip this script if login is already configured. Rerunning it rotates the key.

Follow LOGIN.md in the Cloudbreakr repository before deploying it. Its server exchanges Google codes directly, then checks the signed-in identity against the shared database. Members receive only Cloudbreakr cookies. The primary owner is identified by the existing workspace_owner function and requires no invitation.
