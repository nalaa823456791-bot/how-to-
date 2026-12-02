import type { ExtractedCodeBlock } from '../types/chat';

const EXTENSION_MAP: Record<string, string> = {
  typescript: 'ts',
  ts: 'ts',
  tsx: 'tsx',
  javascript: 'js',
  js: 'js',
  jsx: 'jsx',
  python: 'py',
  py: 'py',
  html: 'html',
  css: 'css',
  json: 'json',
  sql: 'sql',
  bash: 'sh',
  sh: 'sh',
  shell: 'sh',
  rust: 'rs',
  rs: 'rs',
  go: 'go',
  java: 'java',
  cpp: 'cpp',
  c: 'c',
  yaml: 'yml',
  yml: 'yml',
  svg: 'svg',
  markdown: 'md',
  md: 'md',
};

const PRIMARY_FILENAMES: Record<string, string> = {
  html: 'index.html',
  css: 'styles.css',
  js: 'main.js',
  javascript: 'main.js',
  ts: 'main.ts',
  typescript: 'main.ts',
  tsx: 'App.tsx',
  jsx: 'App.jsx',
  py: 'main.py',
  python: 'main.py',
  sql: 'schema.sql',
  json: 'package.json',
};

export function extractCodeBlocks(markdown: string): ExtractedCodeBlock[] {
  if (!markdown) return [];

  const blocks: ExtractedCodeBlock[] = [];
  const usedNames = new Set<string>();
  const regex = /```([a-zA-Z0-9_+-]*)[ \t]*\n([\s\S]*?)```/g;
  let match: RegExpExecArray | null;
  let index = 0;

  while ((match = regex.exec(markdown)) !== null) {
    index += 1;
    const rawLang = (match[1] || 'text').toLowerCase().trim();
    const code = match[2].replace(/\n$/, '');
    if (!code.trim()) continue;

    const ext = EXTENSION_MAP[rawLang] || (rawLang || 'txt');
    const preferred = PRIMARY_FILENAMES[rawLang];
    const filename =
      preferred && !usedNames.has(preferred)
        ? preferred
        : `file_${index}.${ext}`;
    usedNames.add(filename);

    blocks.push({
      id: `block-${index}-${rawLang}`,
      language: rawLang || 'text',
      code,
      filename,
    });
  }

  return blocks;
}

export function isPreviewableLanguage(lang: string): boolean {
  const normalized = lang.toLowerCase().trim();
  return normalized === 'html' || normalized === 'svg';
}
