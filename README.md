# DevTask AI

An AI-assisted project workspace. Upload project PDFs, ask questions grounded in those documents, and turn feature briefs into saved engineering tasks.

## Run locally

1. Start PostgreSQL and MongoDB Atlas (with a `vector_index` on `document_chunks.embedding`), then set the existing environment variables in `server/.env` and `ai-service/.env`.
2. In `server`, run `npx prisma generate`, apply your Prisma migration, then run `npm.cmd run dev`.
3. In `ai-service`, install its Python dependencies and start FastAPI on port `8000` (for example: `uvicorn app.main:app --reload --port 8000`).
4. In `client`, run `npm.cmd run dev`. Open the address shown by Vite (normally `http://localhost:5173`).

The API defaults to port `5000` and the client uses it through `VITE_API_URL`. Set `VITE_API_URL` if the API is hosted elsewhere.

## Included flows

- Register and sign in
- Create and select owned projects
- Add tasks and change their status
- Upload and index project PDF documents
- Ask document-grounded AI questions with sources
- Generate and save AI-created engineering tasks
