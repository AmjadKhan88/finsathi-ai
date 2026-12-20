// Generate a local, selectable-text PDF from FinSathi-AI-PRD.md.
const fs = require('node:fs');
const path = require('node:path');
const W = 595, H = 842;
const colors = { navy: '10243e', teal: '087e83', ink: '233b52', muted: '486179', pale: 'f0f5f8' };
const clean = s => s.replace(/[\u2010-\u2015]/g, '-').replace(/[\u2018\u2019]/g, "'")
  .replace(/[\u201c\u201d]/g, '"').replace(/[^\x20-\x7e]/g, ' ').trim();
const escape = s => clean(s).replace(/([\\()])/g, '\\$1');
const rgb = hex => [0, 2, 4].map(i => (parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(4)).join(' ');
function width(s, size) {
  return [...clean(s)].reduce((v, c) => v + (/[ilI.,:;'!| ]/.test(c) ? .28 : /[MW@%]/.test(c) ? .88 : /[A-Z]/.test(c) ? .68 : .54) * size, 0);
}
const source = fs.readFileSync(path.join(__dirname, 'FinSathi-AI-PRD.md'), 'utf8');
const sections = source.split('<!-- pagebreak -->');
const pages = sections.map((section, index) => {
  const ops = [];
  const rect = (x,y,w,h,c) => ops.push(`${rgb(c)} rg ${x} ${H-y-h} ${w} ${h} re f`);
  const text = (x,y,s,size,bold,c) => ops.push(`BT /${bold ? 'F2' : 'F1'} ${size} Tf ${rgb(c)} rg 1 0 0 1 ${x} ${H-y} Tm (${escape(s)}) Tj ET`);
  function wrap(s, x, y, size, bold, c, max = 507, leading = 16) {
    let line = '';
    for (const word of clean(s).split(/\s+/)) {
      const next = line ? line + ' ' + word : word;
      if (line && width(next, size) > max) {
        text(x,y,line,size,bold,c); y += leading; line = word;
      } else line = next;
    }
    if (line) { text(x,y,line,size,bold,c); y += leading; }
    return y;
  }
  rect(0,0,W,8,colors.teal);
  text(44,38,'FINSATHI AI',10,true,colors.teal);
  text(403,38,'PRODUCT REQUIREMENTS',9,true,colors.muted);
  rect(44,797,507,1,'cad9e4');
  text(44,817,'FinSathi AI  |  Product Requirements Document',9,false,colors.muted);
  text(516,817,`${index+1} / ${sections.length}`,9,true,colors.teal);
  let y = 79, paragraph = [];
  function flush() {
    if (!paragraph.length) return;
    y = wrap(paragraph.join(' '),44,y,11,false,colors.ink) + 11;
    paragraph = [];
  }
  for (const raw of section.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) { flush(); continue; }
    const heading = /^(#{1,3})\s+(.+)$/.exec(line);
    if (heading) {
      flush();
      const level = heading[1].length;
      if (level === 1) {
        y = wrap(heading[2],44,y,25,true,colors.navy,507,30) + 12;
      } else if (level === 2) {
        y = wrap(heading[2],44,y,16,true,colors.teal,507,21) + 8;
      } else {
        y += 3;
        y = wrap(heading[2],44,y,13,true,colors.navy,507,18) + 3;
      }
    } else if (line.startsWith('- ')) {
      flush();
      text(45,y,'-',11,true,colors.teal);
      y = wrap(line.slice(2),59,y,11,false,colors.ink,492,16) + 3;
    } else {
      paragraph.push(line);
    }
  }
  flush();
  if (y > 788) throw new Error(`Page ${index+1} overflows at ${y}pt`);
  return ops.join('\n');
});
const objects = [null];
const add = value => { objects.push(value); return objects.length - 1; };
const catalog = add(''), tree = add('');
const f1 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
const f2 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>');
function stream(data) {
  return Buffer.concat([Buffer.from(`<< /Length ${data.length} >>\nstream\n`), data, Buffer.from('\nendstream')]);
}
const ids = pages.map(content => {
  const contents = add(stream(Buffer.from(content,'ascii')));
  return add(`<< /Type /Page /Parent ${tree} 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R >> >> /Contents ${contents} 0 R >>`);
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
chunks.push(Buffer.from(`xref\n0 ${objects.length}\n0000000000 65535 f \n` +
  offsets.slice(1).map(n => String(n).padStart(10,'0') + ' 00000 n \n').join('') +
  `trailer\n<< /Size ${objects.length} /Root ${catalog} 0 R >>\nstartxref\n${length}\n%%EOF\n`));
fs.writeFileSync(path.join(__dirname,'FinSathi-AI-PRD.pdf'),Buffer.concat(chunks));
process.stdout.write(`Created ${pages.length}-page PRD.\n`);
