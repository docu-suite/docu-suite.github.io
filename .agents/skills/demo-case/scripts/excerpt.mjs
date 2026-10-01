import { createHash } from 'node:crypto';

export const sha256 = text => createHash('sha256').update(text).digest('hex');

export function defang(text) {
  return text
    .replace(/\b(https?|ftp|file):\/\/([^\s/"'<>\\]+)/gi, (_match, scheme, host) => `${scheme.toLowerCase().replace('http', 'hxxp')}[:]//${host.replaceAll('.', '[.]')}`)
    .replace(/\b(https?|ftp|file):\/\//gi, (_match, scheme) => `${scheme.toLowerCase().replace('http', 'hxxp')}[:]//`)
    .replace(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, ip => ip.replaceAll('.', '[.]'))
    .replace(/\b(powershell|pwsh|cmd|rundll32|regsvr32|certutil|schtasks|mshta|wscript|cscript|explorer)\b(?!\.Shell\b)/gi, word => `${word.slice(0, 2)}[${word[2]}]${word.slice(3)}`)
    .replace(/\.(exe|dll|ocx|vbs|vbe|ps1|bat|cmd|hta|js)(?=\b)/gi, '[.]$1')
    .replace(/[A-Za-z0-9+/]{120,}={0,2}/g, value => `${value.slice(0, 16)}[... encoded value omitted (${value.length} chars) ...]`);
}

export function excerpt(stdout, ranges, { kind, maxLineLength = 640 } = {}) {
  const normalized = stdout.replaceAll('\r\n', '\n');
  const lines = normalized.replace(/\n$/, '').split('\n');
  if (!ranges.length) throw new Error('An excerpt needs at least one range.');
  const minOmittedLines = 20;
  let previous = 0;
  const expanded = [];
  for (const [start, end] of ranges) {
    if (!Number.isInteger(start) || !Number.isInteger(end) || start <= previous || end < start || end > lines.length) throw new Error('Invalid, overlapping, or out-of-order line range.');
    if (start - previous - 1 < minOmittedLines) {
      if (expanded.length) expanded.at(-1)[1] = end;
      else expanded.push([1, end]);
    } else expanded.push([start, end]);
    previous = end;
  }
  if (lines.length - previous < minOmittedLines) expanded.at(-1)[1] = lines.length;
  previous = 0;
  const selected = [];
  const omitted = count => `${kind === 'structure' ? '# ' : ''}[... ${count} lines omitted ...]`;
  for (const [start, end] of expanded) {
    if (start > previous + 1) selected.push(omitted(start - previous - 1));
    selected.push(...lines.slice(start - 1, end));
    previous = end;
  }
  if (previous < lines.length) selected.push(omitted(lines.length - previous));
  const text = selected.map(line => {
    const safe = defang(line);
    if (safe.length <= maxLineLength) return safe;
    return `${safe.slice(0, maxLineLength - 160)} [... value shortened ...] ${safe.slice(-120)}`;
  }).join('\n') + '\n';
  return { text, stdoutSha256: sha256(stdout), publishedSha256: sha256(text), ranges: expanded, maxLineLength, minOmittedLines };
}
