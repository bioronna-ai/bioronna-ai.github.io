import { SESv2Client, SendEmailCommand } from '@aws-sdk/client-sesv2';
import { CloudWatchClient, GetMetricStatisticsCommand } from '@aws-sdk/client-cloudwatch';

const ses = new SESv2Client({});
const cw = new CloudWatchClient({});
const { TO_ADDRESS, FROM_ADDRESS, ALLOWED_ORIGINS = '', DAILY_CAP = '50', AWS_LAMBDA_FUNCTION_NAME: FN } = process.env;
const CAP = Number(DAILY_CAP);
const NS = 'Bioronna/ContactForm';
const ORIGINS = new Set(ALLOWED_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean));

const WAYS = new Set([
  'Dataset license', 'Analytical tool', 'AI harness', 'Experimental collaboration', 'Something else',
]);
const LIMITS = { name: 200, email: 254, org: 200, msg: 5000 };
const EMAIL_RE = /^[^\s@<>()",;]+@[^\s@<>()",;]+\.[^\s@<>()",;]+$/;
const MIN_FILL_MS = 3000; // humans don't fill the form in under 3s
const MAX_BODY = 16 * 1024;

// Emails sent in the last 24h, from the EmailsSent metric below (lags ~1-3 min).
async function sentLast24h() {
  const now = Date.now();
  const r = await cw.send(new GetMetricStatisticsCommand({
    Namespace: NS, MetricName: 'EmailsSent', Dimensions: [{ Name: 'Function', Value: FN }],
    StartTime: new Date(now - 864e5), EndTime: new Date(now), Period: 3600, Statistics: ['Sum'],
  }));
  return (r.Datapoints || []).reduce((n, p) => n + (p.Sum || 0), 0);
}
// CloudWatch Embedded Metric Format: this log line becomes a metric, no API call needed.
function recordSent() {
  console.log(JSON.stringify({
    _aws: { Timestamp: Date.now(), CloudWatchMetrics: [{ Namespace: NS, Dimensions: [['Function']], Metrics: [{ Name: 'EmailsSent', Unit: 'Count' }] }] },
    Function: FN, EmailsSent: 1,
  }));
}

const reply = (statusCode, body) => ({
  statusCode,
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(body),
});
// Bots get the same success response so they can't tell they were filtered.
const silentOk = (reason) => { console.log('dropped:', reason); return reply(200, { ok: true }); };

// Single-line field: strip control chars (incl. CR/LF) so nothing can inject headers.
const line = (v) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim();
// Multi-line field: keep newlines/tabs, strip other control chars.
const text = (v) => String(v ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim();

export const handler = async (event) => {
  // CORS only stops browsers; check Origin here too to filter naive scripts.
  const origin = event.headers?.origin;
  if (!ORIGINS.has(origin)) return reply(403, { error: 'forbidden' });

  let raw = event.body || '';
  if (event.isBase64Encoded) raw = Buffer.from(raw, 'base64').toString('utf8');
  if (raw.length > MAX_BODY) return reply(413, { error: 'too large' });

  let d;
  try { d = JSON.parse(raw); } catch { return reply(400, { error: 'bad request' }); }
  if (!d || typeof d !== 'object') return reply(400, { error: 'bad request' });

  if (d.website) return silentOk('honeypot');
  const elapsed = Number(d.elapsed);
  if (!Number.isFinite(elapsed) || elapsed < MIN_FILL_MS) return silentOk('too fast');

  const name = line(d.name);
  const email = line(d.email);
  const org = line(d.org);
  const way = WAYS.has(d.way) ? d.way : 'Something else';
  const msg = text(d.msg);

  if (!name || !email || !msg) return reply(400, { error: 'Please fill in name, email, and message.' });
  if (name.length > LIMITS.name || email.length > LIMITS.email || org.length > LIMITS.org || msg.length > LIMITS.msg) {
    return reply(400, { error: 'One of the fields is too long.' });
  }
  if (!EMAIL_RE.test(email)) return reply(400, { error: 'Please enter a valid email address.' });

  const body = `Name: ${name}\nEmail: ${email}\nOrganization: ${org || '-'}\nInterest: ${way}\n\n${msg}\n`;

  // Daily cap. Fails closed: if we can't count, we don't send (the site falls back to mailto).
  try {
    const sent = await sentLast24h();
    if (sent >= CAP) { console.warn(`daily cap reached (${sent}/${CAP})`); return reply(503, { error: 'unavailable' }); }
  } catch (err) {
    console.error('cap check failed', err);
    return reply(503, { error: 'unavailable' });
  }

  try {
    await ses.send(new SendEmailCommand({
      FromEmailAddress: `Bioronna website <${FROM_ADDRESS}>`,
      Destination: { ToAddresses: [TO_ADDRESS] }, // fixed recipient: this can't be used as an open relay
      ReplyToAddresses: [email],
      Content: {
        Simple: {
          Subject: { Data: `Bioronna inquiry: ${way} (${name.slice(0, 60)})`, Charset: 'UTF-8' },
          Body: { Text: { Data: body, Charset: 'UTF-8' } },
        },
      },
    }));
  } catch (err) {
    console.error('SES send failed', err);
    return reply(502, { error: 'send failed' });
  }
  recordSent();
  return reply(200, { ok: true });
};
