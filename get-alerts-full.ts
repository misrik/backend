Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", {
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers":
          "authorization, x-client-info, apikey, content-type",
        "Access-Control-Allow-Methods": "GET, OPTIONS",
      },
    });
  }

  try {
    const TOKEN = Deno.env.get("ALERTS_IN_UA_TOKEN");
    
    const HROMADY_URL =
      "https://vysfpcckuddqcmfneoov.supabase.co/storage/v1/object/public/geo/ukraine/hromady.json";

    const RAYONY_URL =
      "https://vysfpcckuddqcmfneoov.supabase.co/storage/v1/object/public/geo/ukraine/rayony.json";

    const REGIONY_URL =
      "https://vysfpcckuddqcmfneoov.supabase.co/storage/v1/object/sign/geo/regiony.json?token=eyJraWQiOiJzdG9yYWdlLXVybC1zaWduaW5nLWtleV8xYzI0ZDU5YS1kNWQ1LTRhMmMtOTk0MC00MzY0M2Y1MTgxYjMiLCJhbGciOiJIUzI1NiJ9.eyJ1cmwiOiJnZW8vcmVnaW9ueS5qc29uIiwiaWF0IjoxNzc3NDUxMTAyLCJleHAiOjMxNzEzNzQ1MTEwMn0.os2V_HxH_lzRpVYGetn6FykItZ5s691hGNefiepZGKc";

    const [activeResponse, hromadyResponse, rayonyResponse, regionyResponse] =
      await Promise.all([
        fetch("https://api.alerts.in.ua/v1/alerts/active.json", {
          headers: {
            Authorization: `Bearer ${TOKEN}`,
          },
        }),
        fetch(HROMADY_URL),
        fetch(RAYONY_URL),
        fetch(REGIONY_URL),
      ]);

    if (!activeResponse.ok) {
      throw new Error("Не вдалося отримати активні тривоги");
    }

    if (!hromadyResponse.ok || !rayonyResponse.ok || !regionyResponse.ok) {
      throw new Error("Не вдалося отримати geojson файли");
    }

    const activeData = await activeResponse.json();
    const hromady = await hromadyResponse.json();
    const rayony = await rayonyResponse.json();
    const regiony = await regionyResponse.json();

    const activeLocations = (activeData.alerts || [])
      .map((alert: any) => ({
        title: normalizeName(alert.location_title),
        oblast: normalizeName(alert.location_oblast),
        raion: normalizeName(alert.location_raion),
        type: alert.location_type,
        alertType: alert.alert_type,
        originalTitle: alert.location_title,
        originalOblast: alert.location_oblast,
        originalRaion: alert.location_raion,
      }))
      .filter((item: any) => item.title || item.oblast || item.raion);

    return new Response(
      JSON.stringify({
        activeLocations,
        geo: {
          hromady,
          rayony,
          regiony,
        },
      }),
      {
        status: 200,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Access-Control-Allow-Origin": "*",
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
          "Content-Type": "application/json; charset=utf-8",
          "Access-Control-Allow-Origin": "*",
        },
      }
    );
  }
});

function normalizeName(value: unknown): string {
  if (!value || typeof value !== "string") return "";

  return value
    .trim()
    .toLowerCase()
    .replace(/[’'`]/g, "'")
    .replace(/\bтериторіальна\s+громада\b/g, "громада")
    .replace(/\bміська\s+громада\b/g, "громада")
    .replace(/\bселищна\s+громада\b/g, "громада")
    .replace(/\bсільська\s+громада\b/g, "громада")
    .replace(/\bміська\b/g, "")
    .replace(/\bселищна\b/g, "")
    .replace(/\bсільська\b/g, "")
    .replace(/\bобласть\b/g, "")
    .replace(/\bобл\.\b/g, "")
    .replace(/\bрайон\b/g, "")
    .replace(/\s+/g, " ")
    .trim();
}