# PG 2027

A personal NEET PG 2027 tracker. It runs in the browser, works offline, and can be added to an iPhone home screen.

## What it does now

- **Today:** your bare minimum and full-day goal. The goal is revisions that are due plus new first-read videos. Below it: revisions due (with 1-tap **Log revision** for any day), a week strip, the next new videos, open mistakes, what's done today, and Anki searches for today's videos.
- **First read source (WOR / CoreBTR / Both):** choose Marrow WOR, CoreBTR (136 videos across all 19 subjects built in via `js/data-btr.js`), or both (WOR first, then CoreBTR) in Welcome or Settings → Plan. Regenerate via `tools/build_btr.py` from `data/btr.csv`, or paste/import custom CSV/JSON on-device in Settings → First read.
- **Daily quote:** a scrolling strip on Today with a quote from a physician or surgeon (Osler, Hippocrates, Sushruta, Charaka, Paré, Virchow, Peabody, Gawande, Kalanithi…). Each is tied to the work it comes from, and translations are marked. Tap for another. The list is in `js/quotes.js`.
- **Day planner:** pick the lectures for today, tomorrow or any day in the next week against the time that day needs (a bar fills as you add). Days you plan keep exactly your lectures in your order. Unplanned days are filled with suggestions in sheet order. Planned lectures you didn't watch carry over to the next day.
- **Date stamps:** every watched video shows when you watched it ("✓ Watched Thu 19 Nov · 7:01 pm"), and so does every revision.
- **Note revisions (1–8 rounds, after first read):** default 4 revisions, editable from 1 to 8, with an automatic exam-date fit check on Plan, Settings and Welcome showing whether all intended rounds finish before your exam (and how many fit at your hours/day). Revisions stay off during the first read and begin subject-by-subject **from your notes** (not rewatching videos) once the first read is done — with **Log revision** (+ menu, Today, Revisions, or per-video sheet) to record revising a finished subject or single topic on any day you choose. Spaced or per-subject modes remain selectable in Settings. Active-recall sessions go: recall from memory → check against topics and mistakes → rate yourself → revise your notes against a countdown (50%, 35%, 25%, 15%, 12%, 10%, 8%, 6% of topic runtime).
- **Study now:** a get-ready countdown (breathing, Open Marrow / Open CoreBTR), then a timer. Stopping it marks the video watched with the real time.
- **Sync:** sign in on iPhone and iPad (Supabase; run `tools/supabase.sql` once and put the project URL and anon key in `js/config.js`). Edits on both devices merge.
- **Apple Health:** an iPhone Shortcut opens the app with last night's sleep, HRV and resting HR (`?health=1&sleep=…`). There's also a one-tap check-in on Today, and Progress shows sleep against study.
- **Tests:** log grand tests, subject tests and PYQ sets (+4/−1), with subject breakdown, guess tracking, seconds per question, a score trend against the rank <1,500 zone (~620/800, from unofficial 2025 tables), and fast review of wrong answers into the mistakes diary (pulling that topic's next revision forward).
- **Catch-up plan:** when your recent pace misses the deadline, three concrete fixes on Today.
- **Notes and pins:** your own notes per video (searchable, shown in recall), and pinned facts collected into a high-yield sheet.
- **Calendar:** the next 14 days as all-day events with a 7 am alert.
- **Revision smoothing:** in spaced mode, no day goes over your revision cap. Some R2–R8 move to nearby lighter days.
- **Week planner:** see the whole week against what each day needs, and fill empty days in sheet order or as one heavy + one light subject per day.
- **GT rehearsals:** schedule grand tests at exam hours, with a night-before reminder and a checklist for the day.
- **Final sprint and final 7 days:** revision limits shrink 30% in the last six weeks. The last week gets an hour-by-hour plan built on your weakest subjects, pins and lookalikes.
- **Weekly report:** the week against the one before, three reflection questions, and a shareable progress image.
- **Best hours:** when you study most and recall best, from the timers.
- **Lookalikes:** pairs of things you mix up, side by side, made from mistakes too.
- **Breaks:** timers count only studied time, but record start-to-finish time and breaks too.
- **Revisions screen:** R1–R8 tabs (up to your selected revision count), each topic with its due or done date, time limit and time taken from notes, total time limit and total time taken, plus **Log a revision** for any day. Tap a time to enter the real one, including over the limit.
- **Backlogs and self-improvement:** what skipping today does to the target, revisions and recall; what skipping 1–3 days a week does to the finish date and later phases; the current backlog with a recovery plan; and patterns from your own data.
- **Chapters:** every WOR video shows Marrow's own chapter list with start times (read from photos of the Marrow app, `data/chapters_*.txt`, merged with `tools/add_chapters.py`). The recall check uses them as the topic list.
- **Anki tags:** every WOR video is one tag (`PG27::01_Anatomy::02_…`) with its card count, MCQ count and PYQ-tagged notes from the Anki export. Watching a video marks its tag hit, and Progress → Anki tags shows tags and cards hit per subject. Cards were placed automatically (`tools/anki_map.py`), so some sit under a neighbouring video. `js/data-anki.js` holds only tag names and counts, no card text.
- **Anki for planned days:** copy the Anki search for a planned day (e.g. tomorrow) to unsuspend its cards ahead of time.
- **Revision times:** how long the first watch and each of R1–R8 really took, for every topic and subject, against each revision's limit. Subjects whose revisions run over get flagged. Each revision ends by confirming its time (from the timer, or edited), and any logged time can be corrected from the topic's panel.
- **Plan:** a timeline of the phases up to the exam (adapting to WOR, CoreBTR, or both, and 1–8 revisions), with goals to tick off. Also a "what if" slider (hours a day → finish date), the revision load for the next 8 weeks, and the roadmap with exam-fit verdict.
- **Progress:** pace chart, activity heatmap, passes, and each subject's progress.
- **Change history:** every change, big or small, with the exact time and a before → after table (like Dukaan Khata). Tap a card to see that video's, test's or mistake's whole story. Open it from Settings or the + menu. Most changes can also be undone straight from the message that appears.
- **Duty attendance:** every shift you plan gets one answer from you. Once it starts, Today asks *Are you on duty?*; after it, *Were you on duty today?*; and a past shift with no answer is asked about first. **Yes** is the full shift unless you give the hours you were there (*Part of it*, or tap the day later); **No** shows how many of your days away it would use, then *Approved leave* or *Missed* with the reason. Nothing is marked from your location. Settings → Duty attendance: days away against the internship's 15 (NMC CRMI Regulations 2021: up to 15 days of leave across the internship; each day beyond extends it), % attended, days in a row, hours on duty this month, a 10-week grid and why you missed. Missed and leave days aren't counted as duty time anywhere, and part days count only their hours.
- **Starting from this month (v108–v110):** missed days before you started tracking go in once as an opening balance (allowed leaves and missed days) and the count starts on the 1st; older days are never asked about. Allowed leaves count as present up to the limit; every missed day, and every leave past the limit, extends the internship one day. The sheet and the Today card show the projected last day of internship (and days to spare before a finish-by date you set), and this month's attendance %.
- **50/10 sprints and questions (v112):** the Focus timer has *50/10 sprints*: 50 minutes, then a 10-minute break with its own countdown, then *Next sprint*. Q-bank and PYQ sessions ask how many questions you did (and how many right) when they end or break. Settings › *Questions a day* sets a goal; Today shows the day's questions against it, with % right and sprints. DayPulse gets the questions, sprints, your test trend, the subjects losing the most marks (each wrong answer costs 5), and revisions due, and can open the Focus chooser (`?open=focus:qbank-sp`) or the revisions list (`?open=revs`).
- **Every tap checked (v113):** an automated pass tapped every button on every tab, screen and sheet (about 900 taps), checking what each opens, whether data changed and whether Undo restores it exactly. Changes that had no Undo now have one: logging or editing a test, saving a mistake or ticking it revisited, scheduling or removing a GT rehearsal, marking a pin learned, removing a duty shift, the sleep and energy check-in, *Fill to …* in the day planner, *Part of it* on duty, and the attendance starting point. Settings that reshape the plan (here and on Plan's roadmap) say what they did, with Undo: *Usual speed 2× · today's 1h 8m of video takes 34 min (was 39 min)*, *3 revision rounds · revisions end 23 Dec 2027 (was 22 Jan 2028)*, *Rest: Sun · 1h 8m of video a study day to 31 May (was 58 min)*. If plans use your real pace, changing the usual speed says so instead.
- **Now / Next on Today (v113):** under *Watched next video*, the Day block you're in, or the next one today, with one tap that starts it: a lecture timer for the block's lecture, the next revision due (or *Log* one), or Focus set to that block's kind (Anki, Q-bank, PYQs, notes). Ten minutes into a block with nothing timed, it turns orange: *Now · 20 min in, not started*.
- **Fixes (v113):** the *ahead/behind schedule* tile no longer spills out (long figures shrink); the mistakes-diary and *Where your marks go* bars sit on one line again (a style clash had broken them); Hindsight's exam bars are teal when you'll be done in time, not red; *Study days with no new lecture* and *New lectures, last 7 days* replace one muddled line; the Revisions table gives topic names the full width on a phone; Library's Anki and High-yield tiles no longer cut off; an unknown test type or mistake reason (from an old backup) never shows as "undefined".
- **Recall (v114):** pins you haven't marked learned and mistakes with a note become flash cards. Write them as *question: answer* (also `—`, `-`, `=`, `→`) and Recall asks the question with the answer hidden; a pin with no separator asks for the fact from its topic. Rate each card *Again* (tomorrow, and once more at the end of the sitting), *Hard*, *Good* or *Easy*; the next gap grows with each good answer (new card: 2 days, 3 days, 1 week), up to 6 months. *↶ Undo last* takes back a rating. Today shows *Recall · N cards due*; it is also in Library, the + menu and each subject's sheet (that subject's cards only). Up to 20 cards a sitting; the end shows % remembered and what's due tomorrow and this week.
- **Subjects (v114):** one board for all 19 subjects, weakest first: % right across tests (last 5) and Q-bank/PYQ sessions once 20 questions are answered, marks lost in tests, first read done, revisions, open mistakes, pins and Recall cards due. It names the weakest and strongest, where the marks go, and subjects you've watched but never practised. Tap one for its figures and one-tap actions: *Q-bank* (Focus set to that subject), *Recall*, *Plan its lectures*, *Open in Library*, *Log a mistake*. Open it from Tests (*All subjects ›*), Plan's tools or the + menu.
- **Q-bank by subject (v114):** when a Q-bank or PYQ session asks how many questions you did, pick the subject (or leave it Mixed); switching subject keeps the numbers you typed. The subject feeds the Subject board, and the saved message has Undo.
- **Close the day (v114):** from 8 pm Today offers *Close the day* (and until noon, *Close yesterday* if you didn't): the day's new video against what it needed, revisions, questions, time studied and how much of the plan you kept; what got in the way (duty, tired, phone, slept late, too much planned, low mood, unwell, people, or *Nothing: good day*) with a note; and tomorrow (duty, what it needs, lectures picked, a link to plan it). Saved with Undo. After 3 closed days in a month, Hindsight's Patterns name your top blockers and what they cost: *Phone / reels got in the way on 2 of 4 closed days: you studied 1h 42m on those vs 3h 7m on your good day.*
- **Your day as a Flow (v115):** *Your day* (🗓 Day on Today) opens as a list of the day in order, one line through it: duty, each study block as a coloured pill as tall as it is long, the lectures in it (✓ once watched), study you timed outside any block, and the free time between them (tap *2h free ＋* to plan a block right there). Each block says how it went from the study you actually timed inside it: *✓ done*, *◐ partly* (with minutes) or *✗ missed*; the one on now shows *20 min in, not started* or *● Studying now*, with **Start** (the block's next lecture, the next revision due, or a Focus session of its kind). A red *Now* line shows how long is free and what's next. A missed block today has **Move to the next free time** (clear of duty and other blocks; tomorrow if today is full), with Undo. The card on top gives studied, left to study at your pace (video runtime ÷ speed + revisions due) and planned ahead, and says how much isn't planned yet; **Plan it for me** places blocks in the free time (after duty first, up to 11:30 pm, 15 minutes apart): new videos in up-to-90-minute blocks with the day's planned lectures, then revisions, with Undo. Past days show which blocks were kept; later days what they need against their free time. *Timeline* switches back to the 24-hour grid (remembered).
- **Off duty now (v116):** marked present and the work's over early? *🏠 Off duty now* (Today's duty card while the shift is on, and the duty row in *Your day*) logs you on duty from the shift's start until now, with Undo. You stay present (it isn't a missed day or leave), and the rest of the shift counts as free time again: today's free hours, the week planner, *Plan it for me*, and the Flow (*shift 9a–4p · left 2h 20m early*). Not answered yet? *Yes, off now* answers and sets the hours in one tap; after the shift, *Part of it* sets any times. DayPulse gets the same hours.
- **Your DayPulse day in the Flow (v117):** *Your day* shows DayPulse's day too, as its Flow has it: first-thing routines under *When you're up*, and every task at a time (brush, shower, gym, dinner…) in its DayPulse colour, between your study blocks, with done or not, started on time or late, and planned vs how long it took. Tick one here (✓ on the right) or tap *Ordered* when it's time to order food: it shows at once and reaches DayPulse on the next sync (with Undo). *Plan it for me* and *Move to the next free time* keep clear of those tasks. Your study blocks (kind, what's in them, minutes done) go to DayPulse's Flow the same way.
- **What's in a block, zoom, planned vs done (v118):** a study block's sheet picks what it covers: *New lectures* from the day's plan or any subject's next unwatched ones (the length follows them); *Revision* from the revisions due (each with its time and how late), or any watched lecture of a subject to revise early; *Anki / Q-bank / PYQs / Notes* a subject. The block is named by it ("Revision · Anatomy", "Q-bank · Pharmacology"), lists what's in it with ✓ as they're done, and Start opens the right thing (that revision, a Q-bank session in that subject). The Flow zooms (− / ＋ or pinch: Compact, Normal, Detailed, Hour by hour; to scale from Detailed). Each pill fills to what you did in it, with a red tail for time over the plan; DayPulse tasks say took vs planned in green, amber or red.
- **Reminders:** a 7 am "today: at least X, revise these" and a 9 pm "you're Y short" (see below).
- **DayPulse, both ways:** today's list (revisions due, lectures planned, study blocks with minutes done, mistakes, and what's done) is saved with your data for DayPulse, which shows it under *To do*. Tick one in DayPulse and it's marked here on the next sync, once (unticked there, it's taken back, only if DayPulse wrote it; anything you marked here is never touched). DayPulse's timed to-dos join the alarms your alarm Shortcut sets in the Clock app, and Today shows a DayPulse line (the Floor, to-dos, what's next) that opens it. Links from DayPulse open PG27 right at a revision, lecture, block or your mistakes.

Everything is stored on the device (`localStorage`). Export a backup from Settings.

## Sharing with friends

Send friends the link (Settings → Share PG 2027). A new phone gets a short welcome screen to set its own first-read source, intended revisions, dates, rest days and speed, and to tick subjects already watched. Each phone keeps its own data, and nothing is uploaded.

For a friend's reminders: they turn reminders on and tap **Copy my reminder code**, then send it to the repo owner. The owner pastes every code, one per line, into the `PUSH_SUBSCRIPTION` secret. Each phone fills in its own plan.

## Reminders

GitHub Actions (`.github/workflows/reminders.yml`) sends a wake-up push twice a day. The service worker on the phone fills in the text from a summary the app keeps in its cache, so the repo never sees your progress. Setup:

1. Add the app to the iPhone home screen and open it from there (iOS 16.4+).
2. Settings → Reminders → **Turn on reminders**, then **Copy my reminder code**.
3. In the repo: Settings → Secrets and variables → Actions. Add `PUSH_SUBSCRIPTION` (the copied codes, one per line) and `VAPID_PRIVATE_KEY` (sent privately; it pairs with the public key in `js/notify.js`).
4. Actions → Daily reminders → Run workflow to test.

Times are in the workflow's cron lines, in UTC (01:30 and 15:30 UTC = 7 am and 9 pm IST).

## Install on iPhone

Once GitHub Pages is on (Settings → Pages → deploy from `main`, root folder), open the site in Safari, then Share → **Add to Home Screen**.

## Data

`js/data-wor.js` is generated from the EXAM_PREP sheet:

```
python3 tools/extract_sheet.py EXAM_PREP.xlsx wor.json
python3 tools/build_data.py wor.json js/data-wor.js
```

`js/data-btr.js` is generated from `data/btr.csv` (`subject,title,mins[,chapters]`):

```
python3 tools/build_btr.py data/btr.csv js/data-btr.js
```

You can also paste or import a CoreBTR CSV/JSON list on-device in **Settings → First read**.

Card counts per video are in `js/data-anki.js` (from `tools/anki_map.py`).

When any app file changes, bump `VERSION` in `sw.js` so phones fetch the new version.

## Next

1. Map Anki tags against the real collection (needs `anki_tags.tsv` from Anki desktop).
2. Readiness score for each topic.
