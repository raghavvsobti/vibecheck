# Turn on "Continue with Google"

You do this once. It takes about 10 minutes and works from a phone browser
(if a page looks squashed, use your browser's "Desktop site" option).

You need your Supabase **project ref**: the short code in your Supabase project
address, `https://<PROJECT_REF>.supabase.co`. It is also the value of the
`SUPABASE_PROJECT_REF` GitHub secret you already added.

## 1. Set up the Google consent screen

1. Open https://console.cloud.google.com and sign in with your Gmail.
2. At the top, pick a project, or tap **New project**, name it `VibeCheck`, and create it.
3. Open the menu > **APIs & Services** > **OAuth consent screen**
   (newer screens call this **Google Auth Platform** > **Branding / Audience**).
4. Choose **External** and continue.
5. App name: `VibeCheck`. User support email: your Gmail. Developer contact email: your Gmail. Save.
6. Under **Test users** (or **Audience** > **Test users**), tap **Add users**, add your own Gmail,
   and the Gmail of every friend who will test the app. Save.

## 2. Make the Google login keys

1. Menu > **APIs & Services** > **Credentials**.
2. Tap **Create credentials** > **OAuth client ID**.
3. Application type: **Web application**. Name: `VibeCheck Supabase`.
4. Under **Authorized redirect URIs**, tap **Add URI** and paste
   `https://<PROJECT_REF>.supabase.co/auth/v1/callback`
   (put your project ref in place of `<PROJECT_REF>`).
5. Tap **Create**. Google shows a **Client ID** and a **Client secret**. Keep that page open.

Yes, choose "Web application" even though VibeCheck is a phone app: Supabase does the Google
login for the app, and Supabase is a website.

## 3. Give the keys to GitHub

1. Open the VibeCheck repo on github.com > **Settings** > **Secrets and variables** > **Actions**.
2. Tap **New repository secret**. Name `GOOGLE_CLIENT_ID`, value: the Client ID. Save.
3. Tap **New repository secret** again. Name `GOOGLE_CLIENT_SECRET`, value: the Client secret. Save.

## 4. Switch it on

1. In the repo, open the **Actions** tab.
2. Pick **Turn on Google sign-in** on the left, tap **Run workflow**, then **Run workflow** again.
3. Wait for the green tick. If it is red, open it: the red message says which secret is missing
   or what Supabase said.

Then open VibeCheck and tap **Continue with Google**.

## Testing or Published?

Your consent screen starts in **Testing**:

- Only the Gmail accounts you added as test users can sign in. Anyone else sees
  "Access blocked" or "app has not completed the Google verification process".

When you want anyone to sign in, go to **OAuth consent screen** (or **Audience**) and tap
**Publish app** (status becomes "In production"). VibeCheck only asks for name, email and
profile picture, which Google treats as basic access, so this normally needs no review.

Email sign-in keeps working the whole time, so nobody is locked out.
