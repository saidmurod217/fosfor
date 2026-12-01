# Connect a new Vercel project, Supabase project, and Telegram bot

This folder deploys a connection test. The private bot command reads a single setup record from Supabase. The Telegram menu opens the hosted page. Both work without student accounts or attendance data.

1. **Supabase** — Create a project. Run [schema.sql](schema.sql) in its SQL Editor. In the project’s Connect dialog copy the Project URL. In Settings → API Keys create or copy a server secret key beginning with `sb_secret_`. The project Data API must be enabled and expose the public schema.
2. **Telegram** — Open the verified [BotFather](https://t.me/BotFather), send `/newbot`, choose a name and username, and save the token privately. Each bot has one active webhook, so choose the bot dedicated to this deployment.
3. **Webhook secret** — In PowerShell run the following command locally and save the resulting random string in your password manager.

   ```powershell
   node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
   ```

4. **Vercel** — Import the repository into a new project with Root Directory set to `vercel-app` and Framework Preset set to Other. The project serves `public` and deploys `api/telegram.js` as a Node.js function. Add these Production environment variables, then deploy. If you already deployed, redeploy after saving the variables.

   | Variable | Value |
   | --- | --- |
   | `SUPABASE_URL` | New project URL |
   | `SUPABASE_SECRET_KEY` | New project's server secret key |
   | `BOT_TOKEN` | Token from BotFather |
   | `TELEGRAM_WEBHOOK_SECRET` | Random string from step 3 |

   If deploying directly from this folder without Git, run `npx vercel link` inside `vercel-app`, create a new project with the current directory as its root, add the variables in the project dashboard, then run `npx vercel --prod`. The production domain must be publicly reachable by Telegram.

5. **Register the bot** — Inside `vercel-app`, create a private file named `.env.local` with the three lines below. Replace the placeholders with the actual values. Use the same webhook secret and bot token you saved in Vercel. With Node.js 24 installed, run `npm run telegram:setup` in that folder. You can rerun it if the production domain changes.

   ```dotenv
   APP_URL=https://YOUR-PROJECT.vercel.app
   BOT_TOKEN=YOUR_BOT_TOKEN
   TELEGRAM_WEBHOOK_SECRET=YOUR_RANDOM_SECRET
   ```

6. **Verify** — Open the new production URL and look for “Attendance setup”. Send `/start` in a private chat with your bot. “Connected to Supabase” confirms Telegram delivered the webhook and the Vercel function read the new database. Tap **Open app** to check the menu URL. A database error reply means the webhook works and the database settings or schema need attention.

## Connecting the original attendance interface

The repository's original `index.html` points to another deployment. This copy is missing handlers for `share-code-create`, `share-code-retrieve`, `user-entry-add-by-tgid`, `admin`, and `feedback`. Its legacy entry API also accepts caller-supplied owner IDs and returns passwords. Restoring that interface requires the missing feature implementations and server-side authorization for account data.
