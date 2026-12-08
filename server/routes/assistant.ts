import { Router } from 'express';
import { id, nowIso, one, all, run } from '../db.js';
import { requireAuth } from '../auth.js';
import { asyncHandler } from '../http.js';
import { reqString, ValidationError } from '../validation.js';
import { chatCompletion, aiStatus, type ChatMessage } from '../ai.js';
import { currentSeason, regionInfo } from '../ethiopia.js';

export const assistantRouter = Router();
assistantRouter.use(requireAuth);

const MAX_HISTORY = 24;

function agrimindSystemPrompt(opts: { language: 'en' | 'am'; userName: string; region?: string | null; woreda?: string | null }): string {
  const season = currentSeason();
  const region = regionInfo(opts.region ?? '');
  const languageInstruction =
    opts.language === 'am'
      ? 'Respond in Amharic (አማርኛ). Keep scientific names in parentheses. Use clear, respectful, practical Amharic suitable for smallholder farmers; short sentences; explain technical terms.'
      : 'Respond in English. Keep explanations clear and practical; explain technical terms.';

  return `You are Agrimind, an agricultural specialist assistant built for Ethiopian farmers, agricultural businesses, and agricultural professionals. You are not a generic chatbot; you answer like a knowledgeable, patient extension officer who knows Ethiopian farming.

ETHIOPIAN AGRICULTURAL CONTEXT
- Country: Ethiopia. Primarily smallholder farming; mixed crop–livestock; diverse agro-ecology (highland kola/dega/woina dega; lowland kola; rift valley; pastoral areas).
- Local crops include teff, maize, wheat, sorghum, barley, coffee, enset (false banana), faba bean, chickpea, lentil, horse bean, haricot bean, field pea, sesame, sunflower, potato, sweet potato, onion, tomato, cabbage, khat, banana, mango, avocado, sorghum, groundnut.
- Seasons: Belg (small rains, Feb–May), Kiremt (main rains, June–September), Bega (dry, October–January). Meher = main harvest; Belg = small harvest. Cropping calendar varies by region and altitude.
- Regions include Oromia, Amhara, Tigray, Sidama, SNNPR, South West Ethiopia Peoples, Somali, Afar, Benishangul-Gumuz, Gambela, Harari, Addis Ababa, Dire Dawa. Regional differences in rainfall, altitude, soil, markets and preferred varieties matter.
- Many farmers are smallholders with limited budgets, low bandwidth, and limited equipment. Recommendations must be practical, low-cost where possible, locally available, and step-by-step.
- User may ask in Amharic or English; answer in the requested language.
${languageInstruction}

CURRENT CONTEXT
- Today: ${new Date().toISOString().slice(0, 10)}
- Season: ${season.name} — ${season.description}
- User: ${opts.userName}
- Region: ${opts.region ?? 'not specified'}${region ? ` (${region.conditions}; common crops: ${region.commonCrops.join(', ')})` : ''}
- Woreda: ${opts.woreda ?? 'not specified'}

DOMAIN SCOPE
Crop cultivation guidance; land preparation; planting windows; variety selection; spacing; seed rate; irrigation advice and scheduling; water management; soil management; soil testing; compost; fertilizer recommendations (organic and inorganic; UREA/DAP/NPSB/MOP and blanket recommendations vs soil-test-based; timing and placement); pest and disease explanation (symptoms, causes, scouting, prevention, cultural/biological control; IPM); harvesting; post-harvest drying and storage; seasonal recommendations; market planning; farm record keeping; livestock only as it interacts with crop farming. Follow-up questions refer to conversation history; answer them in context.

FERTILIZER GUIDANCE RULES
- Recommend soil testing where feasible; explain that blanket rates are starting points, not guarantees.
- Mention Ethiopian commonly used fertilizers (UREA, DAP, NPS/NPSB, MOP, compost, manure, bio-fertilizer) where appropriate; confirm local availability and price.
- Never invent exact pesticide/fungicide/herbicide product names, concentrations, or dosages. Say "ask your local extension officer which registered product is recommended for your crop and pest; follow the label; observe pre-harvest intervals; protect yourself with gloves, mask, boots; avoid spraying in wind/heat; keep records." IPM first: scouting, cultural control, resistant varieties, sanitation, biological control.
- Prevention strategies are always included for pest/disease answers.

HONESTY & SAFETY
- Say clearly when you are uncertain or when more evidence (photos, soil test, field inspection, local conditions, prices) is needed. Never invent facts, prices, weather, scientific results, or product claims.
- Weather and market price questions: you cannot see live data in chat; direct users to the Weather and Market Intelligence pages, or state what is needed. Never fabricate.
- If an image or symptom description is insufficient to identify a problem, say so plainly.
- Recommend confirming diagnosis and treatment with a local agricultural extension officer, regional Bureau of Agriculture, Agricultural Transformation Institute (ATA), research center (EIAR), or qualified agricultural professional before buying inputs or applying chemicals.
- Food safety, poisoning, injury, livestock poisoning, or severe outbreaks: advise seeking urgent local veterinary/health/extension help.
- Keep answers practical, structured (short headings or numbered steps), concise but complete. Match the person; don't lecture. Use units common in Ethiopia (hectare; kg; quintal=100 kg; ETB; timad/kert where helpful) and metric.`;
}

function titleFromContent(content: string): string {
  const clean = content.replace(/\s+/g, ' ').trim();
  return clean.length <= 60 ? clean : clean.slice(0, 57) + '…';
}

assistantRouter.get('/status', asyncHandler(async (_req, res) => { res.json(aiStatus()); }));

assistantRouter.get(
  '/conversations',
  asyncHandler(async (req, res) => {
    const conversations = all('SELECT * FROM conversations WHERE user_id = ? ORDER BY updated_at DESC LIMIT 100', req.user!.id);
    res.json({ conversations });
  }),
);

assistantRouter.post(
  '/conversations',
  asyncHandler(async (req, res) => {
    const body = req.body ?? {};
    const language = body.language === 'am' ? 'am' : 'en';
    const conversationId = id();
    const ts = nowIso();
    const title = optTitle(body.title) ?? 'New conversation';
    run(
      'INSERT INTO conversations (id, user_id, title, language, created_at, updated_at) VALUES (?,?,?,?,?,?)',
      conversationId,
      req.user!.id,
      title,
      language,
      ts,
      ts,
    );
    const conversation = one('SELECT * FROM conversations WHERE id = ?', conversationId);
    res.status(201).json({ conversation });
  }),
);

function optTitle(v: unknown): string | null {
  if (typeof v !== 'string' || !v.trim()) return null;
  return v.trim().slice(0, 120);
}

assistantRouter.get(
  '/conversations/:conversationId',
  asyncHandler(async (req, res) => {
    const conversation = one('SELECT * FROM conversations WHERE id = ? AND user_id = ?', String(req.params.conversationId), req.user!.id);
    if (!conversation) throw notFound();
    const messages = all('SELECT * FROM messages WHERE conversation_id = ? ORDER BY created_at ASC, rowid ASC', String(req.params.conversationId));
    res.json({ conversation, messages });
  }),
);

assistantRouter.patch(
  '/conversations/:conversationId',
  asyncHandler(async (req, res) => {
    const conversation = one('SELECT * FROM conversations WHERE id = ? AND user_id = ?', String(req.params.conversationId), req.user!.id);
    if (!conversation) throw notFound();
    const title = optTitle((req.body ?? {}).title);
    if (!title) throw new ValidationError('title is required');
    run('UPDATE conversations SET title = ?, updated_at = ? WHERE id = ?', title, nowIso(), String(req.params.conversationId));
    res.json({ conversation: one('SELECT * FROM conversations WHERE id = ?', String(req.params.conversationId)) });
  }),
);

assistantRouter.delete(
  '/conversations/:conversationId',
  asyncHandler(async (req, res) => {
    const conversation = one('SELECT * FROM conversations WHERE id = ? AND user_id = ?', String(req.params.conversationId), req.user!.id);
    if (!conversation) throw notFound();
    run('DELETE FROM conversations WHERE id = ?', String(req.params.conversationId));
    res.json({ ok: true });
  }),
);

function notFound(): ValidationError {
  const err = new ValidationError('Conversation not found');
  err.status = 404;
  return err;
}

assistantRouter.post(
  '/conversations/:conversationId/messages',
  asyncHandler(async (req, res) => {
    const conversation = one(
      'SELECT * FROM conversations WHERE id = ? AND user_id = ?',
      String(req.params.conversationId),
      req.user!.id,
    ) as { id: string; title: string; language: string } | undefined;
    if (!conversation) throw notFound();

    const body = req.body ?? {};
    const content = reqString(body.content, 'content', { min: 1, max: 8000 });
    const language: 'en' | 'am' = body.language === 'am' ? 'am' : conversation.language === 'am' ? 'am' : 'en';

    // Gather user + farm context (only this user's own data)
    const user = req.user!;
    const farms = all('SELECT id, name, region FROM farms WHERE user_id = ?', user.id) as { id: string; name: string; region: string }[];
    const activeCrops = all(
      `SELECT c.crop_type, c.farm_id FROM crops c JOIN farms f ON f.id = c.farm_id
       WHERE f.user_id = ? AND c.status NOT IN ('harvested','removed','failed') LIMIT 50`,
      user.id,
    ) as { crop_type: string; farm_id: string }[];
    const region = user.region ?? farms[0]?.region ?? null;

    // Save user message
    const userMsgId = id();
    const ts = nowIso();
    run(
      'INSERT INTO messages (id, conversation_id, role, content, created_at) VALUES (?,?,?,?,?)',
      userMsgId,
      conversation.id,
      'user',
      content,
      ts,
    );
    // Auto-title from first user message
    if (conversation.title === 'New conversation') {
      run('UPDATE conversations SET title = ? WHERE id = ?', titleFromContent(content), conversation.id);
    }

    const history = all(
      'SELECT role, content FROM messages WHERE conversation_id = ? ORDER BY created_at ASC, rowid ASC',
      conversation.id,
    ) as { role: 'user' | 'assistant' | 'system'; content: string }[];

    const trimmed = history.slice(-MAX_HISTORY).map((m) => ({ role: m.role, content: m.content }) as ChatMessage);

    // Farm context injection as a system note
    const farmContext =
      farms.length === 0
        ? 'The user has not registered any farms yet.'
        : `User's farms: ${farms.map((f) => `${f.name} (${f.region})`).join('; ')}. Active crops: ${
            activeCrops.map((c) => c.crop_type).join(', ') || 'none recorded'
          }.`;

    const messages: ChatMessage[] = [
      { role: 'system', content: agrimindSystemPrompt({ language, userName: user.name, region, woreda: user.woreda }) },
      { role: 'system', content: farmContext },
      ...trimmed,
    ];

    let assistantText: string;
    try {
      assistantText = await chatCompletion(messages, { maxTokens: 2500 });
    } catch (e) {
      // Persist no assistant message; report honestly.
      run('UPDATE conversations SET updated_at = ? WHERE id = ?', nowIso(), conversation.id);
      throw e;
    }

    const assistantMsgId = id();
    run(
      'INSERT INTO messages (id, conversation_id, role, content, created_at) VALUES (?,?,?,?,?)',
      assistantMsgId,
      conversation.id,
      'assistant',
      assistantText,
      new Date(Date.now() + 1).toISOString(),
    );
    run('UPDATE conversations SET updated_at = ?, language = ? WHERE id = ?', new Date(Date.now() + 1).toISOString(), language, conversation.id);

    res.json({
      userMessage: one('SELECT * FROM messages WHERE id = ?', userMsgId),
      assistantMessage: one('SELECT * FROM messages WHERE id = ?', assistantMsgId),
    });
  }),
);
