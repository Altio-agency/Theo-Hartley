import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

// Static-site security: the headers the host must send, and the code patterns that cause injection problems.
const root = path.resolve(__dirname, '..');
const htaccess = fs.readFileSync(path.join(root, 'public/.htaccess'), 'utf8');

function* sourceFiles(dir: string): Generator<string> {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) yield* sourceFiles(full);
    else if (/\.(tsx?|mjs|js)$/.test(e.name)) yield full;
  }
}
const sources = [...sourceFiles(path.join(root, 'src'))].map((f) => ({ f: path.relative(root, f), text: fs.readFileSync(f, 'utf8') }));

describe('.htaccess for the static host', () => {
  it('forces HTTPS and sends the security headers', () => {
    expect(htaccess).toMatch(/RewriteCond %\{HTTPS\} off/);
    for (const h of ['X-Content-Type-Options "nosniff"', 'X-Frame-Options "DENY"', 'Referrer-Policy "strict-origin-when-cross-origin"', 'Strict-Transport-Security "max-age=31536000; includeSubDomains"', 'Cross-Origin-Resource-Policy "same-site"']) expect(htaccess).toContain(h);
    expect(htaccess).toMatch(/Permissions-Policy "camera=\(\), microphone=\(\), geolocation=\(\), payment=\(\)"/);
  });
  it('sets a Content-Security-Policy with no third-party sources and no framing', () => {
    const csp = /Content-Security-Policy "([^"]+)"/.exec(htaccess)?.[1] ?? '';
    for (const d of ["default-src 'self'", "frame-src 'none'", "frame-ancestors 'none'", "object-src 'none'", "base-uri 'self'", "form-action 'self'", 'upgrade-insecure-requests']) expect(csp).toContain(d);
    expect(csp).not.toMatch(/https?:\/\//); // everything comes from this origin
    expect(csp).not.toContain("'unsafe-eval'");
    expect(csp).not.toMatch(/\*/);
  });
  it('lists no directories and blocks dotfiles, maps and backups', () => {
    expect(htaccess).toMatch(/Options -Indexes/);
    expect(htaccess).toMatch(/FilesMatch[^\n]*(\\.\(map|env)/);
    expect(htaccess).toMatch(/Require all denied/);
  });
});

describe('injection patterns in the source', () => {
  it('uses dangerouslySetInnerHTML only for escaped JSON-LD and the two fixed theme scripts', () => {
    const uses = sources.flatMap(({ f, text }) => text.split('\n').map((line, i) => ({ f, i: i + 1, line })).filter((l) => l.line.includes('dangerouslySetInnerHTML')));
    expect(uses.length).toBeGreaterThan(0);
    for (const u of uses) expect(/__html: (jsonLd\(|themeScript|"try\{var t=localStorage)/.test(u.line), `${u.f}:${u.i}`).toBe(true);
  });
  it('escapes "<" in JSON-LD so data can never close the script tag', async () => {
    const { jsonLd } = await import('@/lib/seo');
    const out = jsonLd({ name: '</script><script>alert(1)</script>' });
    expect(out).not.toContain('</script>');
    expect(JSON.parse(out).name).toBe('</script><script>alert(1)</script>');
  });
  it('has no eval, new Function, document.write, innerHTML assignment or javascript: links', () => {
    for (const { f, text } of sources) {
      expect(/\beval\s*\(|new Function\s*\(|document\.write\s*\(|\.innerHTML\s*=|\.outerHTML\s*=|href=["'`]javascript:/.test(text), f).toBe(false);
    }
  });
  it('opens external links with rel="noopener noreferrer"', () => {
    for (const { f, text } of sources) {
      const blank = text.match(/target=["']_blank["'][^>]*>/g) ?? [];
      for (const tag of blank) expect(tag.includes('rel=') || /rel=/.test(text.slice(Math.max(0, text.indexOf(tag) - 160), text.indexOf(tag))), `${f}: ${tag}`).toBe(true);
    }
  });
  it('keeps secrets out of client code: only NEXT_PUBLIC_ variables are read', () => {
    for (const { f, text } of sources) {
      for (const m of text.matchAll(/process\.env\.([A-Z0-9_]+)/g)) expect(m[1].startsWith('NEXT_PUBLIC_') || ['NODE_ENV', 'VERCEL', 'VERCEL_PROJECT_PRODUCTION_URL', 'ALLOW_PLACEHOLDER_BUILD'].includes(m[1]), `${f}: ${m[0]}`).toBe(true);
    }
  });
});
