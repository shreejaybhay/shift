### Project Overview

#### The Problem You Are Facing

Because **Jammify** gets heavy traffic, you have to rotate your Vercel deployment across multiple email accounts every **6 to 7 days**. Each account's usage limit resets on a **30-day rolling window**, so over time it becomes easy to lose track of which email was switched when, which ones are still cooling down, and which ones are actually ready to use again. Checking each Vercel login manually just to see if its usage has reset wastes time and adds friction every week.

#### How the Web App Solves It (With Zero API Keys)

We will build a simple, personal web app/PWA that acts as a **manual rotation tracker and 30-day countdown board**—with no third-party API keys, no external accounts, and no backend complexity.

* **Flexible Limit Trigger (Today or Backdated):** Whenever you switch accounts, you mark the current email as **Limit Hit**. By default it starts a 30-day countdown from right now, **or you can pick the exact date/days ago the limit actually happened** (for example, if the limit hit yesterday and you log it today, you can set it to yesterday so the timer accurately starts at **29 days left** instead of 30).
* **Accurate 30-Day Rolling Countdown:** Based on the exact date you set, the app calculates the remaining days and hours and displays the exact date the account will reset.
* **Clear Account States at a Glance:** Every email sits in one clear bucket—**Active** (currently live), **Cooling Down** (inside its 30-day reset window), or **Ready** (available to deploy next, ordered by longest rested).
* **Frictionless Switching & Local Backup:** You immediately see which ready email is next, copy its address to deploy, and store everything locally on your device (with a simple JSON export/import backup so you don't lose your timers).