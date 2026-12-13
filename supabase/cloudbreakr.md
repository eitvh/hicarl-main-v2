# App schemas and private storage in hicarl v2

## Timed access and seven-day invitations

For existing installations with Google login, apply [member-access.sql](member-access.sql) in the HiCarl v2 Supabase SQL Editor after the member-status migration. For a fresh installation, complete the schema and login setup below first. Run this migration last. It keeps the login key and replaces the old direct write grants with the admin operation. Deploy the admin UI and invitation API together immediately after the migration. The previous UI cannot modify memberships once the direct grants are removed.

- Existing active members keep unlimited access. Old pending invites expire seven days after their original creation date because earlier resends had no recorded timestamps. Use Resend for anyone who still needs access.
- The first Google sign-in within 168 hours accepts the invitation. At the deadline, the invitation becomes Expired. Resend sets a fresh deadline, including when the previous delivery failed.
- Reapply `member-access.sql` when upgrading to calendar ranges. The same named Cron job handles expiry. Forever has no end date. Presets start on acceptance and use UTC calendar intervals.
- Custom uses inclusive Malaysia dates. An invitation must be accepted within seven days or by the end of the range, whichever comes first. Early acceptance shows Scheduled until the first day. Sign in again then.
- Use Member details to change role or duration. Changing only the role keeps the term. Switching an active member to a relative term starts it immediately. Editing a pending invitation cannot extend its acceptance deadline. Resend to email updated terms.
- At expiry or after Set inactive, access stops. Resume allows sign-in again without email. Revoke requires Reinvite. Custom dates stay fixed, so update an ended range before restoring access.
- The directory and protected requests enforce deadlines immediately. Check Supabase Cron for the job `cloudbreakr-expire-members` that persists expired and inactive states every minute. On a host without pg_cron, schedule `select cloudbreakr_private.expire_members();` with a trusted database scheduler.
- Run `node --test tests/member-access.test.js` for an isolated database test with synthetic users and a disposable key.

## Installation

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
