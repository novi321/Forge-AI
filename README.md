# Forge Astral

Merged Forge home screen and Forge Exam Hub. Clicking **Forge Exam Hub** opens the Exam Hub inside the app. The project includes Firebase anonymous-auth presence and Realtime Database mirroring, Cloudinary unsigned uploads using the supplied upload preset, and a Render `/api/ask` endpoint using rotating Gemini keys.

## Run locally

```bash
npm install
cp .env.example .env
# Edit .env with your rotated secrets
npm start
```

Open `http://localhost:10000`.

## Render

Create or connect the GitHub repository, choose **Web Service**, set:

- Build command: `npm install`
- Start command: `npm start`
- Environment: `Node`
- Add `PORT=10000` (Render also supplies PORT automatically; the server honors either value)
- Add `GEMINI_KEYS` as a comma-separated secret list
- Add `GROQ_API_KEY` and `PIXABAY_API_KEY` as secrets for future provider routes

Set the health check path to `/health`. After deploy, the service should be available at `https://forge-astral.onrender.com`.

## Firebase

Enable **Anonymous** sign-in in Firebase Authentication and publish `database.rules.json` to Realtime Database. The browser config is intentionally present in the frontend; Firebase web config is not a server secret, but database rules are mandatory.

## Cloudinary

The app uses the unsigned preset `novi_uploads` in cloud `iiu9xncx`. For production, restrict the preset's allowed formats, size, and folder in Cloudinary settings.

## Important security action

The supplied message contained live Gemini, Groq, and Pixabay credentials. They were not committed here. Rotate/revoke all of those keys in their provider dashboards, then add the replacements only as Render environment secrets.
