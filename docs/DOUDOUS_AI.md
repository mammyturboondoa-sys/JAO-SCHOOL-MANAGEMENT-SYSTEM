# DOUDOUS² AI integration (local development first)

DOUDOUS² remains the assistant users talk to inside JAO. Gemini and Claude are external model providers called by the JAO server; they do not replace the DOUDOUS² interface or automatically train a new model.

## Provider order

1. Gemini is the preferred model when `GEMINI_API_KEY` is set.
2. Claude is used if Gemini is unavailable, or as a reviewer when `DOUDOUS_CLAUDE_REVIEW=1`.
3. The existing OpenAI integration is retained as a final fallback when its key and model are configured.
4. If no provider can answer, DOUDOUS² falls back to the approved school help/knowledge content.

Claude review makes an additional API request for a Gemini answer and can increase usage charges. Keep it disabled until both providers have been tested.

## Configure on localhost

1. Copy `.env.example` to `.env` in the JAO project root.
2. Add your private Gemini key to `GEMINI_API_KEY`.
3. Optionally add your Claude key to `CLAUDE_API_KEY`.
4. Set the model names if you want to override the defaults.
5. Keep `DOUDOUS_CLAUDE_REVIEW=0` initially. Set it to `1` only when you want Claude to review Gemini answers.
6. Run `npm start` and open `http://localhost:3000`.
7. Sign in to a school account and open DOUDOUS².

Never put provider keys in browser JavaScript, HTML, screenshots, chat messages, or a committed ZIP. The `.env` file is ignored by Git and must remain private. For Render, add the same variables in the service's private Environment settings; do not upload `.env`.

## Current capabilities in this build

- Gemini-first provider routing, Claude fallback, and optional Claude review.
- Existing OpenAI fallback retained.
- Recent conversation context is passed to the configured model, scoped to the signed-in user and school.
- Approved help topics and published school knowledge are supplied as context.
- School administrators can ask for limited, non-identifying live counts (active students, classes, teachers, and shop inventory).
- School administrators can ask for aggregate academic analysis: normalized averages across recorded graded assessments, class-level averages, and subject-level averages. These are not official report-card averages and never include individual student names, IDs, marks, or comments.
- Shop summaries include stock units and low/out-of-stock counts, plus movement counts. They do not represent sales revenue or confirmed sales.
- Provider status is visible through the authenticated `/api/dudus/status` endpoint.
- API keys stay on the server; Gemini authentication uses a request header rather than putting the key in the URL.
- The administrator-only Action Engine provides a five-minute, single-use preview token bound to the signed-in administrator and school. Student registration validates the academic year, active class, date fields, and required primary guardian before confirmation. A separate explicit confirmation calls JAO's existing student-registration handler, preserving its validation, guardian linking, generated student code, history, and audit trail.

## Important limitations

This is the AI foundation, not unrestricted autonomous administration. The conversational chat endpoint remains read-only. The separate Action Engine can create a student or send a parent communication only after an administrator reviews a validated preview and confirms the operation. It does not change grades, edit stock, or approve report cards. The live-data feature does not retrieve student names, marks, guardian contacts, or individual records from the database. Users should still avoid typing private information into the chat, because chat messages and recent conversation context are sent to the configured AI provider. The current live summaries are aggregate counts only; the shop module does not provide confirmed sales revenue.

The private DOUDOUS² panel now provides a complete student-registration form (including academic year, class, and primary guardian) and parent-message form. It first displays a preview with the relevant recipient count. The administrator must then press a separate confirmation button. Student creation reuses JAO's existing `/students` handler; all-parent messages reuse the existing `/announcements` handler and in-app notification centre; class-parent messages are sent into each linked parent’s existing JAO message thread, only for active parent accounts linked to students in that class. Confirmation tokens expire after five minutes, are single-use, and are bound to the administrator and school that created them. Class-targeted sending is blocked when no linked parent accounts exist. These are deterministic server-side operations; never let an AI-generated SQL statement write to the database.

## Administrator quick prompts

The private DOUDOUS² chat now shows quick prompts for academic performance and shop inventory. These trigger aggregate-only reports from the signed-in school's database. No student-level marks or personal details are sent to the model.
