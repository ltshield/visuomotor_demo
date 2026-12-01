# Professor guide

**What it is.** A 5–10 minute browser activity on visuomotor adaptation. Students make quick mouse reaches from a center ring to a target and hold the dot there for a moment. Partway through, without any announcement, the dot's motion is rotated 45° relative to the hand. At the end the page reveals what happened and shows each student their own results. Optionally, students add an anonymous summary to a **class view** you can put on the projector.

**Where it is:** **https://visuomotor-lab.pages.dev/**

## The links

The **instructor page**, https://visuomotor-lab.pages.dev/instructor, shows every link below with a Copy button, builds custom protocols and opens the class views. It first asks you to confirm you are an instructor, so a student who wanders onto it does not see what the activity is about.

| Give students this link | What each student gets |
|---|---|
| https://visuomotor-lab.pages.dev/ | **Sudden or Gradual, at random** (50/50, decided when they press Start). Use this one by default. |
| https://visuomotor-lab.pages.dev/?c=k7m2 | **Sudden**: the 45° rotation appears all at once |
| https://visuomotor-lab.pages.dev/?c=p4x9 | **Gradual**: the rotation grows from 0° to 45° over 8 reaches |
| https://visuomotor-lab.pages.dev/?c=demo | **Quick Demo**: 16 reaches, a two-minute introduction |

Students are not told which version they have until the end; the codes are deliberately meaningless. On the instructor page you can also change the rotation (15–60°), the length (16, 40 or 64 reaches), the aftereffect cursor and the catch trials, and copy a **custom link**. Custom sessions and the Quick Demo are never averaged in with the standard versions.

## What students need

A laptop or desktop, a **physical mouse** (trackpads work poorly), **Chrome or Edge**, and about ten minutes somewhere they can do it in one go. Phones and tablets do not work.

## The class views

| View | Address | Shows |
|---|---|---|
| **Everyone** | https://visuomotor-lab.pages.dev/class/ALL | Every student who has shared, from any section or none |
| **One section** | https://visuomotor-lab.pages.dev/class/NEURO451 | Only the students who typed that section code |

A **section code** is any letters and digits you choose, up to 20, such as `NEURO451` (not `ALL`). There is nothing to register: a code exists as soon as the first student shares with it. A student who types a section code appears in both views; each session is stored once, so nobody is counted twice. A student who shares without a code appears only in the everyone view.

The views refresh every 15 seconds. Open one when you want to look and close it afterwards rather than leaving it open all day: each open view keeps asking the server for updates, and the site runs on a free plan with daily limits (see [DEPLOYMENT.md](DEPLOYMENT.md#free-plan-limits-and-expected-usage)).

## Running it in class

1. **Before class**, pick a section code, open its class view (from the instructor page, or type the address) and put it on the projector.
2. Give students one link and the instructions below.
3. Students press **Start**, make 6 practice reaches, then 40 recorded reaches (two to four minutes).
4. They answer three optional questions, then see the reveal and a short results page: one chart of how far each reach strayed from their own normal reach, split into **1 Training (baseline)**, **2 Perturbation** and **3 Aftereffect**, with a card for each saying what happened, what to look for and why.
5. At the bottom of their results they type the section code and press **Share anonymously** (optional; never automatic). Their curve appears on the projector within 15 seconds.
6. Ask them to **download their session file** or take screenshots before closing the tab: their full results are kept nowhere else.

### Instructions to give students

Copy and paste, replacing `NEURO451` with your section code. It says nothing about what will happen; please keep it that way.

> **Visuomotor activity (about 10 minutes)**
>
> 1. Use a computer with a **real mouse** (not a trackpad, phone or tablet), in **Chrome or Edge**.
> 2. Open **https://visuomotor-lab.pages.dev/** somewhere quiet where you can do it in one go.
> 3. Follow the on-screen instructions. Make every reach the same way: **one quick, smooth movement** straight to the target, at about the **same pace each time**. Don't stop or adjust partway.
> 4. If your pointer disappears, that's on purpose. Press **Esc** if you need it back, then **Resume**.
> 5. Answer the short questions at the end. There are no right or wrong answers.
> 6. On your results page, scroll to the bottom, type the section code **NEURO451** and press **Share anonymously**.
> 7. Please don't tell anyone what happened until they've done it too.

## Reading the class view

- **Path error** (the one measure on the projector): how far each reach's path veered to the side of a straight line, as a percentage of the reach distance (0% = straight; positive = the way the rotation pushes). It jumps up when the rotation appears and shrinks as students learn to compensate. On catch trials and after the rotation is removed, it dips **below zero**: the compensation is still there with nothing to cancel, so reaches veer the other way. That dip is the evidence of learning. Sudden students experience a large error that decays; gradual students never experience a large error. That contrast is the point of the two versions.
- **Expect partial effects.** After a short session the aftereffect is usually a path error of about 8–16%, which is what a reach veering 10–20° off gives (a full 45° veer would be about 33%). Single students are noisy. The class mean, with its ±1 SD band, is where the pattern is clearest. Everything on the page is descriptive, not a statistical test.
- Each shared reach also carries its initial direction (where the hand set off, a quarter of the way out). The projector does not show it, but it is in the exported data.

Discussion prompts: Where did your hand aim while the rotation was on? What happened on the catch trials? Did your first reach after the rotation was removed still veer? Did you notice the rotation, and did you try to aim differently?

## If a student gets stuck

| They say | What is happening |
|---|---|
| "My pointer vanished." | The page captures the mouse during the task. **Esc** releases it; **Resume** continues. A reach that was cut off is repeated. |
| "The dot disappeared." | Intended on some reaches. Reach out to the lit target anyway and hold still; the reach registers when it flashes. |
| "The next target won't appear." | The dot waits at the center until the mouse has been still for a moment. Moving the mouse cannot push the dot away, but it restarts the wait: keep the hand still. |
| "It says Too slow." | Each reach should be one quick, smooth movement. The reach still counts; just go a little quicker next time. |
| "It says time ran out." | The reach has 6 seconds to get onto the target and hold there for 0.4 s. |
| "Start is greyed out." | The browser cannot capture the mouse. Use desktop Chrome or Edge. |
| "Share says it is not available." | The class database is not connected ([DEPLOYMENT.md](DEPLOYMENT.md)). Everything else works. |
| "I typed the wrong section code." | Share again with the right one: the new copy replaces the first. |

## Working with the data

Getting the data out, cleaning it and deleting it needs access to the **Cloudflare account that hosts the site** (ask whoever manages it). The steps and ready-made queries are in [DEPLOYMENT.md](DEPLOYMENT.md):

- **Export** ([Exporting a class's data](DEPLOYMENT.md#exporting-a-classs-data)): one row per reach, with the section, version, path error, initial direction and the flags below. It can be saved as a spreadsheet.
- **Clean** ([Cleaning the data](DEPLOYMENT.md#cleaning-the-data)): each session records whether the student said they used a mouse or a trackpad, and each reach whether they were shown "Too slow". With those, plus unusable reaches and how much their baseline reaches wobbled, you can leave out people who did not follow the instructions. **Decide the rules before looking at the results**, and never leave someone out because of the size of their effect.
- **Delete** ([Deleting a class's data](DEPLOYMENT.md#deleting-a-classs-data)) a section's data when you no longer need it.

## Before first use each term

Do one session yourself with a physical mouse, and share a test session to a test code such as `TEST1`; check it appears on its class view, then delete it. Also delete earlier test shares, or they will appear in the everyone view.

## Data and privacy

- No accounts, no names. A student's full results stay in their browser unless they download them.
- Class sharing is opt-in for each student and sends only a compact anonymous summary: per reach, two numbers and the "Too slow" flag; per session, which version they did, their answer to the strategy question, and their answer to what they moved the dot with (kept for cleaning the data; never shown on the class view). The class view cannot show which line is whose.
- A section code is not a password: anyone who knows it can share to it or open its view.
- These are teaching defaults, not a research protocol. To use the data for research or publication, check your institution's requirements (e.g. IRB) first.

## Hosting and changes

The site is a GitHub repository deployed on Cloudflare Pages with a small Cloudflare D1 database, all on the free plan. Every change pushed to the `main` branch redeploys the site automatically. [DEPLOYMENT.md](DEPLOYMENT.md) covers setting up your own copy, and [PRESETS.md](PRESETS.md) explains the protocol versions; published link codes (`k7m2`, `p4x9`, `demo`) always keep pointing at the same conditions.
