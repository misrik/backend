import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const {
      message,
      lat,
      lon,
      accuracy,
      address,
      userEmail,
    } = await req.json();

    if (!message || message.trim().length < 3) {
      return new Response(
        JSON.stringify({ success: false, error: "Message is required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const sentAt = new Date().toISOString();

    const locationText =
      typeof lat === "number" && typeof lon === "number"
        ? `
          <p><b>Координати:</b> ${lat}, ${lon}</p>
          <p><b>Точність:</b> ${accuracy ? `${accuracy} м` : "невідомо"}</p>
          <p><b>Google Maps:</b> 
            <a href="https://www.google.com/maps?q=${lat},${lon}">
              Відкрити локацію
            </a>
          </p>
        `
        : `<p><b>Локація:</b> недоступна</p>`;

    const addressText = address
      ? `<p><b>Уточнена адреса:</b> ${address}</p>`
      : `<p><b>Уточнена адреса:</b> не вказана</p>`;

    const userText = userEmail
      ? `<p><b>Email користувача:</b> ${userEmail}</p>`
      : `<p><b>Email користувача:</b> не вказаний</p>`;

    const brevoResponse = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "api-key": Deno.env.get("BREVO_API_KEY") ?? "",
      },
      body: JSON.stringify({
        sender: {
          name: "SafeWay Emergency",
          email: "emergencyappkpi@gmail.com",
        },
        to: [{ email: "helpkpi@ukr.net" }],
        subject: "🚨 Екстрене повідомлення SafeWay",
        htmlContent: `
          <div style="font-family: Arial, sans-serif; line-height: 1.6;">
            <h2>🚨 Екстрене повідомлення SafeWay</h2>

            <p><b>Час відправки:</b> ${sentAt}</p>
            ${userText}
            ${addressText}
            ${locationText}

            <h3>Повідомлення користувача:</h3>
            <pre style="white-space: pre-wrap; font-family: Arial, sans-serif;">${message}</pre>
          </div>
        `,
      }),
    });

    const data = await brevoResponse.json();

    if (!brevoResponse.ok) {
      return new Response(JSON.stringify({ success: false, error: data }), {
        status: brevoResponse.status,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ success: true, data }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    return new Response(
      JSON.stringify({
        success: false,
        error: error.message || "Unknown error",
      }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
});