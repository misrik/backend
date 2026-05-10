Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", {
      headers: corsHeaders(),
    });
  }

  try {
    const HROMADY_URL =
      "https://vysfpcckuddqcmfneoov.supabase.co/storage/v1/object/public/geo/ukraine/hromady.json";

    const response = await fetch(HROMADY_URL);

    if (!response.ok) {
      throw new Error(`Не вдалося завантажити hromady.json: ${response.status}`);
    }

    const hromadyData = await response.json();

    const features = hromadyData?.features ?? [];

    if (!Array.isArray(features)) {
      throw new Error("Некоректний формат hromady.json: features не знайдено");
    }

    const seen = new Set<string>();

    const locations = features
      .map((feature: any) => {
        const p = feature?.properties ?? {};

        const hromada = cleanText(p.hromada);
        const rayon = cleanText(p.rayon);
        const region = cleanText(p.region);

        return {
          hromada,
          rayon,
          region,
        };
      })
      .filter((item: any) => item.hromada && item.rayon && item.region)
      .filter((item: any) => {
        const key = normalizeKey(
          `${item.hromada}|${item.rayon}|${item.region}`
        );

        if (seen.has(key)) return false;

        seen.add(key);
        return true;
      })
      .sort((a: any, b: any) => {
        const byRegion = a.region.localeCompare(b.region, "uk");
        if (byRegion !== 0) return byRegion;

        const byRayon = a.rayon.localeCompare(b.rayon, "uk");
        if (byRayon !== 0) return byRayon;

        return a.hromada.localeCompare(b.hromada, "uk");
      });

    return new Response(
      JSON.stringify({
        locations,
        count: locations.length,
      }),
      {
        status: 200,
        headers: {
          ...corsHeaders(),
          "Content-Type": "application/json; charset=utf-8",
        },
      }
    );
  } catch (error) {
    return new Response(
      JSON.stringify({
        error: "Помилка сервера",
        details: String(error),
      }),
      {
        status: 500,
        headers: {
          ...corsHeaders(),
          "Content-Type": "application/json; charset=utf-8",
        },
      }
    );
  }
});

function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers":
      "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "GET, OPTIONS",
  };
}

function cleanText(value: unknown): string {
  if (!value || typeof value !== "string") return "";

  return value.replace(/\s+/g, " ").trim();
}

function normalizeKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[’'`]/g, "'")
    .replace(/\s+/g, " ");
}