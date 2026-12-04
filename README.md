# Margadarshi

A personal AI career agent for Indian college students. It keeps a living student profile and runs a weekly loop:

**Check in → Update profile → Re-plan → Student approves → Repeat**

Most career tools hand you a one-time list. Margadarshi re-plans your week when you miss tasks, and explains what it changed and why.

## Problem

Students, especially in tier-2 and tier-3 colleges, have no mentor. They don't know which skills to learn, which projects to build, or which hackathons and internships to target. Information is scattered; guidance is missing.

## Features

- **Profile intake** and 3 career directions with honest pros and cons
- **12-week roadmap** with milestones and an alternative path
- **Project coach**: 3 projects matched to skill gaps, with weekly tasks
- **Opportunity scout**: match score, matched and missing skills, eligibility by year
- **Weekly check-in**: the agent re-plans, drops nice-to-haves and says why
- **Approval cards**: applying or changing your goal always needs a click

## Login

`login.html` offers email/password, Google, and a guest option. Each account gets its own saved plan.

- **Demo mode (default):** works with no setup, but accounts live only in the browser and are not secure. Good for demos.
- **Real accounts:** create a project at https://console.firebase.google.com, enable **Authentication** with the Email/Password and Google providers, add your Vercel domain under **Authentication > Settings > Authorized domains**, then paste your web config into `public/firebase-config.js`.

Note: plan data is still saved in the browser, per user. Move it to Firestore if you need it to follow users across devices.

## Architecture

```
public/            static frontend (no build step)
  index.html, style.css, app.js     the app
  login.html, login.css, login.js   sign in and create account
  auth.js, firebase-config.js       auth layer (Firebase or demo mode)
  data/opportunities.json   curated fallback list
api/agent.js       Vercel serverless function, calls Gemini (key stays server-side)
vercel.json        config
```

Four agent prompts (`directions`, `roadmap`, `projects`, `replan`) live in `api/agent.js`. Each returns structured JSON. Opportunity matching is plain code, so the score is explainable. Progress is saved in the browser's `localStorage`.

## Run locally

```bash
npm i -g vercel
cp .env.example .env     # add your GEMINI_API_KEY
vercel dev
```

Get a free key at https://aistudio.google.com/apikey

## Deploy to Vercel

1. Push this repo to GitHub.
2. In Vercel: **Add New → Project**, import the repo. Leave the framework as "Other".
3. Under **Environment Variables**, add `GEMINI_API_KEY` (optionally `GEMINI_MODEL`).
4. Click **Deploy**.

## Honest limits

- `opportunities.json` is a sample list. Dates change, so always confirm on the official site.
- AI output is guidance, not a guarantee. The student makes every decision.
- The rate limit in `api/agent.js` is per serverless instance; use Vercel KV or Upstash for production.

## Roadmap

Live search grounding for opportunities, Telugu and Hindi voice input, a college dashboard showing cohort skill gaps, Telegram or email weekly reminders via n8n.

## License

MIT
