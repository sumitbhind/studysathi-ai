# StudySathi AI

An AI-powered study companion. Upload notes, textbook chapters and previous-year papers; ask source-grounded questions and generate focused revision plans.

## Run locally

1. Start PostgreSQL and MongoDB Atlas (with a `vector_index` on `document_chunks.embedding`), then set the existing environment variables in `server/.env` and `ai-service/.env`.
2. In `server`, run `npx prisma generate`, apply your Prisma migration, then run `npm.cmd run dev`.
3. In `ai-service`, run `pip install -r requirements.txt`, then start FastAPI on port `8000` (for example: `uvicorn app.main:app --reload --port 8000`).
4. In `client`, run `npm.cmd run dev`. Open the address shown by Vite (normally `http://localhost:5173`).

The API defaults to port `5000` and the client uses it through `VITE_API_URL`. Set `VITE_API_URL` if the API is hosted elsewhere.

## Included flows

- Register and sign in
- Add and select subjects
- Build a study plan and update study progress
- Upload and index notes, textbook chapters and question papers
- Ask source-grounded questions from uploaded study material
- Generate and save AI-created revision activities
