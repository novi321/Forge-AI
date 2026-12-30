# Forge Astral

Merged Forge AI home screen and Forge Exam Hub.

- **Forge AI**: clean LaTeX/MathJax math rendering, 7 rotating Gemini keys (comma-separated on one line), Groq fallback, Pixabay image search (2 images when AI detects an image request), Cloudinary uploads.
- **Forge Exam Hub**: written university format exams, retakes, study packs, tutor, multi-user exam lobbies synced via Firebase Realtime Database, Cloudinary storage for materials/camera photos, persistent sessions.
- **Live URL**: https://forge-astral.onrender.com

## Run locally

```bash
npm install
cp .env.example .env
# Edit .env
npm start