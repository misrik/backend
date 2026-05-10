Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", {
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
        "Access-Control-Allow-Methods": "GET, OPTIONS",
      },
    });
  }

  try {
    const TOKEN = Deno.env.get("ALERTS_IN_UA_TOKEN");

    const response = await fetch(
      "https://api.alerts.in.ua/v1/alerts/active.json",
      {
        headers: {
          Authorization: `Bearer ${TOKEN}`,
        },
      }
    );

    if (!response.ok) {
      throw new Error(`alerts.in.ua error: ${response.status}`);
    }

    const data = await response.json();
    const grouped: Record<string, any> = {};

    for (const alert of data.alerts || []) {
      const oblast = alert.location_oblast || alert.location_title || "Невідомо";
      const raion = alert.location_raion || null;

      if (!grouped[oblast]) {
        grouped[oblast] = {
          locationTitle: oblast,
          activeAlerts: [],
          districts: [],
        };
      }

      if (!grouped[oblast].activeAlerts.includes(alert.alert_type)) {
        grouped[oblast].activeAlerts.push(alert.alert_type);
      }

      if (raion && !grouped[oblast].districts.some((d: any) => d.name === raion)) {
        grouped[oblast].districts.push({
          name: raion,
          alert: true,
        });
      }
    }

    return new Response(JSON.stringify({ states: grouped }), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Access-Control-Allow-Origin": "*",
      },
    });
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