const CATEGORY_INFO = {
  lectures: {
    normalized: "lectures",
    ar: "\u0627\u0644\u0645\u062d\u0627\u0636\u0631\u0629",
    en: "Lecture"
  },
  lecture: {
    normalized: "lectures",
    ar: "\u0627\u0644\u0645\u062d\u0627\u0636\u0631\u0629",
    en: "Lecture"
  },
  tutorials: {
    normalized: "tutorials",
    ar: "\u0627\u0644\u062a\u0648\u062a\u0631\u064a\u0627\u0644",
    en: "Tutorial"
  },
  tutorial: {
    normalized: "tutorials",
    ar: "\u0627\u0644\u062a\u0648\u062a\u0631\u064a\u0627\u0644",
    en: "Tutorial"
  },
  assessments: {
    normalized: "assessments",
    ar: "\u0627\u0644\u0645\u062a\u0627\u0628\u0639\u0629",
    en: "Assessment"
  },
  assessment: {
    normalized: "assessments",
    ar: "\u0627\u0644\u0645\u062a\u0627\u0628\u0639\u0629",
    en: "Assessment"
  },
  explanations: {
    normalized: "explanations",
    ar: "\u0627\u0644\u0634\u0631\u062d",
    en: "Explanation"
  },
  explanation: {
    normalized: "explanations",
    ar: "\u0627\u0644\u0634\u0631\u062d",
    en: "Explanation"
  },
  references: {
    normalized: "references",
    ar: "\u0627\u0644\u0645\u0631\u062c\u0639",
    en: "Reference"
  },
  reference: {
    normalized: "references",
    ar: "\u0627\u0644\u0645\u0631\u062c\u0639",
    en: "Reference"
  },
  exams: {
    normalized: "exams",
    ar: "\u0627\u0644\u0627\u0645\u062a\u062d\u0627\u0646",
    en: "Exam"
  },
  exam: {
    normalized: "exams",
    ar: "\u0627\u0644\u0627\u0645\u062a\u062d\u0627\u0646",
    en: "Exam"
  }
};

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Range",
  "Access-Control-Expose-Headers":
    "Content-Length, Content-Range, Content-Type, ETag, Content-Disposition"
};

function jsonResponse(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=UTF-8",
      "Cache-Control": "no-store",
      ...CORS,
      ...extraHeaders
    }
  });
}

function encodeKey(key) {
  return String(key)
    .split("/")
    .map((part) => encodeURIComponent(part))
    .join("/");
}

function decodeKey(value) {
  try {
    return String(value)
      .split("/")
      .filter(Boolean)
      .map((part) => decodeURIComponent(part))
      .join("/");
  } catch {
    return "";
  }
}

function extractNumber(filename) {
  const stem = String(filename).replace(/\.[^.]+$/, "");
  const marker = stem.match(/(?:lecture|lec|tutorial|tut|exam)[\s_-]*(.*)$/i);
  const relevant = marker ? marker[1] : stem;
  let numbers = relevant.match(/\d+/g) || [];

  if (!numbers.length) {
    const fallback = stem.match(/\d+/g) || [];
    if (fallback.length) {
      numbers = [fallback[fallback.length - 1]];
    }
  }

  if (!numbers.length) return "";

  const unique = [...new Set(numbers)];
  unique.sort((a, b) => Number(a) - Number(b));
  return unique.join("\u2013");
}

function parseObject(object, origin) {
  const parts = object.key.split("/").filter(Boolean);

  if (parts.length < 5) return null;

  const program = parts[0];
  const semester = parts[1];
  const course = parts[2];
  const originalCategory = parts[3];
  const file = parts.slice(4).join("/");

  const categoryInfo = CATEGORY_INFO[originalCategory];
  if (!categoryInfo) return null;

  const number = extractNumber(file);
  const firstNumber = Number((number.match(/\d+/) || ["0"])[0]);

  return {
    courseRoot: `${program}/${semester}/${course}/`,
    category: categoryInfo.normalized,
    number,
    file,
    labelAr: number ? `${categoryInfo.ar} ${number}` : file,
    labelEn: number ? `${categoryInfo.en} ${number}` : file,
    mime:
      object.httpMetadata && object.httpMetadata.contentType
        ? object.httpMetadata.contentType
        : "application/octet-stream",
    size: object.size,
    addedAt: object.uploaded
      ? object.uploaded.toISOString().slice(0, 10)
      : null,
    sort: firstNumber,
    url: `${origin}/files/${encodeKey(object.key)}`
  };
}

async function listLibrary(env, origin) {
  const files = [];
  let cursor;

  do {
    const page = await env.SUST_LIBRARY.list({
      limit: 1000,
      cursor,
      include: ["httpMetadata"]
    });

    for (const object of page.objects) {
      const parsed = parseObject(object, origin);
      if (parsed) files.push(parsed);
    }

    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);

  files.sort(
    (a, b) =>
      a.courseRoot.localeCompare(b.courseRoot) ||
      a.category.localeCompare(b.category) ||
      (a.sort || 0) - (b.sort || 0) ||
      a.file.localeCompare(b.file)
  );

  return jsonResponse(
    {
      version: 2,
      updatedAt: new Date().toISOString(),
      source: "cloudflare-r2",
      files,
      courseMeta: {}
    },
    200,
    { "Cache-Control": "public, max-age=30" }
  );
}

function alternativeKeys(key) {
  const alternatives = [key];

  const pairs = [
    ["lectures", "lecture"],
    ["tutorials", "tutorial"],
    ["assessments", "assessment"],
    ["explanations", "explanation"],
    ["references", "reference"],
    ["exams", "exam"]
  ];

  for (const [plural, singular] of pairs) {
    const pluralToken = `/${plural}/`;
    const singularToken = `/${singular}/`;

    if (key.includes(pluralToken)) {
      alternatives.push(key.replace(pluralToken, singularToken));
    }

    if (key.includes(singularToken)) {
      alternatives.push(key.replace(singularToken, pluralToken));
    }
  }

  return [...new Set(alternatives)];
}

async function findObject(env, requestedKey) {
  for (const key of alternativeKeys(requestedKey)) {
    const object = await env.SUST_LIBRARY.get(key);
    if (object) {
      return { object, key };
    }
  }

  return null;
}

async function serveFile(request, env, pathname) {
  let rawPath = pathname;

  if (rawPath.startsWith("/files/")) {
    rawPath = rawPath.slice("/files/".length);
  } else {
    rawPath = rawPath.replace(/^\/+/, "");
  }

  const requestedKey = decodeKey(rawPath);

  if (!requestedKey) {
    return new Response("Invalid file path", {
      status: 400,
      headers: CORS
    });
  }

  const result = await findObject(env, requestedKey);

  if (!result) {
    return new Response(`File not found: ${requestedKey}`, {
      status: 404,
      headers: {
        "Content-Type": "text/plain; charset=UTF-8",
        ...CORS
      }
    });
  }

  const { object, key } = result;
  const headers = new Headers(CORS);

  object.writeHttpMetadata(headers);
  headers.set("ETag", object.httpEtag);
  headers.set("Cache-Control", "public, max-age=3600");

  const filename = key.split("/").pop() || "download";
  headers.set(
    "Content-Disposition",
    `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`
  );

  return new Response(request.method === "HEAD" ? null : object.body, {
    status: 200,
    headers
  });
}

function looksLikeObjectPath(pathname) {
  const parts = pathname.split("/").filter(Boolean);
  return parts.length >= 5;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: CORS
      });
    }

    if (!env.SUST_LIBRARY) {
      return jsonResponse(
        {
          error: "R2 binding is missing",
          expectedBinding: "SUST_LIBRARY"
        },
        500
      );
    }

    if (url.pathname === "/api/library" && request.method === "GET") {
      return listLibrary(env, url.origin);
    }

    if (
      (url.pathname.startsWith("/files/") ||
        looksLikeObjectPath(url.pathname)) &&
      (request.method === "GET" || request.method === "HEAD")
    ) {
      return serveFile(request, env, url.pathname);
    }

    return jsonResponse({
      service: "SUST Library API",
      status: "running",
      version: 2,
      libraryEndpoint: `${url.origin}/api/library`,
      downloadFormat: `${url.origin}/files/OBJECT_KEY`
    });
  }
};
