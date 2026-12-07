# UAE Job Feed

Every morning at 8:00 AM Dubai time this project fetches new UAE accounting jobs from Jooble, removes duplicates, scores each one against your CV (0 to 100), saves the list to a web page, and emails you the new matches.

## What is checked and what is not

| Part | Status |
|---|---|
| Fetch, duplicate removal, scoring, jobs page, email text | Tested here against a fake Jooble server. |
| The real Jooble API for the UAE | **Not tested.** It needs your key. Step 1 below tests it. |
| GitHub schedule, GitHub Pages, Gmail sending | **Not tested.** They need your accounts. Steps 3 to 7 test them. |

Jooble gives a "last updated" date, not always the original posting date. The page labels it "Updated". If Jooble gives no date, it shows "Date not available". Nothing is invented.

## Setup (about 20 minutes, one time)

1. **Get a Jooble key for the UAE.** Open https://ae.jooble.org/api/about and fill in the form. Jooble emails the key. Check spam. A key from the main jooble.org site covers only the US, so it must come from the UAE site. The free plan allows 100 requests a day. This project uses 40 per run. Jooble decides who gets a key, so approval is not guaranteed.
2. **Create a GitHub account** at https://github.com and make a **new public repository**, for example `uae-jobs`. Public is needed for free GitHub Pages. The repository holds job listings and your skill keywords. It holds no phone number or email address.
3. **Upload these files.** On the new repository click Add file, then Upload files, and drag in everything from this folder. If the `.github` folder does not appear in the repository, click Add file, then Create new file, type `.github/workflows/daily.yml` as the name, and paste the contents of `daily-workflow.yml`.
4. **Add your secrets.** Settings, then Secrets and variables, then Actions, then New repository secret. Add:
   - `JOOBLE_API_KEY`: the key from step 1.
   - `EMAIL_TO`: the address that should receive the digest.
   - `EMAIL_USER`: your Gmail address that sends it.
   - `EMAIL_PASS`: a Gmail **app password**. Turn on 2-step verification in your Google account, then create an app password at https://myaccount.google.com/apppasswords. Never use your normal password.
   If you skip the three email secrets, jobs still update and no email is sent.
5. **Turn on the web page.** Settings, then Pages, Source: Deploy from a branch, Branch: `main`, Folder: `/docs`, Save.
6. **Run it once.** Actions tab, choose Daily UAE jobs, then Run workflow. Wait about a minute. A green tick means it worked. A red cross means open the run and read the message (see Problems below).
7. **Open your page** at `https://YOUR-USERNAME.github.io/uae-jobs/`. It shows when the jobs were last checked and whether Jooble answered.

After this, it runs by itself every day at 8:00 AM Dubai time. GitHub can start a run several minutes late.

## Using it each day

- Open your page, keep the 24 hours filter, and read the new jobs. Tap Open and apply.
- Tap Copy details, then paste into **Add a job** in your UAE Job Desk page to track the application and write the cover letter.

## Change what it searches

Edit `config.json` on GitHub (pencil icon): job titles, cities, how many days to keep jobs. Edit `profile.json` to change your years of experience and skills. Commit the change and run the workflow again.

## Problems

- **Jooble answered 403:** the key is wrong, or it was issued for another country site. Request it from https://ae.jooble.org/api/about. The script tries `ae.jooble.org` first, then `jooble.org`.
- **Jooble answered 429:** the daily limit of 100 requests was reached. Remove titles or cities in `config.json`.
- **Email failed:** check `EMAIL_PASS` is an app password with no spaces, and 2-step verification is on.
- **Page says it could not load jobs.json:** run the workflow once (step 6) and wait for the green tick.
- **Runs stopped:** GitHub can pause schedules on quiet repositories. Open the Actions tab and click Enable workflow.
- **Zero jobs:** Jooble may have little UAE data for a title. Add more titles in `config.json`.

## Files

- `.github/workflows/daily.yml`: the daily schedule.
- `scripts/fetch.mjs`: fetch, dedupe, score, save, email.
- `scripts/score.mjs`: the 0 to 100 match scoring.
- `config.json`, `profile.json`: your settings.
- `docs/index.html`, `docs/jobs.json`: your jobs page and its data.
