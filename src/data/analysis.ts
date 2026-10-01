import savedCases from './demo-cases.json';

export type OutputKind = 'summary' | 'structure' | 'trace' | 'source' | 'json' | 'crypto' | 'detection';
export type Artifact = {
  kind: OutputKind;
  label: string;
  command: string;
  text: string;
  caption: string;
  source?: string;
};
export type AnalysisResult = {
  id: string;
  name: string;
  title: string;
  detail: string;
  note: string;
  artifacts: Artifact[];
  initial: OutputKind;
};

type SavedCase = Omit<AnalysisResult, 'artifacts'> & {
  extension: string;
  artifacts: (Omit<Artifact, 'text' | 'label' | 'command'> & {
    file: string;
    run: { tool: string; args: string[] };
  })[];
};
const textFiles = import.meta.glob<string>('./cases/*/*', { eager: true, query: '?raw', import: 'default' });
const corpus = 'https://github.com/docu-suite/docu-set/tree/HEAD/tests/public/';
const labels: Record<OutputKind, string> = {
  summary: 'docu / summary',
  structure: 'docu-file / structure',
  trace: 'docu-emul / behavior',
  source: 'Extracted VBA source',
  json: 'Summary / JSON',
  crypto: 'docu-crypto / password',
  detection: 'docu-detect / findings',
};

const cases = savedCases as SavedCase[];

export const examples: AnalysisResult[] = cases.map(({ artifacts, extension, ...example }) => ({
  ...example,
  artifacts: artifacts.map(({ file, source, run, ...artifact }) => {
    const path = `./cases/${example.id}/${file}`;
    const text = textFiles[path];
    if (text === undefined) throw new Error(`Missing saved artifact: ${path}`);
    return {
      ...artifact,
      command: [run.tool, ...run.args.map(arg => arg === '{sample}' ? `${example.name}.${extension}` : arg)].join(' '),
      label: labels[artifact.kind],
      text,
      source: `${corpus}${example.name}${source ? `/${source}` : ''}`,
    };
  }),
}));
