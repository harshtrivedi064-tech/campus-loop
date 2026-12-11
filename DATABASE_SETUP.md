# Persistent database setup

The Render Free web service has an ephemeral filesystem, so it cannot safely
store application data in `backend/data.json` or event-photo files. Production
now uses PostgreSQL when `DATABASE_URL` is set. The app creates its tables
automatically at startup and stores user accounts, posts, attendance, events,
quiz history, event photos, profile photos, and community-post attachments in
the database.

The application keeps structured records in the existing `campus_loop_state`
JSONB row. Quiz history and new post metadata are added to that state without
replacing existing records. Community post files use the additive
`campus_loop_post_attachments` table in PostgreSQL (or the local
`backend/uploads/posts` directory during development). No manual migration or
data export is needed for this change.

## Free Supabase setup

1. Create a Supabase project on the Free plan.
2. In the Supabase project, open **Connect** and copy the PostgreSQL connection
   string for the **Session pooler**.
3. In Render, open the `campus-loop` web service and go to **Environment**.
4. Add an environment variable:
   - Key: `DATABASE_URL`
   - Value: the connection string copied from Supabase
5. Save the change and let Render redeploy. Check the deploy logs for
   `Server running`; a database connection error means the URL or credentials
   need checking.

Keep the connection string private. Do not commit it to the repository or
share it in chat. The Supabase Free database can pause after a period of
inactivity; its data remains, but the project might need to be resumed.

Existing data from Render's ephemeral filesystem is not copied automatically.
Export or back up any data that is still available before deploying this
change. Data already erased by Render cannot be restored by this application.

For local development, when `DATABASE_URL` is not set, the app continues to use
`backend/data.json`. Production refuses to start without `DATABASE_URL` so it
does not silently write new data to Render's temporary filesystem.

## Administrator and student enrollment

Create the first administrator with the existing bootstrap script. Set these
environment variables to private values, then run `node backend/admin.js` from
the repository root (or `node admin.js` from the `backend` directory):

- `ADMIN_NAME`
- `ADMIN_EMAIL`
- `ADMIN_PASSWORD` (at least 10 characters)

For production, run the script once in the service shell with the production
database configured. Remove the bootstrap password from the service
environment after the account is created. Keep all credentials private and
never commit them.

Sign in with the administrator account and open `admin.html` to register
students. Student self-registration and automatic Google account creation are
disabled; a student must first be added by an administrator. The administrator
sets the student's initial password and must share it securely with them.
