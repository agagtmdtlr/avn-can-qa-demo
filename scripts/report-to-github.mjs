import fs from 'node:fs';
import path from 'node:path';

const RULES_PATH = path.resolve(process.cwd(), 'spec/tc-rules.json');
const RESULTS_PATH = path.resolve(process.cwd(), process.env.RESULTS_PATH || 'test-results/results.json');
const DRY_RUN = process.env.DRY_RUN === '1';
const BUG_MODE = process.env.BUG_MODE ?? '0';
const GITHUB_TOKEN = process.env.GITHUB_TOKEN || '';
const GITHUB_REPOSITORY = process.env.GITHUB_REPOSITORY || '';
const GITHUB_RUN_URL =
  process.env.GITHUB_SERVER_URL && process.env.GITHUB_REPOSITORY && process.env.GITHUB_RUN_ID
    ? `${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}`
    : 'local-run';

function loadJson(filePath) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`파일을 찾을 수 없습니다: ${filePath}`);
  }
  return JSON.parse(fs.readFileSync(filePath, 'utf-8'));
}

function collectFailedTests(playwrightReport) {
  const failed = [];

  function walkSuite(suite) {
    if (Array.isArray(suite.specs)) {
      for (const spec of suite.specs) {
        const match = String(spec.title || '').match(/\[(TC-\d{2})\]/);
        const tcId = match ? match[1] : null;
        const tests = Array.isArray(spec.tests) ? spec.tests : [];

        for (const t of tests) {
          const results = Array.isArray(t.results) ? t.results : [];
          const hasFailure = results.some(r => r.status === 'failed' || r.status === 'timedOut');
          if (hasFailure && tcId) {
            const lastErr = results
              .map(r => r.error?.message || '')
              .filter(Boolean)
              .pop() || '상세 오류 메시지 없음';
            failed.push({
              tcId,
              specTitle: spec.title,
              errorMessage: lastErr.replace(/\u001b\[[0-9;]*m/g, '').trim()
            });
          }
        }
      }
    }

    if (Array.isArray(suite.suites)) {
      for (const child of suite.suites) {
        walkSuite(child);
      }
    }
  }

  for (const suite of playwrightReport.suites || []) {
    walkSuite(suite);
  }

  return failed;
}

function classifyFrequency(failCount) {
  if (failCount >= 3) return `Always (${failCount}회 누적 실패)`;
  if (failCount === 2) return `Intermittent (${failCount}회 누적 실패)`;
  return `Rare (${failCount}회 누적 실패)`;
}

function parseFailCount(text) {
  const matches = [...String(text || '').matchAll(/<!--\s*avn-qa-fail-count:(\d+)\s*-->/g)];
  if (matches.length === 0) return 0;
  return Math.max(...matches.map(m => Number(m[1]) || 0));
}

function buildIssueBody(rule, failure, failCount) {
  const frequencyText = classifyFrequency(failCount);
  const stepsMd = (rule.steps || [])
    .map((s, idx) => `${idx + 1}. \`${s.action}${s.value !== undefined ? `(${s.value})` : ''}\` — ${s.label}`)
    .join('\n');
  const preconditionsMd = (rule.preconditions || []).map(p => `- ${p}`).join('\n');

  return [
    `<!-- avn-qa-tc:${rule.id} -->`,
    `<!-- avn-qa-fail-count:${failCount} -->`,
    `## [${rule.id}] ${rule.title}`,
    '',
    `- **환경:** Virtual AVN·CAN Demo (\`bug_mode=${BUG_MODE}\`)`,
    `- **severity:** \`${rule.severity}\``,
    `- **priority:** \`${rule.priority}\``,
    `- **frequency:** \`${frequencyText}\` (기본값: \`${rule.frequency?.default || 'Unknown'}\`)`,
    `- **area:** \`${rule.area}\``,
    `- **triageReason:** ${rule.triageReason}`,
    `- **impact:** ${rule.impact}`,
    `- **실행 링크:** ${GITHUB_RUN_URL}`,
    '',
    '### 사전 조건 (Preconditions)',
    preconditionsMd || '- 기본 초기 상태',
    '',
    '### 재현 스텝 (Steps to Reproduce)',
    stepsMd,
    '',
    '### 기대 결과 (Expected)',
    rule.expectedDesc,
    '',
    '### 실패 로그 (Actual / Error)',
    '```text',
    failure.errorMessage.slice(0, 1500),
    '```'
  ].join('\n');
}

function buildDuplicateCommentBody(rule, failure, nextCount) {
  const frequencyText = classifyFrequency(nextCount);
  return [
    `<!-- avn-qa-fail-count:${nextCount} -->`,
    `### 🔁 동일 결함 재발 감지 (${rule.id})`,
    '',
    `- **bug_mode:** \`${BUG_MODE}\``,
    `- **누적 재실패 횟수 / frequency:** \`${frequencyText}\``,
    `- **severity / priority:** \`${rule.severity}\` / \`${rule.priority}\``,
    `- **실행 링크:** ${GITHUB_RUN_URL}`,
    '',
    '```text',
    failure.errorMessage.slice(0, 800),
    '```'
  ].join('\n');
}

async function ghRequest(endpoint, options = {}) {
  const url = `https://api.github.com${endpoint}`;
  const res = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${GITHUB_TOKEN}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'Content-Type': 'application/json',
      ...(options.headers || {})
    }
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`GitHub API 실패 (${res.status}): ${body}`);
  }
  return res.json();
}

async function main() {
  const rulesDoc = loadJson(RULES_PATH);
  const rulesById = new Map((rulesDoc.rules || []).map(r => [r.id, r]));

  if (!fs.existsSync(RESULTS_PATH)) {
    console.log(`[report-to-github] 결과 파일이 없습니다: ${RESULTS_PATH} (종료)`);
    return;
  }

  const report = loadJson(RESULTS_PATH);
  const failures = collectFailedTests(report);

  if (failures.length === 0) {
    console.log('[report-to-github] 실패한 TC가 없습니다. 이슈 생성을 건너뜁니다.');
    return;
  }

  console.log(`[report-to-github] 실패 TC ${failures.length}건 감지: ${failures.map(f => f.tcId).join(', ')}`);

  const canCallApi = !DRY_RUN && Boolean(GITHUB_TOKEN) && Boolean(GITHUB_REPOSITORY);
  if (!canCallApi) {
    console.log('[report-to-github] DRY_RUN 모드 또는 GitHub 환경변수 미설정 — 생성 예정 Issue 미리보기 출력');
    for (const f of failures) {
      const rule = rulesById.get(f.tcId);
      if (!rule) continue;
      console.log('\n' + '='.repeat(60));
      console.log(`TITLE: [QA][${rule.severity}/${rule.priority}] ${rule.id} ${rule.title}`);
      console.log(buildIssueBody(rule, f, 1));
    }
    return;
  }

  const [owner, repo] = GITHUB_REPOSITORY.split('/');
  const openIssues = await ghRequest(`/repos/${owner}/${repo}/issues?state=open&per_page=100`);

  for (const f of failures) {
    const rule = rulesById.get(f.tcId);
    if (!rule) {
      console.warn(`[report-to-github] spec/tc-rules.json에 없는 TC ID 건너뜀: ${f.tcId}`);
      continue;
    }

    const marker = `<!-- avn-qa-tc:${rule.id} -->`;
    const existing = openIssues.find(issue => !issue.pull_request && String(issue.body || '').includes(marker));

    if (existing) {
      const comments = await ghRequest(`/repos/${owner}/${repo}/issues/${existing.number}/comments?per_page=100`);
      const prevCount = Math.max(
        1,
        parseFailCount(existing.body),
        ...comments.map(c => parseFailCount(c.body))
      );
      const nextCount = prevCount + 1;
      const commentBody = buildDuplicateCommentBody(rule, f, nextCount);

      await ghRequest(`/repos/${owner}/${repo}/issues/${existing.number}/comments`, {
        method: 'POST',
        body: JSON.stringify({ body: commentBody })
      });
      console.log(`[report-to-github] 기존 이슈 #${existing.number}에 중복 방지 댓글 추가 (${rule.id}, 누적 ${nextCount}회)`);
    } else {
      const title = `[QA][${rule.severity}/${rule.priority}] ${rule.id} ${rule.title}`;
      const body = buildIssueBody(rule, f, 1);
      const labels = [
        'qa-auto',
        `severity:${rule.severity.toLowerCase()}`,
        `priority:${rule.priority.toLowerCase()}`,
        `area:${rule.area}`
      ];

      const created = await ghRequest(`/repos/${owner}/${repo}/issues`, {
        method: 'POST',
        body: JSON.stringify({ title, body, labels })
      });
      console.log(`[report-to-github] 신규 이슈 #${created.number} 생성 완료 (${rule.id})`);
    }
  }
}

main().catch(err => {
  console.error('[report-to-github] 오류:', err.message);
  process.exit(1);
});
