export interface Farm {
  id: string; user_id: string; name: string; region: string; zone: string | null; woreda: string | null; kebele: string | null; village: string | null;
  latitude: number | null; longitude: number | null; altitude_m: number | null; land_size_hectares: number; ownership: string | null; description: string | null;
  soil_type: string | null; soil_ph: number | null; soil_organic_matter: number | null; soil_notes: string | null;
  created_at: string; updated_at: string; active_crops?: number; total_crops?: number;
}

export interface Crop {
  id: string; farm_id: string; crop_type: string; variety: string | null; area_hectares: number | null; planting_date: string | null; expected_harvest_date: string | null;
  season: string | null; status: string; health: string; health_notes: string | null; notes: string | null; created_at: string; updated_at: string; farm_name?: string;
}

export interface Activity { id: string; farm_id: string; crop_id: string | null; type: string; title: string; description: string | null; activity_date: string; created_at: string; farm_name?: string }
export interface IrrigationRecord { id: string; farm_id: string; crop_id: string | null; irrigation_date: string; method: string | null; amount_mm: number | null; duration_minutes: number | null; source: string | null; notes: string | null; created_at: string }
export interface FertilizerRecord { id: string; farm_id: string; crop_id: string | null; applied_date: string; fertilizer_type: string; quantity_kg_per_hectare: number | null; total_quantity_kg: number | null; application_method: string | null; notes: string | null; created_at: string }
export interface HarvestSchedule { id: string; farm_id: string; crop_id: string | null; scheduled_date: string; quantity_estimate: number | null; unit: string | null; status: string; notes: string | null; created_at: string; updated_at: string; farm_name?: string; crop_type?: string | null }

export interface WeatherReport {
  location: { latitude: number; longitude: number; timezone: string | null };
  locationName?: string | null;
  current: { time: string; temperature: number | null; humidity: number | null; precipitation: number | null; weatherCode: number | null; condition: string; windSpeed: number | null };
  daily: { date: string; maxTemp: number | null; minTemp: number | null; precipitationSum: number | null; weatherCode: number | null; condition: string; maxWindSpeed: number | null }[];
  alerts: { type: string; severity: 'info' | 'warning' | 'critical'; title: string; detail: string; date?: string }[];
  irrigation: { action: 'irrigate' | 'reduce' | 'delay' | 'monitor'; title: string; reason: string; suggestion: string };
  source: 'open-meteo'; sourceUrl: string; fetchedAt: string;
}

export interface Listing {
  id: string; user_id: string; title: string; description: string; category: string; price: number; currency: string; unit: string | null; quantity: number | null;
  region: string | null; location: string | null; image_url: string | null; contact_phone: string | null; contact_email: string | null; status: string; created_at: string; updated_at: string; seller_name?: string;
}

export interface MarketPrice {
  id: string; crop: string; region: string; market: string | null; price_per_unit: number; unit: string; currency: string; price_date: string; source: string | null;
  verification_status: 'verified' | 'manual' | 'estimated' | 'reported'; recorded_by: string | null; notes: string | null; created_at: string;
}

export interface NotificationItem { id: string; type: string; title: string; body: string | null; link: string | null; read: number; created_at: string }

export interface Conversation { id: string; title: string; language: string; created_at: string; updated_at: string }
export interface ChatMessage { id: string; conversation_id: string; role: 'user' | 'assistant' | 'system'; content: string; created_at: string }

export interface Diagnosis {
  status: 'identified' | 'uncertain' | 'insufficient_evidence' | 'unavailable';
  crop: string | null; observedSymptoms: string[]; identification: string | null; scientificName: string | null;
  confidence: 'low' | 'medium' | 'high' | 'insufficient'; confidenceScore: number | null; confidenceNote: string;
  evidence: string[]; possibleCauses: string[]; treatment: string[]; prevention: string[]; severity: 'low' | 'moderate' | 'high' | 'unknown';
  recommendedNextSteps: string[]; uncertainty: string; disclaimer: string; imageAssessed: boolean; source: 'ai' | 'none'; model?: string;
}

export interface DiagnosisRecord { id: string; crop_type: string | null; symptoms: string | null; status: string; created_at: string; diagnosis: Diagnosis | null; image_mime: string | null }
