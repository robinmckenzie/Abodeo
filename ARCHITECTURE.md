# Abodeo architecture

Abodeo is a web app for managing projects and tasks around the home. This is a map of its main
parts and how they fit together. [README.md](README.md) has the detail of each feature, and
[GLOSSARY.md](GLOSSARY.md) defines the terms.

## Overview

Abodeo is one React Router app in TypeScript, deployed to Vercel. The same codebase holds the React
screens and the server code behind them. There is no separate backend service.

```mermaid
%%{init: {"htmlLabels": false, "flowchart": {"htmlLabels": false}}}%%
flowchart TB
    subgraph Browser
        UI["React screens"]
        LS[("Local storage")]
        UI <--> LS
    end
    subgraph Vercel["Vercel Function"]
        SSR["Page rendering"]
        API["API and demo entry"]
    end
    UI <-->|pages| SSR
    UI <-->|data| API
    API <--> DB[("Neon Postgres")]
    API <--> GA["Google sign-in"]
    API <--> GC["Google Calendar"]
    API --> RS["Resend email"]
```

The server renders each page without any personal data. Once the page has loaded, the browser finds
out who is signed in and fetches or reads their data. A slow or missing database therefore never
holds a page up.

## Main parts

| Part | Where | What it does |
| --- | --- | --- |
| Screens | `app/routes/` | Welcome, dashboard, People, Bin and demo activity. All but the welcome screen share one layout with the menu and the account |
| Projects | `app/projects/` | Projects, tasks, people and images: their rules, interface, storage and server handlers |
| Accounts | `app/account/` | Sign-in and sessions, usage history and the demo. Also the entry point for every API request |
| Calendar | `app/calendar/` | Appointments, through Google Calendar |
| Tour | `app/tour/` | The guided walkthrough for demo visitors, built on driver.js |
| Shared interface | `app/ui/` | Dialogs, icons, floating messages and other small helpers |
| Database scripts | `db/` | SQL that creates the tables, run by hand in Neon. The app never changes the schema |

## How the code is layered

Code is grouped by feature, and each feature follows much the same layers:

1. **Components and hooks** show the data and respond to the user.
2. **Client modules** (`*-client.ts`, `account-*.ts`) make the requests.
3. **API contracts** (`*-api.ts`) define paths, types and limits. Browser and server both import
   them.
4. **Handlers** (`*-handler.server.ts`) check each request and who it is from.
5. **Stores** (`*-store.server.ts`) are the database queries.

Plain modules such as `projects.ts` and `tasks.ts` hold the rules, with no storage or interface code,
so the browser and the server apply the same ones. Files ending `.server.ts` never reach the browser.
Unit tests sit beside the code they test.

Every API request enters through one route, `app/routes/api.ts`, which passes it to
`app/account/account-handler.server.ts`. That creates what the request needs, including its own
database connection pool, sends it to the right handler, and closes the pool afterwards, because a
serverless function can be frozen between requests.

## Where data lives

| Data | Signed out | Signed in |
| --- | --- | --- |
| Projects, tasks, people | Browser local storage | Neon |
| Images | Not available | Neon |
| Appointments | Not available | Google Calendar only, with no copy in Abodeo |
| Accounts, sessions, usage records | Anonymous visit records, in Neon | Neon |

- Signing in moves the browser's projects and people into the account.
- A signed-in account's projects and people are held only in the page's memory, never in browser
  storage, so signing out leaves none of them behind.
- A project is saved as one versioned JSON document, in the same form in both places.
- Edits save automatically. Each save includes the value it was based on, so a change made on another
  device is detected rather than silently overwritten.

## Sign-in and security

- Sign-in is optional, uses Google only, and is run by Better Auth inside the app's own server code.
- The session alone decides whose projects, people and images a request can reach. Requests for them
  also name the account the page is showing, and are refused if it does not match.
- Google's tokens are not kept in the database. A short-lived Calendar token is held in an encrypted,
  `HttpOnly` cookie. The one exception is the demo account's Calendar access, stored encrypted so that
  demo visitors are never sent to Google.

## The demo

`/demo` signs a visitor in to a shared demo account. For a new visitor it first resets that account to
a saved seed (projects, people, images and appointments), with dates moved to suit the day, then offers
the tour. What visitors do is recorded, and Robin follows it on the demo activity page and by email.

## Environments

| Environment | Sign-in and database |
| --- | --- |
| Production | Deployed automatically from `main`. Uses the production database |
| Local | `npm run dev`. Uses a separate database and never reads the production one |
| Vercel preview | Sign-in is off, so it runs on browser storage alone |

Pushing a branch whose name starts with `Preview-` deploys a preview of it, at its own address and behind
a Vercel login. Every other branch except `main` deploys nothing. See Previews in [README.md](README.md).
