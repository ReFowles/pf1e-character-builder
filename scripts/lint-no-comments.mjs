import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const DIRECTIVE =
  /^(\/\/|\/\*+)[\s!]*(eslint-|@ts-(expect-error|ignore|nocheck|check)|prettier-ignore|v8 ignore|istanbul ignore|c8 ignore|@?vite-ignore|[#@]__PURE__|@vitest-environment|@jsx\w*)/;
const TRIPLE_SLASH = /^\/\/\/\s*<(reference|amd-)/;
const TYPE_TAG = /@(type|typedef|param|returns?|satisfies|template|import)\b/;
const MARKUP_DIRECTIVE = /^<!--\s*(svelte-ignore|prettier-ignore)/;

let svelte = null;
try {
  svelte = await import('svelte/compiler');
} catch {
  svelte = null;
}

function scriptComments(text, file) {
  const kind = file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, kind);
  const found = new Map();
  const visit = (node) => {
    if (node.kind === ts.SyntaxKind.JsxText) return;
    if (node.kind >= ts.SyntaxKind.FirstJSDocNode && node.kind <= ts.SyntaxKind.LastJSDocNode) return;
    const children = node.getChildren(source);
    if (children.length > 0) return children.forEach(visit);
    const ranges = [
      ...(ts.getLeadingCommentRanges(text, node.pos) ?? []),
      ...(ts.getTrailingCommentRanges(text, node.pos) ?? []),
    ];
    for (const range of ranges) found.set(range.pos, range.end);
  };
  visit(source);
  return [...found].map(([pos, end]) => ({ pos, end }));
}

function styleComments(text) {
  const found = [];
  let i = 0;
  while (i < text.length) {
    const char = text[i];
    if (char === '"' || char === "'") {
      i++;
      while (i < text.length && text[i] !== char && text[i] !== '\n') i += text[i] === '\\' ? 2 : 1;
      i++;
    } else if (char === '/' && text[i + 1] === '*') {
      const close = text.indexOf('*/', i + 2);
      const end = close < 0 ? text.length : close + 2;
      found.push({ pos: i, end });
      i = end;
    } else i++;
  }
  return found;
}

function svelteComments(text) {
  const ast = svelte.parse(text, { modern: true });
  const found = (ast.comments ?? []).map((comment) => ({ pos: comment.start, end: comment.end }));
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) return node.forEach(walk);
    if (node.type === 'Comment' && typeof node.data === 'string') return found.push({ pos: node.start, end: node.end });
    for (const key of Object.keys(node)) if (key !== 'comments' && key !== 'css' && key !== 'loc') walk(node[key]);
  };
  walk(ast.fragment);
  if (ast.css?.content) {
    const base = ast.css.content.start;
    for (const comment of styleComments(text.slice(base, ast.css.content.end))) {
      found.push({ pos: comment.pos + base, end: comment.end + base });
    }
  }
  return found;
}

function allowed(file, comment) {
  if (DIRECTIVE.test(comment) || TRIPLE_SLASH.test(comment) || MARKUP_DIRECTIVE.test(comment)) return true;
  return /\.[cm]?jsx?$/.test(file) && comment.startsWith('/**') && TYPE_TAG.test(comment);
}

const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard'], { encoding: 'utf8' })
  .split('\n')
  .filter((file) => /\.(ts|tsx|mts|cts|js|jsx|mjs|cjs|svelte|css)$/.test(file));

let failures = 0;
for (const file of files) {
  let text;
  try {
    text = readFileSync(file, 'utf8');
  } catch {
    continue;
  }
  let comments;
  if (file.endsWith('.svelte')) comments = svelte ? svelteComments(text) : [];
  else if (file.endsWith('.css')) comments = styleComments(text);
  else comments = scriptComments(text, file);
  for (const { pos, end } of comments) {
    const comment = text.slice(pos, end);
    if (allowed(file, comment)) continue;
    const line = text.slice(0, pos).split('\n').length;
    console.error(`${file}:${line}: comments are banned: ${comment.split('\n')[0].slice(0, 80)}`);
    failures++;
  }
}

if (failures > 0) {
  console.error(`\n${failures} comment(s) found. Make the code say it, or record the decision as an ADR in ~/Personal/ADRs.`);
  process.exit(1);
}
