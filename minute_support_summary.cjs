const fs = require('fs');
const path = require('path');
const input = path.join(process.env.TEMP || '.', 'minute_support_probe.json');
const data = JSON.parse(fs.readFileSync(input, 'utf8'));
const allTasks = new Map();
const summary = [];
for (const account of data.accounts) {
  const row = { email: account.requestedEmail, login: account.login, organizations: [] };
  for (const org of account.organizations || []) {
    const legacy = org.legacyConstructionSessions || [];
    const tasks = [];
    for (const task of org.relevantCurrentTasks || []) {
      const key = `${task.name}|${(task.categories || []).map(c => c.slug).join(',')}`;
      if (!allTasks.has(key)) allTasks.set(key, { ...task, accounts: [] });
      allTasks.get(key).accounts.push(account.requestedEmail);
      tasks.push({ name: task.name, id: task.id, categories: task.categories });
    }
    row.organizations.push({
      name: org.name,
      sessionsCount: org.sessionsCount,
      totalDurationMs: org.totalDurationMs,
      incompleteUploadsStatus: org.incompleteUploadsStatus,
      incompleteUploads: org.incompleteUploads,
      legacyCount: legacy.length,
      legacyMinutes: legacy.reduce((sum, item) => sum + (item.totalDurationMs || 0), 0) / 60000,
      legacyFirst: legacy.map(x => x.recordedAt).filter(Boolean).sort()[0] || null,
      legacyLast: legacy.map(x => x.recordedAt).filter(Boolean).sort().at(-1) || null,
      tasks,
    });
  }
  summary.push(row);
}
console.log(JSON.stringify({ generatedAt: data.generatedAt, openapiQueueOrPendingPaths: data.openapi.queueOrPendingPaths, accounts: summary, uniqueRelevantTasks: [...allTasks.values()] }, null, 2));
