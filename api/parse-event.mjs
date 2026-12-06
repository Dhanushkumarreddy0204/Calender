import { createEventParser } from '../server/event-parser.mjs';

export default createEventParser(process.env.GEMINI_API_KEY, process.env.GEMINI_MODEL);
