import type { OutputKind } from '../data/analysis';

type Tone = 'heading' | 'warning' | 'danger' | '';
type HighlightedLine = { text: string; tone: Tone };

const dangerousApis = new Set([
  'exec', 'shell', 'shellexecute', 'shellexecutea', 'shellexecutew', 'winexec',
  'createprocessa', 'createprocessw', 'urldownloadtofile', 'urldownloadtofilea', 'urldownloadtofilew',
]);

function highRiskAction(action: string): boolean {
  const api = /^(?:[\w.]+!)?(\w+)\s*\(/.exec(action)?.[1] ?? '';
  const nativeApi = /^CALL\(\s*"[^"]+"\s*,\s*"(\w+)"/i.exec(action)?.[1] ?? '';
  if (dangerousApis.has(api.toLowerCase()) || dangerousApis.has(nativeApi.toLowerCase())) return true;

  if (/^(?:(?:Object|CreateObject)\("?WScript\.Shell"?\)|[\w.]+\[WScript\.Shell\])\.(?:Run|Exec)\(/i.test(action)) return true;
  if (/^CallByName\((?:Object|CreateObject)\("?WScript\.Shell"?\),\s*"(?:Run|Exec)"/i.test(action)) return true;
  if (/^[\w.]+\[(?:MSXML2\.(?:Server)?XMLHTTP|WinHttp\.WinHttpRequest)(?:\.[\d.]+)?\]\.Open\(\s*"GET"\s*,\s*"h(?:tt|xx)ps?(?::|\[:\])\/\//i.test(action)) return true;
  if (/^[\w.]+\[ADODB\.Stream\]\.Write\([^)]*\bResponseBody\b/i.test(action)) return true;
  if (/^[\w.]+\.VBProject\..*\.CodeModule\.(?:InsertLines|AddFromString|AddFromFile)\(/i.test(action)) return true;

  const file = /^(?:[\w.]+\[ADODB\.Stream\]\.SaveToFile|FWRITE|CreateTextFile)\(\s*"([^"]+)"/i.exec(action)?.[1];
  return !!file && /(?:\.|\[\.\])(?:exe|dll|ocx|scr|com|vbs|vbe|js|jse|hta|ps1|cmd|bat)$/i.test(file);
}

// Presentation rules for known output shapes, not an additional malware detector.
export function highlightOutput(kind: OutputKind, text: string): HighlightedLine[] {
  let section = '';
  let warningIndent: number | undefined;
  return text.split('\n').map(text => {
    const line = text.trimEnd();
    let tone: Tone = '';
    if (kind === 'summary') {
      if (/^[A-Z][A-Za-z -]*$/.test(line)) { section = line; tone = 'heading'; }
      else if (/^\s+exploit indicators: yes$/.test(line) || (section === 'Exploits' && /^\s+- CVE-\d{4}-\d+\b/.test(line))) tone = 'danger';
      else if (/^\s+(?:VBA project|XLM macros|DDE indicators): yes$/.test(line) || (section === 'Hints' && /^\s+- /.test(line))) tone = 'warning';
    } else if (kind === 'structure') {
      const indent = line.length - line.trimStart().length;
      if (line.trim() && warningIndent !== undefined && (indent < warningIndent || (indent === warningIndent && !line.trimStart().startsWith('- ')))) warningIndent = undefined;
      if (/^\s*warnings:\s*$/.test(line)) warningIndent = indent;
      if (/^\s*(?:- )?[A-Za-z_][\w -]*:\s*$/.test(line)) tone = 'heading';
      else if (warningIndent !== undefined && line.trim()) tone = 'warning';
      else if (/^\s*(?:- )?(?:cve: CVE-\d{4}-\d+|exploit_indicators: true)\s*$/.test(line)) tone = 'danger';
      else if (/^\s*(?:- )?(?:possible_vba_stomping|possible_stomping|has_obfuscated_objdata|dde_indicators): true\s*$/.test(line)) tone = 'warning';
    } else if (kind === 'trace') {
      const event = /^(?:[A-Za-z][\w-]*:[^,]*,\s*)?(RuntimeWarning|SemanticViolation|HostAction)(?:\s*[:,]\s*|\s+)(.*)$/.exec(line);
      if (event?.[1] === 'RuntimeWarning' || event?.[1] === 'SemanticViolation') tone = 'warning';
      else if (event?.[1] === 'HostAction' && highRiskAction(event[2])) tone = 'danger';
    } else if (kind === 'detection') {
      if (/^\s*- docu_cve_\d{4}_\d+(?:_|$)/.test(line)) tone = 'danger';
      else if (/^\s*verdict: suspicious$|^\s*- docu_/.test(line)) tone = 'warning';
    }
    return { text, tone };
  });
}
