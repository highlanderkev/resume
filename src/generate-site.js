#!/usr/bin/env node

/**
 * Static Resume Site Generator
 * Generates public/index.html from resume.json and extracted pipeline data
 * (extracted_data/analysis.json, extracted_data/parsed_resumes.json).
 */

'use strict';

const fs = require('fs');
const path = require('path');

const ROOT_DIR = path.resolve(__dirname, '..');
const DEFAULT_RESUME_PATH = path.join(ROOT_DIR, 'resume.json');
const DEFAULT_ANALYSIS_PATH = path.join(ROOT_DIR, 'extracted_data', 'analysis.json');
const DEFAULT_OUTPUT_PATH = path.join(ROOT_DIR, 'public', 'index.html');

function escapeHtml(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeUrl(url) {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (/^(https?:|mailto:)/i.test(trimmed)) return trimmed;
  return '';
}

function formatDate(dateStr) {
  if (!dateStr) return '';
  const match = /^(\d{4})(?:-(\d{2}))?/.exec(String(dateStr).trim());
  if (!match) return String(dateStr);
  const year = match[1];
  const month = match[2];
  if (!month) return year;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const monthIdx = parseInt(month, 10) - 1;
  return months[monthIdx] ? `${months[monthIdx]} ${year}` : year;
}

function formatDateRange(startDate, endDate, isCurrent) {
  const start = formatDate(startDate);
  const end = isCurrent || !endDate ? 'Present' : formatDate(endDate);
  if (!start && !end) return '';
  if (!start) return end;
  return `${start} – ${end}`;
}

function formatDisplayUrl(url) {
  return url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
}

function readJsonIfExists(filePath) {
  if (!filePath || !fs.existsSync(filePath)) return null;
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf-8'));
  } catch {
    return null;
  }
}

function collectExistingSkills(skills = []) {
  const set = new Set();
  for (const group of skills) {
    for (const kw of group.keywords || []) {
      set.add(String(kw).toLowerCase());
    }
  }
  return set;
}

function renderNav(sections) {
  if (sections.length === 0) return '';
  const items = sections
    .map(s => `<li><a href="#${escapeHtml(s.id)}">${escapeHtml(s.label)}</a></li>`)
    .join('\n          ');
  return `<nav aria-label="Resume sections">
        <ul>
          ${items}
        </ul>
      </nav>`;
}

function renderWork(work = []) {
  if (!work.length) return '';
  const items = work.map(job => {
    const company = job.name || job.company || '';
    const position = job.position || '';
    const url = safeUrl(job.url || job.website);
    const range = formatDateRange(job.startDate, job.endDate, job.isCurrentRole);
    const location = job.location || '';
    const summary = job.summary || '';
    const highlights = (job.highlights || [])
      .filter(Boolean)
      .map(h => `<li>${escapeHtml(h)}</li>`)
      .join('\n              ');

    const companyHtml = url
      ? `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(company)}</a>`
      : escapeHtml(company);

    return `<article class="entry">
          <header class="entry-header">
            <div class="entry-title-row">
              <h3>${escapeHtml(position)}</h3>
              ${range ? `<span class="entry-date">${escapeHtml(range)}</span>` : ''}
            </div>
            <div class="entry-meta">
              <span class="entry-org">${companyHtml}</span>
              ${location ? `<span class="entry-location">${escapeHtml(location)}</span>` : ''}
            </div>
          </header>
          ${summary ? `<p class="entry-summary">${escapeHtml(summary)}</p>` : ''}
          ${highlights ? `<ul class="entry-highlights">\n              ${highlights}\n            </ul>` : ''}
        </article>`;
  }).join('\n        ');

  return `<section id="experience" aria-labelledby="heading-experience">
        <h2 id="heading-experience">Experience</h2>
        <div class="stack">
          ${items}
        </div>
      </section>`;
}

function renderSkills(skills = [], analysis = null) {
  if (!skills.length && !(analysis?.skills?.length)) return '';

  const groups = skills.map(group => {
    const tags = (group.keywords || [])
      .filter(Boolean)
      .map(kw => `<li>${escapeHtml(kw)}</li>`)
      .join('');
    return `<div class="skill-group">
            <h3>${escapeHtml(group.name)}</h3>
            <ul class="tag-list">${tags}</ul>
          </div>`;
  }).join('\n          ');

  let extractedBlock = '';
  if (analysis?.skills?.length) {
    const existing = collectExistingSkills(skills);
    const extracted = analysis.skills
      .filter(s => s.skill && !existing.has(String(s.skill).toLowerCase()))
      .slice(0, 15);

    const topRecurring = analysis.skills.slice(0, 12);
    const toShow = extracted.length > 0 ? extracted : topRecurring;
    const label = extracted.length > 0
      ? 'Additional Skills Detected Across Archived Resumes'
      : 'Top Recurring Skills Across Archived Resumes';

    if (toShow.length > 0) {
      const badges = toShow
        .map(s => `<li>${escapeHtml(s.skill)} <span class="skill-count">(${escapeHtml(s.count)})</span></li>`)
        .join('');
      extractedBlock = `<div class="skill-group skill-group-extracted">
            <h3>${escapeHtml(label)}</h3>
            <ul class="tag-list">${badges}</ul>
          </div>`;
    }
  }

  return `<section id="skills" aria-labelledby="heading-skills">
        <h2 id="heading-skills">Skills</h2>
        <div class="grid-list">
          ${groups}
          ${extractedBlock}
        </div>
      </section>`;
}

function renderProjects(projects = []) {
  if (!projects.length) return '';
  const items = projects.map(proj => {
    const url = safeUrl(proj.url || proj.website);
    const range = formatDateRange(proj.startDate, proj.endDate, false);
    const titleHtml = url
      ? `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(proj.name)}</a>`
      : escapeHtml(proj.name);
    const highlights = (proj.highlights || [])
      .filter(Boolean)
      .map(h => `<li>${escapeHtml(h)}</li>`)
      .join('');
    const keywords = (proj.keywords || [])
      .filter(Boolean)
      .map(k => `<li>${escapeHtml(k)}</li>`)
      .join('');

    return `<article class="entry">
          <header class="entry-header">
            <div class="entry-title-row">
              <h3>${titleHtml}</h3>
              ${range ? `<span class="entry-date">${escapeHtml(range)}</span>` : ''}
            </div>
          </header>
          ${proj.description ? `<p class="entry-summary">${escapeHtml(proj.description)}</p>` : ''}
          ${highlights ? `<ul class="entry-highlights">${highlights}</ul>` : ''}
          ${keywords ? `<ul class="tag-list">${keywords}</ul>` : ''}
        </article>`;
  }).join('\n        ');

  return `<section id="projects" aria-labelledby="heading-projects">
        <h2 id="heading-projects">Projects</h2>
        <div class="stack">
          ${items}
        </div>
      </section>`;
}

function renderEducation(education = []) {
  if (!education.length) return '';
  const items = education.map(edu => {
    const url = safeUrl(edu.url || edu.website);
    const range = formatDateRange(edu.startDate, edu.endDate, false);
    const title = [edu.studyType, edu.area].filter(Boolean).join(' — ');
    const instHtml = url
      ? `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(edu.institution)}</a>`
      : escapeHtml(edu.institution);

    return `<article class="entry">
          <header class="entry-header">
            <div class="entry-title-row">
              <h3>${escapeHtml(title || edu.institution)}</h3>
              ${range ? `<span class="entry-date">${escapeHtml(range)}</span>` : ''}
            </div>
            <div class="entry-meta">
              <span class="entry-org">${instHtml}</span>
            </div>
          </header>
        </article>`;
  }).join('\n        ');

  return `<section id="education" aria-labelledby="heading-education">
        <h2 id="heading-education">Education</h2>
        <div class="stack">
          ${items}
        </div>
      </section>`;
}

function renderCertificates(certificates = []) {
  if (!certificates.length) return '';
  const items = certificates.map(cert => {
    const url = safeUrl(cert.url);
    const date = formatDate(cert.date);
    const nameHtml = url
      ? `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(cert.name)}</a>`
      : escapeHtml(cert.name);

    return `<article class="entry entry-compact">
          <div class="entry-title-row">
            <h3>${nameHtml}</h3>
            ${date ? `<span class="entry-date">${escapeHtml(date)}</span>` : ''}
          </div>
          ${cert.issuer ? `<div class="entry-meta"><span class="entry-org">Issued by ${escapeHtml(cert.issuer)}</span></div>` : ''}
        </article>`;
  }).join('\n        ');

  return `<section id="certificates" aria-labelledby="heading-certificates">
        <h2 id="heading-certificates">Certificates</h2>
        <div class="stack">
          ${items}
        </div>
      </section>`;
}

function renderPublications(publications = []) {
  if (!publications.length) return '';
  const items = publications.map(pub => {
    const url = safeUrl(pub.url);
    const date = formatDate(pub.releaseDate);
    const nameHtml = url
      ? `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(pub.name)}</a>`
      : escapeHtml(pub.name);

    return `<article class="entry entry-compact">
          <div class="entry-title-row">
            <h3>${nameHtml}</h3>
            ${date ? `<span class="entry-date">${escapeHtml(date)}</span>` : ''}
          </div>
          ${pub.publisher ? `<div class="entry-meta"><span class="entry-org">Published by ${escapeHtml(pub.publisher)}</span></div>` : ''}
          ${pub.summary ? `<p class="entry-summary">${escapeHtml(pub.summary)}</p>` : ''}
        </article>`;
  }).join('\n        ');

  return `<section id="publications" aria-labelledby="heading-publications">
        <h2 id="heading-publications">Publications</h2>
        <div class="stack">
          ${items}
        </div>
      </section>`;
}

function renderLanguages(languages = []) {
  if (!languages.length) return '';
  const items = languages.map(lang => `<div>
            <h3>${escapeHtml(lang.language)}</h3>
            <p>${escapeHtml(lang.fluency || '')}</p>
          </div>`).join('\n          ');

  return `<section id="languages" aria-labelledby="heading-languages">
        <h2 id="heading-languages">Languages</h2>
        <div class="grid-list">
          ${items}
        </div>
      </section>`;
}

function buildHtml(resume, analysis) {
  const basics = resume.basics || {};
  const name = basics.name || 'Resume';
  const label = basics.label || '';
  const summary = basics.summary || '';
  const email = basics.email || '';
  const location = basics.location?.city
    ? [basics.location.city, basics.location.region].filter(Boolean).join(', ')
    : (basics.locationAsString || basics.region || '');
  const website = safeUrl(basics.url || basics.website);
  const profiles = (basics.profiles || [])
    .filter(p => safeUrl(p.url))
    .map(p => `<li><a href="${escapeHtml(safeUrl(p.url))}" target="_blank" rel="noopener noreferrer">${escapeHtml(p.network || formatDisplayUrl(p.url))}</a></li>`)
    .join('\n          ');

  const navSections = [];
  if (resume.work?.length) navSections.push({ id: 'experience', label: 'Experience' });
  if (resume.skills?.length || analysis?.skills?.length) navSections.push({ id: 'skills', label: 'Skills' });
  if (resume.projects?.length) navSections.push({ id: 'projects', label: 'Projects' });
  if (resume.education?.length) navSections.push({ id: 'education', label: 'Education' });
  if (resume.certificates?.length) navSections.push({ id: 'certificates', label: 'Certificates' });
  if (resume.publications?.length) navSections.push({ id: 'publications', label: 'Publications' });
  if (resume.languages?.length) navSections.push({ id: 'languages', label: 'Languages' });

  const extractedCount = analysis?.summary?.successfulExtractions;
  const provenance = extractedCount
    ? `Generated from resume.json and ${extractedCount} extracted resumes`
    : 'Generated from resume.json';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="color-scheme" content="light dark">
  <title>${escapeHtml(name)}${label ? ` — ${escapeHtml(label)}` : ''}</title>
  <meta name="description" content="${escapeHtml(summary)}">
  <style>
    :root {
      color-scheme: light dark;

      --bg-light: #ffffff;
      --bg-dark: #0f1419;
      --surface-light: #f6f8fa;
      --surface-dark: #18202a;
      --text-light: #1a202c;
      --text-dark: #e6edf3;
      --muted-light: #4a5568;
      --muted-dark: #9fb0c3;
      --border-light: #d0d7de;
      --border-dark: #2d3748;
      --accent-light: #0f62fe;
      --accent-dark: #60a5fa;

      --bg: var(--bg-light);
      --surface: var(--surface-light);
      --text: var(--text-light);
      --muted: var(--muted-light);
      --border: var(--border-light);
      --accent: var(--accent-light);
    }

    @media (prefers-color-scheme: dark) {
      :root {
        --bg: var(--bg-dark);
        --surface: var(--surface-dark);
        --text: var(--text-dark);
        --muted: var(--muted-dark);
        --border: var(--border-dark);
        --accent: var(--accent-dark);
      }
    }

    @supports (color: light-dark(white, black)) {
      :root {
        --bg: light-dark(var(--bg-light), var(--bg-dark));
        --surface: light-dark(var(--surface-light), var(--surface-dark));
        --text: light-dark(var(--text-light), var(--text-dark));
        --muted: light-dark(var(--muted-light), var(--muted-dark));
        --border: light-dark(var(--border-light), var(--border-dark));
        --accent: light-dark(var(--accent-light), var(--accent-dark));
      }
    }

    @media (forced-colors: active) {
      :root {
        --bg: Canvas;
        --surface: Canvas;
        --text: CanvasText;
        --muted: GrayText;
        --border: CanvasText;
        --accent: LinkText;
      }
    }

    html {
      box-sizing: border-box;
      font-size: 16px;
      scroll-behavior: smooth;
    }

    *, *::before, *::after {
      box-sizing: inherit;
    }

    body {
      margin: 0;
      background-color: var(--bg);
      color: var(--text);
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      line-height: 1.6;
    }

    .container {
      max-width: 54rem;
      margin-inline: auto;
      padding: 2.5rem 1.25rem 4rem;
    }

    a {
      color: var(--accent);
      text-decoration: underline;
      text-underline-offset: 0.18em;
    }

    a:hover {
      text-decoration-thickness: 2px;
    }

    .site-header {
      border-bottom: 2px solid var(--border);
      padding-bottom: 1.5rem;
      margin-bottom: 2rem;
    }

    .header-top {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: flex-start;
      gap: 1rem;
    }

    h1 {
      margin: 0;
      font-size: clamp(1.85rem, 3.5vw, 2.5rem);
      line-height: 1.15;
      letter-spacing: -0.02em;
    }

    .subtitle {
      margin: 0.35rem 0 0;
      font-size: 1.15rem;
      color: var(--muted);
      font-weight: 500;
    }

    .print-btn {
      appearance: none;
      background: var(--surface);
      color: var(--text);
      border: 1px solid var(--border);
      border-radius: 0.375rem;
      padding: 0.5rem 0.9rem;
      font: inherit;
      font-size: 0.875rem;
      font-weight: 600;
      cursor: pointer;
    }

    .print-btn:hover {
      border-color: var(--accent);
      color: var(--accent);
    }

    .contact-list {
      list-style: none;
      padding: 0;
      margin: 1rem 0 0;
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem 1.25rem;
      font-size: 0.925rem;
      color: var(--muted);
    }

    .summary {
      margin: 1.15rem 0 0;
      max-width: 68ch;
    }

    nav ul {
      list-style: none;
      padding: 0;
      margin: 1.25rem 0 0;
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem 1rem;
      font-size: 0.9rem;
    }

    main {
      display: grid;
      gap: 2.25rem;
    }

    section > h2 {
      margin: 0 0 1rem;
      font-size: 1.25rem;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: var(--muted);
      border-bottom: 1px solid var(--border);
      padding-bottom: 0.35rem;
    }

    .stack {
      display: grid;
      gap: 1.5rem;
    }

    .entry-header {
      margin-bottom: 0.4rem;
    }

    .entry-title-row {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: baseline;
      gap: 0.5rem 1rem;
    }

    .entry h3 {
      margin: 0;
      font-size: 1.075rem;
    }

    .entry-date {
      font-size: 0.875rem;
      color: var(--muted);
      white-space: nowrap;
    }

    .entry-meta {
      display: flex;
      flex-wrap: wrap;
      gap: 0.35rem 1rem;
      font-size: 0.95rem;
      color: var(--muted);
    }

    .entry-org {
      font-weight: 600;
      color: var(--text);
    }

    .entry-summary {
      margin: 0.45rem 0;
      color: var(--muted);
      font-size: 0.95rem;
    }

    .entry-highlights {
      margin: 0.45rem 0 0;
      padding-inline-start: 1.25rem;
    }

    .entry-highlights li + li {
      margin-top: 0.3rem;
    }

    .grid-list {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(15rem, 1fr));
      gap: 1.25rem;
    }

    .skill-group h3,
    #languages h3 {
      margin: 0 0 0.5rem;
      font-size: 0.975rem;
    }

    .skill-group-extracted {
      grid-column: 1 / -1;
      padding: 0.9rem 1rem;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 0.5rem;
    }

    .skill-count {
      color: var(--muted);
      font-size: 0.8em;
    }

    .tag-list {
      list-style: none;
      padding: 0;
      margin: 0;
      display: flex;
      flex-wrap: wrap;
      gap: 0.4rem;
    }

    .tag-list li {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 0.375rem;
      padding: 0.2rem 0.55rem;
      font-size: 0.85rem;
    }

    .site-footer {
      margin-top: 3rem;
      padding-top: 1rem;
      border-top: 1px solid var(--border);
      font-size: 0.85rem;
      color: var(--muted);
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      gap: 0.5rem;
    }

    @media print {
      :root {
        --bg: #ffffff;
        --surface: #f6f8fa;
        --text: #111827;
        --muted: #4b5563;
        --border: #d1d5db;
        --accent: #111827;
      }

      .container {
        max-width: none;
        padding: 0;
      }

      nav, .print-btn, .site-footer {
        display: none;
      }

      a {
        text-decoration: none;
      }

      .entry {
        break-inside: avoid;
      }
    }
  </style>
</head>
<body>
  <div class="container">
    <header class="site-header">
      <div class="header-top">
        <div>
          <h1>${escapeHtml(name)}</h1>
          ${label ? `<p class="subtitle">${escapeHtml(label)}</p>` : ''}
        </div>
        <button type="button" class="print-btn" id="print-btn">Print / Save PDF</button>
      </div>
      <ul class="contact-list">
        ${location ? `<li>${escapeHtml(location)}</li>` : ''}
        ${email ? `<li><a href="mailto:${escapeHtml(email)}">${escapeHtml(email)}</a></li>` : ''}
        ${website ? `<li><a href="${escapeHtml(website)}" target="_blank" rel="noopener noreferrer">${escapeHtml(formatDisplayUrl(website))}</a></li>` : ''}
        ${profiles}
      </ul>
      ${summary ? `<p class="summary">${escapeHtml(summary)}</p>` : ''}
      ${renderNav(navSections)}
    </header>

    <main>
      ${renderWork(resume.work)}
      ${renderSkills(resume.skills, analysis)}
      ${renderProjects(resume.projects)}
      ${renderEducation(resume.education)}
      ${renderCertificates(resume.certificates)}
      ${renderPublications(resume.publications)}
      ${renderLanguages(resume.languages)}
    </main>

    <footer class="site-footer">
      <span>${escapeHtml(provenance)}</span>
      <span>Last updated: ${escapeHtml(new Date().toISOString().slice(0, 10))}</span>
    </footer>
  </div>

  <script>
    const printBtn = document.getElementById('print-btn');
    if (printBtn) {
      printBtn.addEventListener('click', () => window.print());
    }
  </script>
</body>
</html>
`;
}

function generateSite(options = {}) {
  const resumePath = options.resumePath || DEFAULT_RESUME_PATH;
  const analysisPath = options.analysisPath || DEFAULT_ANALYSIS_PATH;
  const outputPath = options.outputPath || DEFAULT_OUTPUT_PATH;

  if (!fs.existsSync(resumePath)) {
    throw new Error(`Resume file not found: ${resumePath}`);
  }

  const resume = JSON.parse(fs.readFileSync(resumePath, 'utf-8'));
  const analysis = readJsonIfExists(analysisPath);

  const html = buildHtml(resume, analysis);
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, html, 'utf-8');

  return {
    outputPath,
    usedAnalysis: Boolean(analysis),
    extractedResumesCount: analysis?.summary?.successfulExtractions || 0
  };
}

module.exports = generateSite;

if (require.main === module) {
  const result = generateSite();
  console.log(`✅ Generated ${result.outputPath} (extracted data: ${result.usedAnalysis ? `${result.extractedResumesCount} resumes` : 'none'})`);
}
