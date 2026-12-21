#!/usr/bin/env node
/**
 * Sync UIU CSE Exam Routine from UCAM ExamRoutineViewer.aspx (#ifCSE -> Google Sheets CSV)
 *
 * Usage:
 *   node scripts/sync-cse-routine.mjs            # Fetch & print parsed routine JSON summary
 *   node scripts/sync-cse-routine.mjs --write    # Fetch & update rawRoutine inside index.html
 *   node scripts/sync-cse-routine.mjs --out routine.json
 *   node scripts/sync-cse-routine.mjs --sheet-url "https://docs.google.com/spreadsheets/d/e/.../pubhtml" --write
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');
const INDEX_PATH = path.join(REPO_ROOT, 'index.html');

const UCAM_VIEWER_URL = 'https://ucam.uiu.ac.bd/Student/ExamRoutineViewer.aspx';
const ALLOWED_HOSTS = new Set(['ucam.uiu.ac.bd', 'docs.google.com']);

const COURSE_NAMES = {
  'ENG 1011': 'English I',
  'ENG 1013': 'English II',
  'BDS 1201': 'History of the Emergence of Bangladesh',
  'SOC 2101': 'Society, Environment and Engineering Ethics',
  'PMG 4101': 'Project Management',
  'ACT 2111': 'Financial and Managerial Accounting',
  'ECO 4101': 'Economics',
  'IPE 3401': 'Industrial and Operational Management',
  'TEC 2499': 'Technology Entrepreneurship',
  'GED 1005': 'AI Literacy and Prompt Engineering',
  'BIO 3105': 'Biology for Engineers',
  'PHY 2105': 'Physics',
  'MATH 1151': 'Fundamental Calculus',
  'MATH 2183': 'Calculus and Linear Algebra',
  'MATH 2201': 'Coordinate Geometry and Vector Analysis',
  'MATH 2205': 'Probability and Statistics',
  'EEE 2113': 'Electrical Circuits',
  'EEE 2123': 'Electronics',
  'EEE 4261': 'Green Computing',
  'CSE 1111': 'Structured Programming Language',
  'CSE 1115': 'Object Oriented Programming',
  'CSE 1325': 'Digital Logic Design',
  'CSE 2213': 'Discrete Mathematics',
  'CSE 2215': 'Data Structure and Algorithms I',
  'CSE 2217': 'Data Structure and Algorithms II',
  'CSE 2233': 'Theory of Computation',
  'CSE 3313': 'Computer Architecture',
  'CSE 3411': 'System Analysis and Design',
  'CSE 3421': 'Software Engineering',
  'CSE 3521': 'Database Management Systems',
  'CSE 3711': 'Computer Networks',
  'CSE 3811': 'Artificial Intelligence',
  'CSE 4121': 'Security Monitoring',
  'CSE 4125': 'Ethical Hacking and Network Defense',
  'CSE 4133': 'Business Intelligence',
  'CSE 4165': 'Web Programming',
  'CSE 4181': 'Mobile Application Development',
  'CSE 4325': 'Microprocessors and Microcontrollers',
  'CSE 4327': 'VLSI Design',
  'CSE 4337': 'Robotics',
  'CSE 4379': 'Real-time Embedded Systems',
  'CSE 4399': 'Special Topics on Embedded System and Robotics',
  'CSE 4435': 'Software Architecture',
  'CSE 4451': 'Human Computer Interaction',
  'CSE 4495': 'Software Testing and Quality Assurance',
  'CSE 4509': 'Operating Systems',
  'CSE 4523': 'Simulation and Modeling',
  'CSE 4531': 'Computer Security',
  'CSE 4587': 'Cloud Computing',
  'CSE 4611': 'Compiler Design',
  'CSE 4621': 'Computer Graphics',
  'CSE 4777': 'Network Security',
  'CSE 4811': 'Natural Language Processing',
  'CSE 4813': 'Deep Learning',
  'CSE 4815': 'Large Language Model and Generative AI',
  'CSE 4817': 'Big Data Analytics',
  'CSE 4883': 'Digital Image Processing',
  'CSE 4889': 'Machine Learning',
  'CSE 4891': 'Data Mining',
  'CSE 4893': 'Introduction to Bioinformatics',
  'CSE 4945': 'UI: Concepts and Design',
  'CSE 4949': 'IT Audit: Concepts and Practice',
  'DS 1101': 'Fundamentals of Data Science',
  'DS 1115': 'Object Oriented Programming for Data Science',
  'DS 1501': 'Programming for Data Science',
  'DS 2251': 'Data Structures & Algorithms II (DS)',
  'DS 3101': 'Data Science Core (DS 3101)',
  'DS 3120': 'Technical Communication (DS 3120)',
  'DS 3521': 'Database Systems (DS)',
  'DS 3881': 'DS Elective (DS 3881)',
  'DS 3885': 'DS Elective (DS 3885)',
  'DS 4115': 'DS 4115',
  'DS 4119': 'DS 4119',
  'DS 4123': 'DS 4123',
  'DS 4211': 'DS 4211',
  'DS 4217': 'DS 4217',
  'DS 4229': 'DS 4229',
  'DS 4491': 'Data Science Elective (DS 4491)',
  'DS 4825': 'Speech Processing (DS 4825)',
  'DS 4891': 'Data Mining (BSDS)'
};

const COURSE_KEYWORDS = {
  'ENG 1011': ['eng 1', 'english', 'eng1011'],
  'ENG 1013': ['eng 2', 'english', 'eng1013'],
  'CSE 4509': ['os', 'operating systems', 'csi 309', 'cse4509'],
  'GED 1005': ['ai literacy', 'prompt engineering', 'ged1005', 'prompt'],
  'IPE 3401': ['ipe', 'industrial', 'management', 'ipe401', 'ipe3401'],
  'CSE 3313': ['ca', 'archi', 'architecture', 'cse3313', 'cse313'],
  'SOC 2101': ['soc', 'ethics', 'society', 'soc2101', 'soc101'],
  'CSE 4889': ['ml', 'machine learning', 'cse4889', 'cse489'],
  'CSE 4813': ['dl', 'deep learning', 'neural networks', 'cse4813'],
  'CSE 4125': ['ethical hacking', 'network defense', 'security', 'cse4125'],
  'CSE 4121': ['security monitoring', 'soc', 'cse4121'],
  'CSE 3521': ['dbms', 'database', 'sql', 'cse3521', 'csi221'],
  'CSE 4379': ['embedded', 'real-time', 'rtes', 'cse4379'],
  'CSE 4325': ['micro', 'mpi', 'microprocessors', 'microcontrollers', 'cse4325'],
  'MATH 1151': ['calc 1', 'calculus', 'fundamental calculus', 'math1151'],
  'ACT 2111': ['act', 'accounting', 'financial', 'act2111'],
  'MATH 2205': ['stat', 'prob', 'statistics', 'probability', 'math2205'],
  'CSE 3811': ['ai', 'artificial intelligence', 'cse3811', 'csi341'],
  'CSE 4451': ['hci', 'human computer interaction', 'cse4451'],
  'CSE 2213': ['dm', 'discrete', 'discrete math', 'cse2213', 'csi219'],
  'PMG 4101': ['pmg', 'project management', 'pmg4101', 'cse469'],
  'TEC 2499': ['tec', 'entrepreneurship', 'startup', 'tec2499', 'ged4003'],
  'CSE 1325': ['dld', 'digital logic', 'cse1325', 'cse225'],
  'CSE 4949': ['it audit', 'audit', 'cse4949'],
  'BIO 3105': ['bio', 'biology', 'bio3105'],
  'CSE 4777': ['netsec', 'network security', 'cse4777'],
  'CSE 4883': ['dip', 'image processing', 'cse4883', 'csi483'],
  'CSE 4327': ['vlsi', 'chip', 'hardware', 'cse4327'],
  'CSE 4811': ['nlp', 'natural language', 'cse4811'],
  'CSE 1111': ['spl', 'c programming', 'structured programming', 'cse1111', 'csi121'],
  'CSE 2215': ['dsa 1', 'dsa', 'data structures', 'cse2215', 'csi217'],
  'CSE 4435': ['sa', 'software architecture', 'cse4435'],
  'CSE 3711': ['cn', 'computer networks', 'networking', 'cse3711', 'cse323'],
  'CSE 4523': ['simulation', 'modeling', 'cse4523', 'ds4523'],
  'MATH 2201': ['math 2', 'vector', 'coordinate geometry', 'math2201'],
  'CSE 3411': ['sad', 'system analysis', 'cse3411', 'csi311'],
  'EEE 4261': ['green', 'green computing', 'eee4261'],
  'CSE 2217': ['dsa 2', 'algorithms', 'cse2217', 'csi227'],
  'CSE 3421': ['se', 'software engineering', 'cse3421', 'csi321'],
  'CSE 4587': ['cloud', 'cloud computing', 'cse4587'],
  'CSE 4337': ['robotics', 'robot', 'cse4337'],
  'CSE 4817': ['big data', 'bda', 'cse4817'],
  'MATH 2183': ['linear algebra', 'calculus and linear algebra', 'math2183', 'math183'],
  'BDS 1201': ['bds', 'bangladesh', 'history', 'bds1201'],
  'ECO 4101': ['eco', 'economics', 'eco4101', 'eco213'],
  'CSE 1115': ['oop', 'java', 'object oriented', 'cse1115', 'csi211'],
  'EEE 2113': ['circuits', 'electrical circuits', 'eee2113'],
  'EEE 2123': ['electronics', 'eee2123'],
  'CSE 4531': ['security', 'computer security', 'cybersecurity', 'cse4531'],
  'CSE 4181': ['mad', 'mobile app', 'android', 'cse4181'],
  'CSE 4133': ['bi', 'business intelligence', 'cse4133'],
  'CSE 4165': ['web', 'web programming', 'cse4165', 'cse465'],
  'CSE 2233': ['toc', 'theory of computation', 'automata', 'cse2233', 'csi233'],
  'CSE 4815': ['llm', 'genai', 'generative ai', 'large language model', 'cse4815'],
  'CSE 4399': ['special topics', 'embedded ml', 'cse4399'],
  'PHY 2105': ['phy', 'physics', 'phy2105'],
  'CSE 4495': ['sqa', 'software testing', 'qa', 'cse4495']
};

function assertSafeUrl(rawUrl) {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'https:') {
    throw new Error(`Unsafe protocol rejected: ${parsed.protocol}`);
  }
  if (!ALLOWED_HOSTS.has(parsed.hostname)) {
    throw new Error(`Disallowed host rejected: ${parsed.hostname}`);
  }
  if (parsed.hostname === 'docs.google.com' && !parsed.pathname.startsWith('/spreadsheets/')) {
    throw new Error(`Unexpected Google Docs path rejected: ${parsed.pathname}`);
  }
  return parsed.toString();
}

function toCsvUrl(sheetUrl) {
  const safe = assertSafeUrl(sheetUrl);
  const u = new URL(safe);
  if (u.hostname !== 'docs.google.com') return safe;
  if (/\/pubhtml$/i.test(u.pathname)) {
    u.pathname = u.pathname.replace(/\/pubhtml$/i, '/pub');
    u.searchParams.set('output', 'csv');
  } else if (/\/pub$/i.test(u.pathname)) {
    u.searchParams.set('output', 'csv');
  }
  return u.toString();
}

function parseCSV(text) {
  const rows = [];
  let row = [], cell = '', inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') inQuotes = false;
      else cell += ch;
    } else {
      if (ch === '"') inQuotes = true;
      else if (ch === ',') { row.push(cell.trim()); cell = ''; }
      else if (ch === '\r') continue;
      else if (ch === '\n') { row.push(cell.trim()); rows.push(row); row = []; cell = ''; }
      else cell += ch;
    }
  }
  if (cell.length || row.length) { row.push(cell.trim()); rows.push(row); }
  return rows;
}

function extractCodes(cellText) {
  const rawMatches = [...cellText.matchAll(/\b([A-Z]{2,5})\s*(\d{3,4}[A-Z]?)\b/g)]
    .map(m => `${m[1]} ${m[2]}`);
  const unique = [];
  for (const code of rawMatches) {
    if (!unique.includes(code)) unique.push(code);
  }
  // Prefer 4-digit primary code first (e.g., CSE 4509 before CSI 309, MATH 2183 before MATH 183)
  unique.sort((a, b) => {
    const score = (c) => {
      const numDigits = (c.match(/\d+/)?.[0] || '').length;
      const isCSELike = /^(CSE|EEE|MATH|ENG|PHY|BIO|ACT|ECO|SOC|PMG|BDS|IPE|GED|TEC)/.test(c) ? 1 : 0;
      return (numDigits >= 4 ? 10 : 0) + isCSELike;
    };
    return score(b) - score(a);
  });
  return unique;
}

const MULTI_SLOT_RULES = {
  'CSE 4165': [1, 2],
  'CSE 465': [1, 2]
};

function resolveCourseEntry(day, slot, rawCell) {
  const codes = extractCodes(rawCell);
  if (codes.length === 0) return null;

  const finalOnly = /only\s*final\s*exam/i.test(rawCell);
  const isBsdsOnly = /\(BSDS\)/i.test(rawCell) && !/\(BSCSE/i.test(rawCell) && !codes.some(c => /^CSE\b|^TEC\b/i.test(c));

  let matchedName = '';
  let keywords = [];
  for (const c of codes) {
    if (!matchedName && COURSE_NAMES[c]) matchedName = COURSE_NAMES[c];
    if (COURSE_KEYWORDS[c]) keywords.push(...COURSE_KEYWORDS[c]);
  }
  if (!matchedName) {
    matchedName = isBsdsOnly ? `DS Course (${codes[0]})` : codes[0];
  }
  if (finalOnly && !/final only/i.test(matchedName)) {
    matchedName += ' (Final Only)';
  }

  for (const c of codes) {
    const compact = c.replace(/\s+/g, '').toLowerCase();
    keywords.push(c.toLowerCase(), compact);
  }
  if (isBsdsOnly) keywords.push('ds', 'data science', 'bsds');
  keywords = [...new Set(keywords)];

  const multiSlots = codes.map(c => MULTI_SLOT_RULES[c]).find(Boolean);
  const entry = { day, time: slot, codes, name: matchedName, keywords };
  if (multiSlots && multiSlots.length > 1) {
    entry.times = [...multiSlots];
  }
  return entry;
}

function parseRoutineCsv(csvText) {
  const rows = parseCSV(csvText);
  let headerTitle = '';
  if (rows[0]) {
    headerTitle = rows[0].filter(Boolean).find(c => /TEMPLATE|TRIMESTER|ROUTINE/i.test(c)) || '';
  }

  const slotTimes = { 1: '9:00 - 11:00 AM', 2: '11:45 - 1:45 PM', 3: '2:30 - 4:30 PM' };
  const items = [];
  let currentDay = 0;

  for (const row of rows) {
    const dayMatch = (row[0] || '').match(/Day\s*(\d+)/i);
    if (dayMatch) currentDay = parseInt(dayMatch[1], 10);

    const slotMatch = (row[1] || '').match(/^T([123])$/i);
    if (currentDay >= 1 && currentDay <= 7 && slotMatch) {
      const slot = parseInt(slotMatch[1], 10);
      const timeStr = (row[2] || '').trim();
      if (timeStr) slotTimes[slot] = timeStr;

      const endCol = row.findIndex((c, idx) => idx > 2 && /^Day\s*\d+$/i.test(c));
      const cells = row.slice(3, endCol > 3 ? endCol : row.length);
      for (const cell of cells) {
        if (!cell) continue;
        const entry = resolveCourseEntry(currentDay, slot, cell);
        if (entry) items.push(entry);
      }
    }
  }

  return { headerTitle, slotTimes, items };
}

async function discoverSheetFromUcam() {
  const safeUcam = assertSafeUrl(UCAM_VIEWER_URL);
  const res = await fetch(safeUcam);
  if (!res.ok) throw new Error(`UCAM fetch failed: HTTP ${res.status}`);
  const html = await res.text();

  const labelMatch = html.match(/<h2[^>]*id=["']lblCSE["'][^>]*>([\s\S]*?)<\/h2>/i);
  const iframeMatch =
    html.match(/<iframe[^>]*src=["']([^"']+)["'][^>]*id=["']ifCSE["']/i) ||
    html.match(/<iframe[^>]*id=["']ifCSE["'][^>]*src=["']([^"']+)["']/i);

  if (!iframeMatch) {
    throw new Error('Could not find <iframe id="ifCSE"> on UCAM ExamRoutineViewer.aspx');
  }

  const label = labelMatch
    ? labelMatch[1].replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').trim()
    : 'BSCSE, BSDS Exam Routine';

  return { label, iframeUrl: assertSafeUrl(iframeMatch[1]) };
}

function updateIndexHtml(data) {
  const html = fs.readFileSync(INDEX_PATH, 'utf8');
  const eol = html.includes('\r\n') ? '\r\n' : '\n';
  const beginMarker = '// [BEGIN-EXAM-ROUTINE-DATA]';
  const endMarker = '// [END-EXAM-ROUTINE-DATA]';
  const startIdx = html.indexOf(beginMarker);
  const endIdx = html.indexOf(endMarker);
  if (startIdx === -1 || endIdx === -1 || endIdx < startIdx) {
    throw new Error('Markers // [BEGIN-EXAM-ROUTINE-DATA] ... // [END-EXAM-ROUTINE-DATA] not found in index.html');
  }

  const lines = data.items.map(item => `        ${JSON.stringify(item)}`);
  const block = [
    beginMarker,
    '    const rawRoutineDefault = [',
    lines.join(',' + eol),
    '    ];',
    '    const rawRoutine = rawRoutineDefault.map(item => ({ ...item, codes: [...item.codes], keywords: [...item.keywords] }));',
    '    ' + endMarker
  ].join(eol);

  const updated = html.slice(0, startIdx) + block + html.slice(endIdx + endMarker.length);
  fs.writeFileSync(INDEX_PATH, updated, 'utf8');
}

async function main() {
  const args = process.argv.slice(2);
  const shouldWrite = args.includes('--write');
  const sheetUrlArgIdx = args.indexOf('--sheet-url');
  const outArgIdx = args.indexOf('--out');

  let label = 'BSCSE, BSDS Exam Routine';
  let iframeUrl = '';

  if (sheetUrlArgIdx !== -1 && args[sheetUrlArgIdx + 1]) {
    iframeUrl = assertSafeUrl(args[sheetUrlArgIdx + 1]);
  } else {
    const discovered = await discoverSheetFromUcam();
    label = discovered.label;
    iframeUrl = discovered.iframeUrl;
  }

  const csvUrl = toCsvUrl(iframeUrl);
  const csvRes = await fetch(csvUrl);
  if (!csvRes.ok) throw new Error(`Google Sheets CSV fetch failed: HTTP ${csvRes.status}`);
  const csvText = await csvRes.text();

  const parsed = parseRoutineCsv(csvText);
  const payload = {
    sourceViewer: UCAM_VIEWER_URL,
    label,
    iframeUrl,
    csvUrl,
    headerTitle: parsed.headerTitle,
    slotTimes: parsed.slotTimes,
    syncedAt: new Date().toISOString(),
    count: parsed.items.length,
    items: parsed.items
  };

  if (outArgIdx !== -1 && args[outArgIdx + 1]) {
    const outPath = path.resolve(REPO_ROOT, args[outArgIdx + 1]);
    fs.writeFileSync(outPath, JSON.stringify(payload, null, 2), 'utf8');
    console.log(`Saved JSON to ${outPath}`);
  }

  if (shouldWrite) {
    updateIndexHtml(payload);
    console.log(`Updated ${INDEX_PATH} with ${payload.items.length} Spring/UCAM routine entries.`);
  } else {
    console.log(JSON.stringify({
      label: payload.label,
      iframeUrl: payload.iframeUrl,
      csvUrl: payload.csvUrl,
      slotTimes: payload.slotTimes,
      count: payload.count,
      sample: payload.items.slice(0, 5)
    }, null, 2));
  }
}

main().catch(err => {
  console.error(err.message || err);
  process.exit(1);
});
