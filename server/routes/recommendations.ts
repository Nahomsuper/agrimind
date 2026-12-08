import { Router } from 'express';
import { all } from '../db.js';
import { requireAuth } from '../auth.js';
import { asyncHandler } from '../http.js';
import { aiConfigured, chatCompletion } from '../ai.js';
import { currentSeason, seasonalRecommendations, type Recommendation } from '../ethiopia.js';

export const recommendationsRouter = Router();
recommendationsRouter.use(requireAuth);

interface RecommendationResponse {
  source: 'ai' | 'seasonal_rules';
  season: string;
  generatedAt: string;
  recommendations: Recommendation[];
  disclaimer: string;
}

const DISCLAIMER =
  'General agricultural guidance, not verified advice for your specific field. Confirm with your local extension officer, soil test results, and current market information.';

recommendationsRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const userId = req.user!.id;
    const language: 'en' | 'am' = req.query.language === 'am' ? 'am' : 'en';
    const season = currentSeason();

    const activeCrops = all(
      `SELECT DISTINCT c.crop_type FROM crops c JOIN farms f ON f.id = c.farm_id
       WHERE f.user_id = ? AND c.status NOT IN ('harvested','removed','failed')`,
      userId,
    ).map((r) => (r as { crop_type: string }).crop_type);
    const region = req.user!.region ?? ((all('SELECT region FROM farms WHERE user_id = ? LIMIT 1', userId)[0] as { region: string } | undefined)?.region ?? null);
    const farmCount = (all('SELECT COUNT(*) AS c FROM farms WHERE user_id = ?', userId)[0] as { c: number }).c;

    if (!aiConfigured()) {
      const local = seasonalRecommendations({ crops: activeCrops, region, language });
      const response: RecommendationResponse = {
        source: 'seasonal_rules',
        season: season.name,
        generatedAt: new Date().toISOString(),
        recommendations: local,
        disclaimer: DISCLAIMER + ' (Generated from Ethiopian seasonal rules; no AI provider configured.)',
      };
      res.json(response);
      return;
    }

    try {
      const prompt = `You are Agrimind, an agricultural specialist for Ethiopia. Today is ${new Date().toISOString().slice(0, 10)}. Current season: ${season.name}. Region: ${region ?? 'unknown'}. User has ${farmCount} farm(s). Active crops: ${activeCrops.join(', ') || 'none recorded'}. Provide 5 practical, specific farming recommendations for this farmer right now, considering Ethiopian conditions, local crops, season, region, soil, pests/disease, irrigation, inputs, market timing. Respond in ${language === 'am' ? 'Amharic' : 'English'}. Return ONLY JSON: {"recommendations":[{"title":string,"body":string,"category":string}]}. Be honest about uncertainty; recommend verification with local extension; never invent prices, weather, product names or dosages.`;
      const raw = await chatCompletion([{ role: 'user', content: prompt }], { json: true, maxTokens: 2000 });
      let parsed: { recommendations?: Recommendation[] } | null = null;
      try { parsed = JSON.parse(raw) as { recommendations?: Recommendation[] }; } catch { parsed = null; }
      const recs = Array.isArray(parsed?.recommendations)
        ? parsed!.recommendations!.filter((r) => r && typeof r.title === 'string' && typeof r.body === 'string').slice(0, 6)
        : null;
      if (!recs || recs.length === 0) throw new Error('empty');
      const response: RecommendationResponse = {
        source: 'ai',
        season: season.name,
        generatedAt: new Date().toISOString(),
        recommendations: recs.map((r) => ({ title: r.title, body: r.body, category: typeof r.category === 'string' ? r.category : 'general' })),
        disclaimer: DISCLAIMER,
      };
      res.json(response);
    } catch {
      // Fall back honestly to seasonal rules rather than inventing.
      const local = seasonalRecommendations({ crops: activeCrops, region, language });
      const response: RecommendationResponse = {
        source: 'seasonal_rules',
        season: season.name,
        generatedAt: new Date().toISOString(),
        recommendations: local,
        disclaimer: DISCLAIMER + ' (AI provider unavailable; showing seasonal rule-based guidance.)',
      };
      res.json(response);
    }
  }),
);
