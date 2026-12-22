const PROJECT_ID = "protoveres-wiki";
const ALLOWED_ORIGINS = new Set([
  "https://protoveres1secon.github.io",
  "https://heheboyme.github.io"
]);
const PRESS_BASE_URL =
  "https://heheboyme.github.io/Protoveres_Divine-Path-Portal/press/";
const FIREBASE_AUTH_URL =
  "https://identitytoolkit.googleapis.com/v1/accounts:lookup";

function corsHeaders(origin = "") {
  const headers = {
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Content-Type": "application/json",
    "Vary": "Origin"
  };

  if (ALLOWED_ORIGINS.has(origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
  }

  return headers;
}

function json(data, status = 200, origin = "") {
  return new Response(JSON.stringify(data), {
    status,
    headers: corsHeaders(origin)
  });
}

function base64url(input) {
  const bytes = input instanceof Uint8Array
    ? input
    : new TextEncoder().encode(input);

  let binary = "";
  const chunk = 0x8000;

  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(
      ...bytes.subarray(i, Math.min(i + chunk, bytes.length))
    );
  }

  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function pemToArrayBuffer(pem) {
  const clean = String(pem || "")
    .replace(/\\n/g, "\n")
    .replace(/-----BEGIN PRIVATE KEY-----/g, "")
    .replace(/-----END PRIVATE KEY-----/g, "")
    .replace(/\s/g, "");

  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);

  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }

  return bytes.buffer;
}

async function createGoogleAccessToken(env) {
  const now = Math.floor(Date.now() / 1000);

  const header = {
    alg: "RS256",
    typ: "JWT"
  };

  const claim = {
    iss: env.GOOGLE_CLIENT_EMAIL,
    scope:
      "https://www.googleapis.com/auth/datastore " +
      "https://www.googleapis.com/auth/firebase.messaging",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600
  };

  const encodedHeader = base64url(JSON.stringify(header));
  const encodedClaim = base64url(JSON.stringify(claim));
  const unsignedToken = `${encodedHeader}.${encodedClaim}`;

  const privateKey = await crypto.subtle.importKey(
    "pkcs8",
    pemToArrayBuffer(env.GOOGLE_PRIVATE_KEY),
    {
      name: "RSASSA-PKCS1-v1_5",
      hash: "SHA-256"
    },
    false,
    ["sign"]
  );

  const signature = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    privateKey,
    new TextEncoder().encode(unsignedToken)
  );

  const jwt =
    `${unsignedToken}.${base64url(new Uint8Array(signature))}`;

  const response = await fetch(
    "https://oauth2.googleapis.com/token",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded"
      },
      body:
        "grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer" +
        `&assertion=${encodeURIComponent(jwt)}`
    }
  );

  const data = await response.json();

  if (!response.ok || !data.access_token) {
    throw new Error(
      `Google OAuth lỗi: ${JSON.stringify(data)}`
    );
  }

  return data.access_token;
}

async function verifyFirebaseIdToken(idToken, env) {
  const response = await fetch(
    `${FIREBASE_AUTH_URL}?key=${encodeURIComponent(env.FIREBASE_API_KEY)}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        idToken
      })
    }
  );

  const data = await response.json();

  if (!response.ok || !data.users?.length) {
    throw new Error(
      "Firebase ID token không hợp lệ."
    );
  }

  return data.users[0].localId;
}

function getStringValue(field) {
  return field?.stringValue ?? null;
}

async function getFirestoreDocument(accessToken, path) {
  const response = await fetch(
    `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/${path}`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`
      }
    }
  );

  if (response.status === 404) {
    return null;
  }

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      `Firestore đọc document lỗi: ${JSON.stringify(data)}`
    );
  }

  return data;
}

async function listPushTokens(accessToken, targetUid) {
  const path =
    `users/${encodeURIComponent(targetUid)}/pushTokens`;

  const response = await fetch(
    `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/${path}`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`
      }
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      `Firestore đọc pushTokens lỗi: ${JSON.stringify(data)}`
    );
  }

  return (data.documents || [])
    .map(doc => getStringValue(doc.fields?.token))
    .filter(Boolean);
}

async function listPressPushTokens(accessToken) {
  const tokens = [];
  let pageToken = "";

  do {
    const url = new URL(
      `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/pressPushTokens`
    );
    url.searchParams.set("pageSize", "1000");
    if (pageToken) url.searchParams.set("pageToken", pageToken);

    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${accessToken}`
      }
    });
    const data = await response.json();

    if (!response.ok) {
      throw new Error(
        `Firestore đọc pressPushTokens lỗi: ${JSON.stringify(data)}`
      );
    }

    for (const document of data.documents || []) {
      const token = getStringValue(document.fields?.token);
      if (token) tokens.push(token);
    }

    pageToken = data.nextPageToken || "";

    // A guard against an accidental unbounded broadcast.
    if (tokens.length > 10000) {
      throw new Error("Press push subscriber limit exceeded (10,000 tokens).");
    }
  } while (pageToken);

  return [...new Set(tokens)];
}

async function sendPressBroadcast(accessToken, callerUid, notificationId) {
  const editorDoc = await getFirestoreDocument(
    accessToken,
    `pressEditors/${encodeURIComponent(callerUid)}`
  );
  const editorRole = getStringValue(editorDoc?.fields?.role);

  if (editorRole !== "editor") {
    return {
      status: 403,
      body: { ok: false, error: "Tài khoản không có quyền biên tập Press." }
    };
  }

  const notificationDoc = await getFirestoreDocument(
    accessToken,
    `pressNotifications/${encodeURIComponent(notificationId)}`
  );

  if (!notificationDoc) {
    return {
      status: 404,
      body: { ok: false, error: "Không tìm thấy Press notification." }
    };
  }

  const fields = notificationDoc.fields || {};
  const visibility = getStringValue(fields.visibility);
  const createdByUid = getStringValue(fields.createdByUid);

  if (visibility !== "public" || createdByUid !== callerUid) {
    return {
      status: 403,
      body: { ok: false, error: "Không được phép phát tán thông báo Press này." }
    };
  }

  const title = getStringValue(fields.title) || "New story on Protoveres Press";
  const message = getStringValue(fields.body) || "A new story has been published.";
  const href = getStringValue(fields.href) || "./";
  let link = PRESS_BASE_URL;

  try {
    const candidate = new URL(href, PRESS_BASE_URL);
    const base = new URL(PRESS_BASE_URL);
    if (
      candidate.origin === base.origin &&
      candidate.pathname.startsWith(base.pathname)
    ) {
      link = candidate.href;
    }
  } catch {
    // Keep the safe Press home URL if the saved link is malformed.
  }

  const tokens = await listPressPushTokens(accessToken);
  if (!tokens.length) {
    return {
      status: 200,
      body: {
        ok: true,
        sent: 0,
        totalTokens: 0,
        message: "Chưa có độc giả đăng ký nhận thông báo Press."
      }
    };
  }

  const results = [];
  for (let i = 0; i < tokens.length; i += 10) {
    const batch = tokens.slice(i, i + 10);
    const batchResults = await Promise.all(batch.map(token =>
      sendFcm(accessToken, token, {
        title,
        body: message,
        link,
        notificationId,
        type: "press-new-article"
      })
    ));
    results.push(...batchResults);
  }

  const sent = results.filter(result => result.ok).length;
  return {
    status: 200,
    body: {
      ok: true,
      sent,
      totalTokens: tokens.length,
      failed: tokens.length - sent
    }
  };
}

async function sendFcm(accessToken, token, notification) {
  const response = await fetch(
    `https://fcm.googleapis.com/v1/projects/${PROJECT_ID}/messages:send`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        message: {
          token,

          notification: {
            title: String(
              notification.title || "Protoveres"
            ),
            body: String(
              notification.body ||
              "Bạn có thông báo mới trên Protoveres."
            )
          },

          data: {
            title: String(
              notification.title || "Protoveres"
            ),
            body: String(
              notification.body ||
              "Bạn có thông báo mới trên Protoveres."
            ),
            link: String(
              notification.link ||
              "https://protoveres1secon.github.io/protover-wiki/"
            ),
            notificationId: String(
              notification.notificationId || ""
            ),
            type: String(
              notification.type || "notification"
            )
          },

          webpush: {
            headers: {
              Urgency: "high"
            }
          }
        }
      })
    }
  );

  const data = await response.json();

  return {
    ok: response.ok,
    data
  };
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";

    if (origin && !ALLOWED_ORIGINS.has(origin)) {
      return new Response(JSON.stringify({
        ok: false,
        error: "Origin not allowed."
      }), {
        status: 403,
        headers: { "Content-Type": "application/json" }
      });
    }

    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: corsHeaders(origin)
      });
    }

    if (request.method === "GET") {
      return json({
        ok: true,
        service: "Protoveres Push Worker",
        status: "online"
      }, 200, origin);
    }

    if (request.method !== "POST") {
      return json({
        ok: false,
        error: "Method not allowed."
      }, 405, origin);
    }

    try {
      const authHeader = request.headers.get("Authorization") || "";
      if (!authHeader.startsWith("Bearer ")) {
        return json({
          ok: false,
          error: "Thiếu Firebase ID token."
        }, 401, origin);
      }

      const idToken = authHeader.slice(7).trim();
      const callerUid = await verifyFirebaseIdToken(idToken, env);
      const body = await request.json();
      const googleAccessToken = await createGoogleAccessToken(env);

      // Separate authenticated path for Press editor broadcasts.
      if (body.action === "press-publish") {
        const notificationId = String(body.notificationId || "").trim();
        if (!notificationId) {
          return json({
            ok: false,
            error: "Thiếu notificationId của Press."
          }, 400, origin);
        }

        const result = await sendPressBroadcast(
          googleAccessToken,
          callerUid,
          notificationId
        );
        return json(result.body, result.status, origin);
      }

      // Existing Divine Path / Main Web personal-notification path.
      const targetUid = String(body.targetUid || "").trim();
      const notificationId = String(body.notificationId || "").trim();

      if (!targetUid || !notificationId) {
        return json({
          ok: false,
          error: "Thiếu targetUid hoặc notificationId."
        }, 400, origin);
      }

      const notificationPath =
        `users/${encodeURIComponent(targetUid)}` +
        `/notifications/${encodeURIComponent(notificationId)}`;
      const notificationDoc = await getFirestoreDocument(
        googleAccessToken,
        notificationPath
      );

      if (!notificationDoc) {
        return json({
          ok: false,
          error: "Không tìm thấy notification."
        }, 404, origin);
      }

      const fields = notificationDoc.fields || {};
      const fromUid = getStringValue(fields.fromUid);
      if (!fromUid || fromUid !== callerUid) {
        return json({
          ok: false,
          error: "Không được phép gửi notification này."
        }, 403, origin);
      }

      const fromName = getStringValue(fields.fromName) || "Protoveres";
      const type = getStringValue(fields.type) || "notification";
      const message = getStringValue(fields.message) || "";
      const postId = getStringValue(fields.postId) || "";
      const targetType = getStringValue(fields.targetType) || "";

      let link = "https://protoveres1secon.github.io/protover-wiki/";
      if (targetType === "post" && postId) {
        link = `https://protoveres1secon.github.io/protover-wiki/#post-${encodeURIComponent(postId)}`;
      }

      const title =
        type === "friend_request" ? `${fromName} muốn kết bạn với bạn` :
        type === "post_created" ? `${fromName} đăng bài mới` :
        type === "post_like" ? `${fromName} đã Like bài đăng của bạn` :
        type === "post_heart" ? `${fromName} đã thả tim bài đăng của bạn` :
        type === "chat_text" ? `${fromName} đã nhắn tin cho bạn` :
        type === "chat_image" ? `${fromName} đã gửi ảnh cho bạn` :
        type === "chat_gif" ? `${fromName} đã gửi GIF cho bạn` :
        type === "chat_video" ? `${fromName} đã gửi video cho bạn` :
        "Protoveres";

      const tokens = await listPushTokens(googleAccessToken, targetUid);
      if (!tokens.length) {
        return json({
          ok: true,
          sent: 0,
          message: "Người nhận chưa có push token."
        }, 200, origin);
      }

      const results = [];
      for (const token of tokens) {
        results.push(await sendFcm(googleAccessToken, token, {
          title,
          body: message || "Bạn có hoạt động mới trên Protoveres.",
          link,
          notificationId,
          type
        }));
      }

      const sent = results.filter(result => result.ok).length;
      return json({
        ok: true,
        sent,
        totalTokens: tokens.length,
        results
      }, 200, origin);

    } catch (error) {
      console.error("Protoveres Push Worker error:", error);
      return json({
        ok: false,
        error: error?.message || "Worker error."
      }, 500, origin);
    }
  }
};