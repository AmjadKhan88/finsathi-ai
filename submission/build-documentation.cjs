// Builds a local, four-page PDF using the project's installed sharp package.
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('../client/node_modules/sharp');
const here = __dirname;
const W = 595, H = 842;
const navy = '#10243e', teal = '#087e83', ink = '#233b52', muted = '#486179', pale = '#f0f5f8';
const pages = [];
let ops = [];
const rgb = hex => [1, 3, 5].map(i => (parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(4)).join(' ');
const ascii = s => String(s).replace(/[\u2010-\u2015]/g, '-').replace(/[\u2018\u2019]/g, "'")
  .replace(/[\u201c\u201d]/g, '"').replace(/[^\x20-\x7e]/g, ' ');
const escape = s => ascii(s).replace(/([\\()])/g, '\\$1');
function rect(x, y, w, h, color) {
  ops.push(`${rgb(color)} rg ${x} ${H-y-h} ${w} ${h} re f`);
}
function text(x, y, s, size = 11, bold = false, color = ink) {
  ops.push(`BT /${bold ? 'F2' : 'F1'} ${size} Tf ${rgb(color)} rg 1 0 0 1 ${x} ${H-y} Tm (${escape(s)}) Tj ET`);
}
function width(s, size) {
  return [...ascii(s)].reduce((sum, c) => sum + (/[ilI.,:;'!| ]/.test(c) ? .27 : /[MW@%]/.test(c) ? .86 : /[A-Z]/.test(c) ? .65 : .52) * size, 0);
}
function paragraph(s, x, y, max = 495, size = 11, color = ink) {
  let line = '';
  for (const word of ascii(s).split(' ')) {
    const next = line ? line + ' ' + word : word;
    if (line && width(next, size) > max) {
      text(x, y, line, size, false, color); y += size * 1.48; line = word;
    } else line = next;
  }
  if (line) { text(x, y, line, size, false, color); y += size * 1.48; }
  return y;
}
function start(kicker, title, number) {
  ops = [];
  rect(0, 0, W, 8, teal);
  text(44, 40, 'FINSATHI AI', 10, true, teal);
  text(44, 73, kicker.toUpperCase(), 10, true, muted);
  text(44, 110, title, 27, true, navy);
  rect(44, 798, 507, 1, '#cad9e4');
  text(44, 817, 'FinSathi AI  |  Hackathon project documentation', 9, false, muted);
  text(518, 817, `${number} / 4`, 9, true, teal);
}
function section(title, body, y) {
  text(44, y, title, 15, true, navy);
  return paragraph(body, 44, y + 24) + 19;
}
function finish() { pages.push(ops.join('\n')); }

async function main() {
  const jpeg = await sharp(path.join(here, 'architecture.svg')).resize(1680)
    .flatten({ background: '#f3f7fa' }).jpeg({ quality: 95 }).toBuffer();
  start('Project overview', 'FinSathi AI', 1);
  rect(44, 133, 507, 104, navy);
  text(62, 169, 'Financial clarity for people and small businesses', 17, true, '#ffffff');
  text(62, 195, 'PKR records  |  Statement imports  |  Financial assistant', 11, false, '#d8e7f1');
  let y = section('The problem', 'Income and expenses are often scattered across bank statements and spreadsheets. Manual entry makes it difficult to understand spending and compare months. Freelancers also need to keep personal and business activity separate.', 278);
  y = section('Our solution', 'FinSathi organizes records into personal and business workspaces. Users can enter transactions or review a statement import before confirming it. Dashboards, budgets and reports summarize recorded activity.', y);
  section('Who it serves', 'Pakistani individuals, freelancers and small businesses who want a clearer view of their finances in PKR. The financial assistant can explain recorded results in English or Urdu.', y);
  finish();

  start('Architecture', 'How the system connects', 2);
  ops.push(`q 507 0 0 281 44 ${H-146-281} cm /Im1 Do Q`);
  y = section('Request flow', 'The Next.js interface sends requests to the Express API. The API processes transactions, imports and reports, and stores workspace records in MongoDB.', 461);
  section('AI response flow', 'For a financial question, the agent can request backend financial tools. The backend calculates results from recorded data and provides them to Gemini for an explanation. The interface can display tool activity with the answer.', y);
  finish();

  start('Capabilities', 'Features and technology', 3);
  y = section('Records and imports', 'Create and filter transactions. Upload CSV or PDF statements, review extracted rows, edit values and confirm selected records. Possible duplicates are shown for review.', 148);
  y = section('Planning and business', 'Monthly category budgets show progress. Reports summarize income, expenses and cash flow. Business workspaces include invoices and payment tracking.', y);
  y = section('Financial assistant', 'Gemini function calling connects questions to backend financial tools. Conversation history and tool activity support review of the response.', y);
  text(44, y, 'Technology stack', 15, true, navy); y += 23;
  for (const [label, value] of [
    ['Interface', 'Next.js, React, TypeScript, Tailwind CSS, Recharts'],
    ['API and data', 'Node.js, Express, MongoDB, Mongoose'],
    ['Imports and AI', 'Papa Parse, unpdf, Google Gemini API'],
    ['Testing', 'Vitest, Supertest'],
    ['Hosting plan', 'Vercel, Render, MongoDB Atlas'],
  ]) {
    rect(44, y-13, 507, 25, pale);
    text(53, y+3, label, 10, true, navy); text(164, y+3, value, 10, false, ink); y += 30;
  }
  finish();

  start('Demonstration', 'A practical walkthrough', 4);
  y = section('Demo sequence', 'Sign in and select Personal. Upload the fictional CSV in Import Center, review the rows and confirm the import. Open Overview for the relevant month. Ask the AI Financial Agent to analyze spending. Switch to Business to show cash flow and invoices.', 148);
  y = section('Scope and limitations', 'FinSathi uses entered or imported records. It does not connect to banks or move money. Recorded balance can differ from a bank balance. AI requires a configured Gemini service, and scanned documents may not parse successfully. Business finance is an MVP without full double-entry accounting.', y);
  y = section('Verification', 'Frontend and backend builds, TypeScript and lint checks passed. Selected financial and import tests passed. A temporary local database accepted the demo seed. One PDF cleanup assertion failed on two runs. Live Gemini and device inspection remain unverified.', y);
  text(44, y, 'Team members', 15, true, navy); y += 23;
  y = paragraph('Add the names and roles of all team members before submission.', 44, y) + 10;
  const team = JSON.parse(fs.readFileSync(path.join(here, 'team.json'), 'utf8'));
  const rows = team.length ? team : Array.from({ length: 6 }, (_, i) => ({
    name: '[Name]', role: i === 0 ? 'Team leader' : '[Role]',
  }));
  for (const [i, member] of rows.entries()) {
    text(44, y, `${i + 1}.  ${member.name}  -  ${member.role}`, 11, false, muted);
    y += 20;
  }
  finish();

  const objects = [null];
  const add = value => { objects.push(value); return objects.length - 1; };
  const catalog = add(''), tree = add('');
  const f1 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  const f2 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>');
  function stream(data, extra = '') {
    return Buffer.concat([Buffer.from(`<< /Length ${data.length} ${extra} >>\nstream\n`), data, Buffer.from('\nendstream')]);
  }
  const im = add(stream(jpeg, '/Type /XObject /Subtype /Image /Width 1680 /Height 930 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode'));
  const ids = pages.map(content => {
    const contents = add(stream(Buffer.from(content, 'ascii')));
    return add(`<< /Type /Page /Parent ${tree} 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R >> /XObject << /Im1 ${im} 0 R >> >> /Contents ${contents} 0 R >>`);
  });
  objects[catalog] = `<< /Type /Catalog /Pages ${tree} 0 R >>`;
  objects[tree] = `<< /Type /Pages /Count ${ids.length} /Kids [${ids.map(id => id + ' 0 R').join(' ')}] >>`;
  const chunks = [Buffer.from('%PDF-1.4\n')], offsets = [0];
  let length = chunks[0].length;
  for (let i = 1; i < objects.length; i++) {
    offsets.push(length);
    const part = Buffer.concat([Buffer.from(`${i} 0 obj\n`), Buffer.isBuffer(objects[i]) ? objects[i] : Buffer.from(objects[i]), Buffer.from('\nendobj\n')]);
    chunks.push(part); length += part.length;
  }
  const xref = length;
  chunks.push(Buffer.from(`xref\n0 ${objects.length}\n0000000000 65535 f \n` +
    offsets.slice(1).map(n => String(n).padStart(10, '0') + ' 00000 n \n').join('') +
    `trailer\n<< /Size ${objects.length} /Root ${catalog} 0 R >>\nstartxref\n${xref}\n%%EOF\n`));
  fs.writeFileSync(path.join(here, 'FinSathi-AI-Project-Documentation.pdf'), Buffer.concat(chunks));
  process.stdout.write('Created four-page project PDF.\n');
}
main().catch(error => { process.stderr.write(String(error)); process.exitCode = 1; });
