import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');

function findHtmlFiles(dir, list = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (
      entry.name.startsWith('.') ||
      entry.name === 'node_modules' ||
      entry.name === 'scripts' ||
      entry.name === 'tests'
    ) {
      continue;
    }
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      findHtmlFiles(full, list);
    } else if (entry.name.endsWith('.html')) {
      list.push(full);
    }
  }
  return list;
}

describe('Nabat Persian Weddings — Static Site Integrity', () => {
  const htmlFiles = findHtmlFiles(REPO_ROOT);

  test('all expected HTML routes exist on disk', () => {
    assert.equal(htmlFiles.length, 32, 'Expected 32 HTML files across root, scroll-alias routes, /fa/, blog, and locations');
  });

  test('vercel.json is valid JSON and configures clean redirects and headers', () => {
    const vercelConfig = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'vercel.json'), 'utf8'));
    assert.equal(vercelConfig.trailingSlash, true);
    assert.ok(Array.isArray(vercelConfig.headers) && vercelConfig.headers.length > 0);
    assert.ok(Array.isArray(vercelConfig.redirects) && vercelConfig.redirects.length > 0);
  });

  test('all JSON-LD structured data blocks parse without syntax errors', () => {
    for (const file of htmlFiles) {
      const rel = path.relative(REPO_ROOT, file);
      const content = fs.readFileSync(file, 'utf8');
      const matches = [...content.matchAll(/<script\s+type="application\/ld\+json">([\s\S]*?)<\/script>/gi)];
      assert.ok(matches.length > 0 || rel === '404.html', `Expected JSON-LD in ${rel}`);
      for (const m of matches) {
        assert.doesNotThrow(() => JSON.parse(m[1]), `Invalid JSON-LD in ${rel}`);
      }
    }
  });

  test('all local asset references and internal route links resolve to existing files', () => {
    for (const file of htmlFiles) {
      const rel = path.relative(REPO_ROOT, file);
      const content = fs.readFileSync(file, 'utf8');
      const attrMatches = [...content.matchAll(/\b(?:src|href|poster)="([^"]+)"/gi)];
      for (const m of attrMatches) {
        const ref = m[1];
        if (
          ref.startsWith('http://') ||
          ref.startsWith('https://') ||
          ref.startsWith('mailto:') ||
          ref.startsWith('tel:') ||
          ref.startsWith('#') ||
          ref.startsWith('data:') ||
          ref.startsWith('/_vercel/')
        ) {
          continue;
        }
        const cleanRef = ref.split('?')[0].split('#')[0];
        if (!cleanRef) continue;
        const targetPath = cleanRef.startsWith('/')
          ? path.join(REPO_ROOT, cleanRef)
          : path.join(path.dirname(file), cleanRef);
        if (cleanRef.endsWith('/')) {
          const indexHtmlPath = path.join(targetPath, 'index.html');
          assert.ok(
            fs.existsSync(indexHtmlPath),
            `Broken route directory reference in ${rel}: "${ref}" -> ${indexHtmlPath} does not exist`
          );
        } else {
          assert.ok(
            fs.existsSync(targetPath),
            `Broken reference in ${rel}: "${ref}" -> ${targetPath} does not exist`
          );
        }
      }
    }
  });

  test('sitemap.xml, robots.txt, and llms.txt feeds exist and reference valid routes', () => {
    for (const feed of ['sitemap.xml', 'robots.txt', 'llms.txt', 'llms-full.txt']) {
      assert.ok(fs.existsSync(path.join(REPO_ROOT, feed)), `Missing ${feed}`);
    }
    const sitemap = fs.readFileSync(path.join(REPO_ROOT, 'sitemap.xml'), 'utf8');
    const locs = [...sitemap.matchAll(/<loc>https:\/\/www\.nabatpersianweddings\.com(\/[^<]*)<\/loc>/g)];
    assert.ok(locs.length >= 20, 'Expected at least 20 URLs in sitemap.xml');
    for (const [, routePath] of locs) {
      const target =
        routePath === '/'
          ? path.join(REPO_ROOT, 'index.html')
          : path.join(REPO_ROOT, routePath, 'index.html');
      assert.ok(fs.existsSync(target), `Sitemap URL ${routePath} missing ${target}`);
    }
  });

  test('llms-full.txt is larger than llms.txt and both enforce service boundaries and canonical CTA', () => {
    const llms = fs.readFileSync(path.join(REPO_ROOT, 'llms.txt'), 'utf8');
    const llmsFull = fs.readFileSync(path.join(REPO_ROOT, 'llms-full.txt'), 'utf8');
    assert.ok(
      Buffer.byteLength(llmsFull, 'utf8') > Buffer.byteLength(llms, 'utf8'),
      'Expected llms-full.txt to be strictly larger than llms.txt'
    );
    for (const [name, content] of [['llms.txt', llms], ['llms-full.txt', llmsFull]]) {
      assert.match(content, /does NOT supply/i, `${name} missing Aghed-only service boundary`);
      assert.match(content, /https:\/\/www\.nabatpersianweddings\.com\/#contact/, `${name} missing canonical /#contact CTA`);
    }
  });

  test('all indexable HTML pages expose llms.txt alternate link in head', () => {
    for (const file of htmlFiles) {
      const rel = path.relative(REPO_ROOT, file);
      if (rel === '404.html') continue;
      const head = fs.readFileSync(file, 'utf8').split('</head>')[0];
      assert.match(
        head,
        /<link\s+rel="alternate"\s+type="text\/markdown"\s+href="\/llms\.txt"\s*>/i,
        `Missing <link rel="alternate" type="text/markdown" href="/llms.txt"> in ${rel}`
      );
    }
  });

  test('every FAQPage JSON-LD question appears visibly in the page body', () => {
    const normalize = (str) =>
      str
        .replace(/&amp;/g, '&')
        .replace(/&rsquo;|&#39;/g, "'")
        .replace(/&ldquo;|&rdquo;|&quot;/g, '"')
        .replace(/&mdash;/g, '—')
        .replace(/&nbsp;/g, ' ')
        .replace(/[\u2018\u2019]/g, "'")
        .replace(/[\u201C\u201D]/g, '"')
        .replace(/\s+/g, ' ')
        .trim()
        .toLowerCase();

    for (const file of htmlFiles) {
      const rel = path.relative(REPO_ROOT, file);
      const content = fs.readFileSync(file, 'utf8');
      const bodyRaw = content.split('<body')[1] || '';
      const bodyText = normalize(bodyRaw.replace(/<[^>]+>/g, ' '));
      const ldMatches = [...content.matchAll(/<script\s+type="application\/ld\+json">([\s\S]*?)<\/script>/gi)];
      for (const m of ldMatches) {
        const parsed = JSON.parse(m[1]);
        const items = Array.isArray(parsed) ? parsed : (parsed['@graph'] || [parsed]);
        for (const item of items) {
          if (item['@type'] !== 'FAQPage') continue;
          for (const q of item.mainEntity || []) {
            const qNorm = normalize(q.name || '');
            assert.ok(
              bodyText.includes(qNorm),
              `FAQPage question in ${rel} not visible in <body>: "${q.name}"`
            );
          }
        }
      }
    }
  });

  test('location pages use objective non-superlative FAQ questions', () => {
    const locationsDir = path.join(REPO_ROOT, 'locations');
    const locFiles = findHtmlFiles(locationsDir);
    for (const file of locFiles) {
      const rel = path.relative(REPO_ROOT, file);
      const content = fs.readFileSync(file, 'utf8');
      assert.doesNotMatch(
        content,
        /Who is the (?:premier|top-rated|top )/i,
        `Found self-promotional FAQ question in ${rel}`
      );
    }
  });

  test('index.html and fa/index.html declare reciprocal hreflang tags', () => {
    const enHtml = fs.readFileSync(path.join(REPO_ROOT, 'index.html'), 'utf8').split('</head>')[0];
    const faHtml = fs.readFileSync(path.join(REPO_ROOT, 'fa', 'index.html'), 'utf8').split('</head>')[0];
    for (const [label, head] of [['index.html', enHtml], ['fa/index.html', faHtml]]) {
      assert.match(head, /<link\s+rel="alternate"\s+hreflang="en"\s+href="https:\/\/www\.nabatpersianweddings\.com\/"\s*>/i, `Missing hreflang="en" in ${label}`);
      assert.match(head, /<link\s+rel="alternate"\s+hreflang="fa"\s+href="https:\/\/www\.nabatpersianweddings\.com\/fa\/"\s*>/i, `Missing hreflang="fa" in ${label}`);
    }
  });

  test('index.html and contact/index.html include referral attribution hidden inputs', () => {
    for (const rel of ['index.html', path.join('contact', 'index.html')]) {
      const html = fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8');
      assert.match(html, /<input\s+type="hidden"\s+name="referral_source"/i, `Missing referral_source input in ${rel}`);
      assert.match(html, /<input\s+type="hidden"\s+name="landing_page"/i, `Missing landing_page input in ${rel}`);
    }
  });
});
