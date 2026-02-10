# Healthcare Doctor-Patient Translation Bridge

Real-time translation bridge between a doctor and a patient with audio clips, persistent conversation history, search, and AI summaries.

## Live Demo

- Deployed link: TBD (add your deployment URL here)

## Features

- Role-based chat for Doctor and Patient with near real-time translation.
- Audio recording in the browser and playback inside the conversation thread.
- Persistent conversation logging with timestamps.
- Conversation search with highlighted matches and context.
- AI-generated clinical summary highlighting symptoms, diagnoses, medications, and follow-up actions.

## Tech Stack

- Next.js App Router (TypeScript)
- Prisma ORM with SQLite
- Tailwind CSS
- OpenAI API for translation and summarization

## AI Tools and Resources

- OpenAI Chat Completions for translation and summary generation.

## Local Setup

1. Install dependencies:

	```bash
	npm install
	```

2. Configure environment variables:

	```bash
	copy .env.example .env.local
	```

	Then update `OPENAI_API_KEY` in `.env.local`.

3. Initialize the database:

	```bash
	npx prisma migrate dev --name init
	```

4. Run the development server:

	```bash
	npm run dev
	```

## Known Limitations

- Audio is stored locally under `public/uploads`, which is suitable for local development but not for serverless platforms without persistent storage.
- Audio is not transcribed by the server; translation is based on typed text. Audio clips are stored and playable for review.
- Error handling is basic and assumes valid OpenAI credentials.

## Project Structure

- `src/app` - UI and API routes
- `src/lib` - Prisma and OpenAI helpers
- `prisma` - Database schema and migrations
