const { createClient } = require('@supabase/supabase-js');
const path = require('path');
const { createStore } = require('./lib/store.cjs');

(async () => {
  const store = createStore();
  for (const t of ['minute_qa_videos', 'minute_qa_sessions', 'minute_qa_accounts', 'minute_qa_runs']) {
    const { count, error } = await store.sb.from(t).select('*', { count: 'exact', head: true });
    console.log(t, error ? 'ERR ' + error.message : count);
  }
  const { data } = await store.sb.from('minute_qa_videos')
    .select('user_email,task_name,approval,quality_overall,video_date,duration_minutes').limit(3);
  console.log(JSON.stringify(data, null, 1));
  const { data: a } = await store.sb.from('minute_qa_accounts')
    .select('email,last_status,videos_count,sessions_count,minutes_total,last_error');
  console.log(JSON.stringify(a, null, 1));
  const { data: r } = await store.sb.from('minute_qa_runs').select('*').order('started_at', { ascending: false }).limit(1);
  console.log(JSON.stringify(r, null, 1));
})();
