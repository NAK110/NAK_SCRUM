# One Next.js application on our own server

NAK Scrum is one TypeScript application built with Next.js, PostgreSQL, Drizzle, and shadcn/ui. It runs with Docker Compose on the company's Linux server. We chose one application over a separate frontend and backend because one person runs it for about 15 people, and one application is easier to deploy, back up, and update. We chose our own server over Vercel, so the code must not depend on services that only Vercel provides.

All Scrum rules live in one rules module that has no Next.js code in it. If another client ever needs a separate backend, that module can move without being rewritten.
