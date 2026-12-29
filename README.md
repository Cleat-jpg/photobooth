# other half

A photobooth for two people in two places. You take the left half of a 4-photo
strip, send a link, and your friend fills in the right half.

GitHub Pages hosts the site. Supabase stores the photos.

## 1. Set up Supabase

1. Create a project at [supabase.com](https://supabase.com).
2. Open **SQL Editor**, paste in everything from `setup.sql`, and press **Run**.
3. Press **Connect** at the top of the project and find the **Project URL** and
   the **publishable key**. The key is also under **Settings > API Keys**.
4. Open `config.js` in a text editor and paste them between the quotes:

   ```js
   supabaseUrl: 'https://xxxx.supabase.co',
   supabaseKey: 'sb_publishable_...',
   ```

The publishable key is meant to be public. Never put a **secret** or
**service_role** key in these files.

## 2. Try it on your computer

Windows: double-click `start.bat` (needs Python). Mac or Linux: run
`python3 -m http.server 3000` in this folder and open http://localhost:3000.

To try both sides on one computer, open the link in a private window.

## 3. Put it on GitHub Pages

1. Create a new **public** repository on GitHub.
2. Choose **uploading an existing file** and drag in the files from inside this
   folder, so `index.html` is at the top level. Commit.
3. Go to **Settings > Pages**, choose **Deploy from a branch**, then `main` and
   `/ (root)`. Save.
4. After a minute or two the site is at
   `https://<your-username>.github.io/<repository>/`.

## Change things

Edit `config.js`: the name, the four lines, the song and the pace. Only add a
song you have the rights to, since anyone can download it from the repository.

## Photos and limits

- Anyone with a booth's link can see its photos.
- Links stop working after 30 days. The photos are deleted the next time someone
  makes a new booth. To delete them sooner, remove rows from the `booths` table.
- Supabase's free plan has a 500 MB database and pauses a project after a week
  without use. You can restart it from the Supabase dashboard.
