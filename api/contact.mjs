const DEFAULT_TO_EMAIL = 'elmira.jafari.media@gmail.com';
const DEFAULT_FROM_EMAIL = 'Nabat Persian Weddings <onboarding@resend.dev>';
const RESEND_ENDPOINT = 'https://api.resend.com/emails';
const MAX_FIELD_LENGTH = 300;
const MAX_MESSAGE_LENGTH = 5000;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeHeaderValue(value) {
  return String(value || '')
    .replace(/[\r\n]+/g, ' ')
    .trim();
}

function clampString(value, maxLength) {
  if (value === null || value === undefined) return '';
  return String(value).trim().slice(0, maxLength);
}

function wantsJsonResponse(request) {
  const accept = request.headers.get('accept') || '';
  const contentType = request.headers.get('content-type') || '';
  return accept.includes('application/json') || contentType.includes('application/json');
}

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store'
    }
  });
}

function successResponse(request, id = undefined) {
  if (wantsJsonResponse(request)) {
    const body = id ? { ok: true, id } : { ok: true };
    return jsonResponse(body, 200);
  }
  return new Response(null, {
    status: 303,
    headers: {
      Location: '/contact/?sent=true',
      'Cache-Control': 'no-store'
    }
  });
}

async function parseSubmission(request) {
  const contentType = (request.headers.get('content-type') || '').toLowerCase();

  if (contentType.includes('application/json')) {
    const data = await request.json();
    return data && typeof data === 'object' ? data : {};
  }

  if (
    contentType.includes('application/x-www-form-urlencoded') ||
    contentType.includes('multipart/form-data')
  ) {
    const formData = await request.formData();
    const out = {};
    for (const [key, value] of formData.entries()) {
      out[key] = typeof value === 'string' ? value : '';
    }
    return out;
  }

  // Attempt JSON fallback if Content-Type header is omitted
  const rawText = await request.text();
  if (!rawText) return {};
  try {
    const parsed = JSON.parse(rawText);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    const params = new URLSearchParams(rawText);
    const out = {};
    for (const [key, value] of params.entries()) {
      out[key] = value;
    }
    return out;
  }
}

function buildEmailContent(fields) {
  const rows = [
    ['Names', fields.name],
    ['Email', fields.email],
    ['Phone', fields.phone],
    ['Wedding Date', fields.wedding_date || 'Not provided'],
    ['Location / Venue', fields.wedding_location || 'Not provided'],
    ['Referral Source', fields.referral_source || 'Direct / Unknown'],
    ['Landing Page', fields.landing_page || 'Not provided'],
    ['Message', fields.message]
  ];

  const htmlRows = rows
    .map(([label, val]) => {
      const escapedVal = escapeHtml(val).replace(/\n/g, '<br>');
      return `
        <tr>
          <td style="padding:10px 14px;border-bottom:1px solid #EAE2D6;font-weight:600;color:#211E1B;vertical-align:top;width:170px;background:#FAF7F2;">${escapeHtml(label)}</td>
          <td style="padding:10px 14px;border-bottom:1px solid #EAE2D6;color:#2A2725;vertical-align:top;">${escapedVal}</td>
        </tr>`;
    })
    .join('');

  const html = `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:640px;margin:0 auto;color:#211E1B;">
      <h2 style="margin:0 0 12px;color:#7A1F24;font-weight:600;">New Wedding Inquiry — Nabat Persian Weddings</h2>
      <p style="margin:0 0 18px;font-size:14px;color:#5A534C;">Replying to this email will respond directly to <strong>${escapeHtml(fields.email)}</strong>.</p>
      <table style="width:100%;border-collapse:collapse;border:1px solid #EAE2D6;font-size:14px;line-height:1.6;">
        ${htmlRows}
      </table>
    </div>`;

  const text = [
    'New Wedding Inquiry — Nabat Persian Weddings',
    '',
    ...rows.map(([label, val]) => `${label}: ${val}`)
  ].join('\n');

  return { html, text };
}

export async function GET() {
  return jsonResponse({ ok: false, error: 'Method not allowed' }, 405);
}

export async function POST(request) {
  let raw;
  try {
    raw = await parseSubmission(request);
  } catch (err) {
    console.error('contact_parse_error', err);
    return jsonResponse({ ok: false, error: 'Invalid request body.' }, 400);
  }

  // Silently accept honeypot submissions to avoid tipping off bots
  if (clampString(raw._honey, MAX_FIELD_LENGTH)) {
    return successResponse(request);
  }

  const fields = {
    name: clampString(raw.name, MAX_FIELD_LENGTH),
    email: clampString(raw.email, MAX_FIELD_LENGTH),
    phone: clampString(raw.phone, MAX_FIELD_LENGTH),
    wedding_date: clampString(raw.wedding_date, MAX_FIELD_LENGTH),
    wedding_location: clampString(raw.wedding_location, MAX_FIELD_LENGTH),
    referral_source: clampString(raw.referral_source, MAX_FIELD_LENGTH),
    landing_page: clampString(raw.landing_page, MAX_FIELD_LENGTH),
    message: clampString(raw.message, MAX_MESSAGE_LENGTH)
  };

  if (!fields.name || !fields.email || !fields.phone || !fields.message) {
    return jsonResponse(
      { ok: false, error: 'Please fill in your names, email address, phone number, and message.' },
      400
    );
  }

  if (!EMAIL_PATTERN.test(fields.email)) {
    return jsonResponse(
      { ok: false, error: 'Please enter a valid email address.' },
      400
    );
  }

  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.error('contact_config_error: RESEND_API_KEY is not set');
    return jsonResponse(
      { ok: false, error: 'Email service is not configured yet.' },
      503
    );
  }

  const toEmail = (process.env.RESEND_TO_EMAIL || DEFAULT_TO_EMAIL).trim();
  const fromEmail = (process.env.RESEND_FROM_EMAIL || DEFAULT_FROM_EMAIL).trim();
  const subjectName = sanitizeHeaderValue(fields.name).slice(0, 120) || 'New Inquiry';
  const subject = `New Wedding Inquiry — ${subjectName}`;
  const { html, text } = buildEmailContent(fields);

  try {
    const resendRes = await fetch(RESEND_ENDPOINT, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [toEmail],
        reply_to: sanitizeHeaderValue(fields.email),
        subject,
        html,
        text
      })
    });

    if (!resendRes.ok) {
      const errorBody = await resendRes.text().catch(() => '');
      console.error('contact_resend_error', {
        status: resendRes.status,
        body: errorBody.slice(0, 500)
      });
      return jsonResponse(
        { ok: false, error: 'Unable to deliver inquiry right now.' },
        502
      );
    }

    const result = await resendRes.json().catch(() => ({}));
    return successResponse(request, result?.id);
  } catch (err) {
    console.error('contact_delivery_exception', err);
    return jsonResponse(
      { ok: false, error: 'Unable to deliver inquiry right now.' },
      502
    );
  }
}
