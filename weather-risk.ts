const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

type RiskLevel = "low" | "medium" | "high";

function formatTimeFromUnix(unix: number | null, timezoneOffset: number) {
  if (!unix) return null;

  const date = new Date((unix + timezoneOffset) * 1000);
  const hours = String(date.getUTCHours()).padStart(2, "0");
  const minutes = String(date.getUTCMinutes()).padStart(2, "0");

  return `${hours}:${minutes}`;
}

function getUVInfo(uvi: number | null) {
  if (uvi == null) {
    return {
      uvIndex: null,
      uvLevel: "Недоступно",
      uvRiskDescription: "Дані про УФ-індекс наразі недоступні.",
      uvRecommendation:
        "Орієнтуйтесь на погодні умови: ясне небо, спека та довге перебування на відкритій місцевості можуть підвищувати ризик перегрівання.",
      uvWarning:
        "Якщо дані про УФ недоступні, краще уникати тривалого перебування під прямим сонцем у денні години.",
    };
  }

  const uvIndex = Math.round(uvi * 10) / 10;

  if (uvIndex <= 2) {
    return {
      uvIndex,
      uvLevel: "Низький",
      uvRiskDescription:
        "Рівень ультрафіолетового випромінювання низький. Для більшості людей коротке перебування на сонці є безпечним.",
      uvRecommendation:
        "За тривалого перебування надворі варто мати воду, головний убір і робити перерви в тіні.",
      uvWarning:
        "Ризик сонячних опіків низький, але чутлива шкіра може реагувати навіть на помірне перебування під сонцем.",
    };
  }

  if (uvIndex <= 5) {
    return {
      uvIndex,
      uvLevel: "Помірний",
      uvRiskDescription:
        "Помірний УФ-рівень може спричинити почервоніння або подразнення шкіри при довгому перебуванні на сонці без захисту.",
      uvRecommendation:
        "Використовуйте сонцезахист, головний убір, окуляри та робіть перерви в тіні.",
      uvWarning:
        "Без захисту можливі легкі сонячні опіки, перегрівання та погіршення самопочуття.",
    };
  }

  if (uvIndex <= 7) {
    return {
      uvIndex,
      uvLevel: "Високий",
      uvRiskDescription:
        "Високий рівень ультрафіолету підвищує ризик сонячних опіків, подразнення шкіри, перегрівання та зневоднення.",
      uvRecommendation:
        "Уникайте прямого сонця в обідні години, використовуйте SPF, головний убір, окуляри та легкий закритий одяг.",
      uvWarning:
        "Тривале перебування без захисту може призвести до опіків, погіршення стану шкіри та підвищення ризику шкірних захворювань у майбутньому.",
    };
  }

  if (uvIndex <= 10) {
    return {
      uvIndex,
      uvLevel: "Дуже високий",
      uvRiskDescription:
        "Дуже високий УФ-рівень є небезпечним: сонячні опіки можуть виникнути швидко, особливо у людей зі світлою або чутливою шкірою.",
      uvRecommendation:
        "За можливості залишайтесь у тіні або в приміщенні з 11:00 до 16:00. Використовуйте SPF 30+ або вище, окуляри, головний убір і легкий закритий одяг.",
      uvWarning:
        "Недотримання захисту може спричинити сильні опіки, перегрівання, сонячний удар і довгострокове пошкодження шкіри.",
    };
  }

  return {
    uvIndex,
    uvLevel: "Екстремальний",
    uvRiskDescription:
      "Екстремальний УФ-рівень становить серйозну небезпеку. Опіки можуть виникнути дуже швидко навіть після нетривалого перебування на сонці.",
    uvRecommendation:
      "Уникайте прямого сонця. За можливості залишайтесь у приміщенні або в густій тіні. Використовуйте SPF 50+, закритий легкий одяг, окуляри та головний убір.",
    uvWarning:
      "Перебування без захисту може призвести до сильних опіків, сонячного удару, зневоднення та підвищення ризику серйозних шкірних захворювань у майбутньому.",
  };
}

async function resolveLocation(body: any, apiKey: string) {
  if (typeof body.lat === "number" && typeof body.lon === "number") {
    return {
      lat: body.lat,
      lon: body.lon,
      resolvedLocationName: null,
    };
  }

  const weatherLocation = body.weatherLocation;

  if (typeof weatherLocation !== "string" || weatherLocation.trim().length < 2) {
    throw new Error(
      "Потрібно передати або lat/lon, або weatherLocation. Наприклад: { weatherLocation: 'Kyiv, UA' }"
    );
  }

  const query = weatherLocation.trim();

  const geocodingUrl =
    `https://api.openweathermap.org/geo/1.0/direct` +
    `?q=${encodeURIComponent(query)}` +
    `&limit=1&appid=${apiKey}`;

  const response = await fetch(geocodingUrl);

  if (!response.ok) {
    throw new Error(`OpenWeather geocoding failed: ${await response.text()}`);
  }

  const locations = await response.json();

  if (!Array.isArray(locations) || locations.length === 0) {
    throw new Error("Локацію не знайдено. Спробуйте вказати місто точніше.");
  }

  const found = locations[0];

  return {
    lat: found.lat,
    lon: found.lon,
    resolvedLocationName:
      found.local_names?.uk ||
      found.local_names?.en ||
      found.name ||
      query,
  };
}

function buildWeatherRisk(
  weatherData: any,
  oneCallData: any,
  resolvedLocationName: string | null
) {
  const weather = weatherData.weather?.[0];
  const weatherId = weather?.id ?? 0;

  const timezoneOffset = oneCallData?.timezone_offset ?? 0;
  const current = oneCallData?.current ?? {};
  const today = oneCallData?.daily?.[0] ?? {};

  const temperature = Math.round(weatherData.main?.temp ?? 0);
  const feelsLike = Math.round(weatherData.main?.feels_like ?? current.feels_like ?? temperature);
  const humidity = weatherData.main?.humidity ?? null;
  const pressure = weatherData.main?.pressure ?? null;
  const windSpeed = weatherData.wind?.speed ?? current.wind_speed ?? 0;
  const windGust = weatherData.wind?.gust ?? current.wind_gust ?? null;
  const visibilityMeters = weatherData.visibility ?? current.visibility ?? null;
  const visibilityKm =
    typeof visibilityMeters === "number"
      ? Math.round((visibilityMeters / 1000) * 10) / 10
      : null;
  const cloudiness = weatherData.clouds?.all ?? current.clouds ?? null;

  const rain1h = weatherData.rain?.["1h"] ?? 0;
  const snow1h = weatherData.snow?.["1h"] ?? 0;

  const sunriseTime = formatTimeFromUnix(current.sunrise ?? today.sunrise ?? null, timezoneOffset);
  const sunsetTime = formatTimeFromUnix(current.sunset ?? today.sunset ?? null, timezoneOffset);

  const uvNow = getUVInfo(current.uvi ?? null);
  const uvMaxToday = today.uvi != null ? Math.round(today.uvi * 10) / 10 : null;
  const uvMaxTodayInfo = getUVInfo(uvMaxToday);

  const isThunderstorm = weatherId >= 200 && weatherId < 300;
  const isRain = weatherId >= 500 && weatherId < 600;
  const isSnow = weatherId >= 600 && weatherId < 700;
  const isFogOrDust = weatherId >= 700 && weatherId < 800;

  let riskLevel: RiskLevel = "low";
  const reasons: string[] = [];
  const recommendations: string[] = [];
  const warnings: string[] = [];

  if (isThunderstorm) {
    riskLevel = "high";
    reasons.push("гроза");
    recommendations.push(
      "Уникайте відкритих просторів, дерев, металевих конструкцій і ліній електропередач."
    );
    warnings.push("Під час грози небезпечно перебувати біля води, дерев і металевих об’єктів.");
  }

  if (windSpeed >= 15 || (typeof windGust === "number" && windGust >= 20)) {
    riskLevel = "high";
    reasons.push("сильний вітер або пориви");
    recommendations.push(
      "Не стійте біля дерев, рекламних щитів, балконів і нестійких конструкцій."
    );
    warnings.push("Пориви вітру можуть пошкоджувати легкі конструкції та ускладнювати пересування.");
  } else if ((windSpeed >= 8 || (typeof windGust === "number" && windGust >= 12)) && riskLevel !== "high") {
    riskLevel = "medium";
    reasons.push("посилений вітер");
    recommendations.push(
      "Будьте обережні біля дерев, зупинок, рекламних конструкцій і будівельних майданчиків."
    );
  }

  if (rain1h >= 7) {
    riskLevel = "high";
    reasons.push("сильний дощ");
    recommendations.push("Уникайте низин, підземних переходів і підтоплених ділянок.");
    warnings.push("Інтенсивні опади можуть спричинити локальні підтоплення.");
  } else if ((isRain || rain1h > 0) && riskLevel !== "high") {
    riskLevel = "medium";
    reasons.push("дощ");
    recommendations.push(
      "Перевірте маршрут, візьміть заряджений телефон і уникайте ділянок із ризиком підтоплення."
    );
  }

  if ((isSnow || snow1h > 0) && riskLevel !== "high") {
    riskLevel = "medium";
    reasons.push("сніг або ожеледиця");
    recommendations.push(
      "Плануйте більше часу на дорогу та рухайтесь обережно на слизьких ділянках."
    );
  }

  if (isFogOrDust && riskLevel !== "high") {
    riskLevel = "medium";
    reasons.push("погана видимість");
    recommendations.push(
      "Будьте обережні на дорозі та уникайте пересування без потреби за поганої видимості."
    );
  }

  if (temperature >= 35 || feelsLike >= 38) {
    riskLevel = "high";
    reasons.push("сильна спека");
    recommendations.push(
      "Пийте воду, уникайте прямого сонця, перебувайте в тіні та не залишайте людей або тварин у закритому авто."
    );
    warnings.push("Спека може спричинити перегрівання, зневоднення або сонячний удар.");
  } else if ((temperature >= 30 || feelsLike >= 32) && riskLevel !== "high") {
    riskLevel = "medium";
    reasons.push("спека");
    recommendations.push(
      "Пийте достатньо води, уникайте тривалого перебування на сонці та робіть перерви в тіні."
    );
  }

  if (temperature <= -10 || feelsLike <= -15) {
    riskLevel = "high";
    reasons.push("сильний мороз");
    recommendations.push(
      "Одягайтесь тепло, обмежте довге перебування надворі та тримайте телефон зарядженим."
    );
    warnings.push("Сильний мороз може спричинити переохолодження.");
  } else if ((temperature <= -5 || feelsLike <= -8) && riskLevel !== "high") {
    riskLevel = "medium";
    reasons.push("мороз");
    recommendations.push("Одягайтесь тепліше та будьте обережні на слизьких ділянках.");
  }

  if (uvMaxToday != null && uvMaxToday >= 8 && riskLevel !== "high") {
    riskLevel = "medium";
    reasons.push("високий денний УФ-рівень");
    recommendations.push(
      "У денні години використовуйте сонцезахист, головний убір і намагайтесь перебувати в тіні."
    );
  }

  if (reasons.length === 0) {
    reasons.push("суттєвих погодних ризиків не виявлено");
    recommendations.push("Слідкуйте за оновленнями та тримайте телефон зарядженим.");
  }

  const riskLabel =
    riskLevel === "high" ? "Високий" : riskLevel === "medium" ? "Середній" : "Низький";

  const dailySummary =
    uvMaxToday != null && uvMaxToday >= 8
      ? `Сьогодні максимальний УФ-індекс може досягати ${uvMaxToday} — це ${uvMaxTodayInfo.uvLevel.toLowerCase()} рівень.`
      : uvMaxToday != null
      ? `Сьогодні максимальний УФ-індекс: ${uvMaxToday} (${uvMaxTodayInfo.uvLevel.toLowerCase()} рівень).`
      : "Денний УФ-прогноз наразі недоступний.";

  return {
    locationName: resolvedLocationName || weatherData.name || null,
    openWeatherLocationName: weatherData.name ?? null,

    condition: weather?.description ?? "невідомо",
    icon: weather?.icon ?? null,

    temperature,
    feelsLike,
    humidity,
    pressure,
    windSpeed,
    windGust,
    visibilityKm,
    cloudiness,

    sunriseTime,
    sunsetTime,

    riskLevel,
    riskLabel,
    reasons,
    reason: reasons.join(", "),
    recommendation: recommendations[0],
    recommendations,
    warnings,

    uvIndex: uvNow.uvIndex,
    uvLevel: uvNow.uvLevel,
    uvRiskDescription: uvNow.uvRiskDescription,
    uvRecommendation: uvNow.uvRecommendation,
    uvWarning: uvNow.uvWarning,

    uvMaxToday,
    uvMaxTodayLevel: uvMaxTodayInfo.uvLevel,
    uvMaxTodayDescription: uvMaxTodayInfo.uvRiskDescription,
    uvMaxTodayRecommendation: uvMaxTodayInfo.uvRecommendation,
    uvMaxTodayWarning: uvMaxTodayInfo.uvWarning,

    dailySummary,

    updatedAt: new Date().toISOString(),
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    let body;

    try {
      body = await req.json();
    } catch {
      return new Response(
        JSON.stringify({
          error: "Request body is empty or not valid JSON",
          examples: [
            { lat: 50.4501, lon: 30.5234 },
            { weatherLocation: "Kyiv, UA" },
          ],
        }),
        {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    const apiKey = Deno.env.get("OPENWEATHER_API_KEY");

    if (!apiKey) {
      return new Response(
        JSON.stringify({ error: "OPENWEATHER_API_KEY is missing" }),
        {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    let location;

    try {
      location = await resolveLocation(body, apiKey);
    } catch (error) {
      return new Response(
        JSON.stringify({
          error: "Location resolution failed",
          details: String(error),
        }),
        {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    const { lat, lon, resolvedLocationName } = location;

    const weatherUrl =
      `https://api.openweathermap.org/data/2.5/weather` +
      `?lat=${lat}&lon=${lon}&appid=${apiKey}&units=metric&lang=uk`;

    const oneCallUrl =
      `https://api.openweathermap.org/data/3.0/onecall` +
      `?lat=${lat}&lon=${lon}&appid=${apiKey}&units=metric&lang=uk` +
      `&exclude=minutely,hourly,alerts`;

    const [weatherResponse, oneCallResponse] = await Promise.all([
      fetch(weatherUrl),
      fetch(oneCallUrl),
    ]);

    if (!weatherResponse.ok) {
      return new Response(
        JSON.stringify({
          error: "OpenWeather current weather request failed",
          details: await weatherResponse.text(),
        }),
        {
          status: weatherResponse.status,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    const weatherData = await weatherResponse.json();

    let oneCallData = null;

    if (oneCallResponse.ok) {
      oneCallData = await oneCallResponse.json();
    } else {
      console.warn("One Call request failed:", await oneCallResponse.text());
      oneCallData = { current: {}, daily: [] };
    }

    const result = buildWeatherRisk(weatherData, oneCallData, resolvedLocationName);

    return new Response(JSON.stringify(result), {
      status: 200,
      headers: {
        ...corsHeaders,
        "Content-Type": "application/json",
        "Cache-Control": "public, max-age=600",
      },
    });
  } catch (error) {
    return new Response(
      JSON.stringify({
        error: "Unexpected server error",
        details: String(error),
      }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
});