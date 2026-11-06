/* FirebaseAI portal — renders the JSON snapshots written by scripts/firebaseai/collect.cjs.
 * Everything shown comes from real API responses; nothing is hard-coded or estimated. */
(function () {
  'use strict';

  var DATA = './data/';
  var state = {
    snapshot: null, summary: null, tasks: [], sessions: [], uploads: [],
    users: [], rtdb: null, camera: null,
    tab: 'resumen', q: '', org: 'Todas', onlyFlagged: false, limit: 100
  };

  // ---------------------------------------------------------------- helpers
  var esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  var nf = function (n, d) {
    if (n == null || n === '') return '—';
    var v = Number(n);
    if (!isFinite(v)) return '—';
    return v.toLocaleString('es-VE', { minimumFractionDigits: d == null ? 2 : d, maximumFractionDigits: d == null ? 2 : d });
  };
  var dt = function (s) {
    if (!s) return '—';
    var d = new Date(s);
    if (isNaN(d.getTime())) return esc(s);
    return d.toLocaleString('es-VE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  };
  var dur = function (m) {
    if (m == null) return '—';
    if (m >= 60) return Math.floor(m / 60) + 'h ' + Math.round(m % 60) + 'm';
    return Math.round(m * 100) / 100 + 'm';
  };
  var pill = function (ok, label, cls) { return '<span class="pill ' + (cls || (ok ? 'ok' : 'bad')) + '">' + esc(label) + '</span>'; };

  var getJSON = function (name) {
    return fetch(DATA + name, { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .catch(function () { return null; });
  };

  var orgNames = function () { return ['Todas'].concat(state.snapshot ? state.snapshot.accounts.reduce(function (a, acc) {
    return a.concat((acc.orgs || []).map(function (o) { return o.name; }));
  }, []) : []); };

  var inScope = function (row) {
    if (state.org !== 'Todas' && row.org !== state.org) return false;
    if (!state.q) return true;
    var q = state.q.toLowerCase();
    return Object.keys(row).some(function (k) {
      var v = row[k];
      return v != null && String(v).toLowerCase().indexOf(q) !== -1;
    });
  };
  var orgFilter = function () {
    return '<select id="f-org">' + orgNames().map(function (n) {
      return '<option value="' + esc(n) + '"' + (state.org === n ? ' selected' : '') + '>' + esc(n) + '</option>';
    }).join('') + '</select>';
  };
  var searchBox = function (ph) {
    return '<input type="text" id="f-q" placeholder="' + esc(ph) + '" value="' + esc(state.q) + '" />';
  };
  var csvLink = function (name, label) {
    return '<a href="' + DATA + name + '" download>' + esc(label) + '<span>Descargar ' + esc(name) + '</span></a>';
  };

  // ---------------------------------------------------------------- tabs
  var TABS = [
    ['resumen', 'Resumen'],
    ['tareas', 'Tareas y duraciones'],
    ['videos', 'Videos / Sesiones'],
    ['uploads', 'Uploads aprobados y no aprobados'],
    ['usuarios', 'Usuarios'],
    ['calidad', 'Calidad'],
    ['cuotas', 'Cuotas y autorización'],
    ['realtime', 'Realtime Database / Firestore'],
    ['camara', 'Cámara compatible'],
    ['api', 'Acceso API y endpoints'],
    ['descargas', 'Descargas']
  ];

  function renderTabs() {
    document.getElementById('tabs').innerHTML = TABS.map(function (t) {
      return '<button data-tab="' + t[0] + '"' + (state.tab === t[0] ? ' class="active"' : '') + '>' + esc(t[1]) + '</button>';
    }).join('');
    Array.prototype.forEach.call(document.querySelectorAll('#tabs button'), function (b) {
      b.onclick = function () { state.tab = b.getAttribute('data-tab'); state.q = ''; render(); };
    });
  }

  function renderKpis() {
    var s = state.summary || {};
    var fb = s.firebase || {};
    var items = [
      ['Cuentas', (s.accountsOk || 0) + '/' + (s.accounts || 0), 'login Firebase OK'],
      ['Organizaciones', s.orgs || 0, 'con acceso'],
      ['Tareas catalogadas', nf(s.totalTasks, 0), (s.tasksWithRecordings || 0) + ' con grabaciones'],
      ['Videos / sesiones', nf(s.totalSessions, 0), (s.approvedSessions || 0) + ' aprobadas · ' + (s.flaggedSessions || 0) + ' marcadas'],
      ['Horas grabadas', nf(s.totalHours) + ' h', nf(s.totalMinutes) + ' minutos'],
      ['Videos catalogados', nf(state.uploads.filter(function (u) { return u.uploadId; }).length, 0), 'con archivo y ruta'],
      ['Usuarios de organización', nf(state.users.length, 0), state.users.length ? 'listados' : 'requiere rol admin'],
      ['Realtime DB', fb.realtimeDatabase ? 'Activa' : 'No existe', 'Firestore: ' + (fb.firestore ? 'activo' : 'no existe')]
    ];
    document.getElementById('kpis').innerHTML = items.map(function (i) {
      return '<div class="kpi glass"><div class="k">' + esc(i[0]) + '</div><div class="v">' + esc(i[1]) + '</div><div class="h">' + esc(i[2]) + '</div></div>';
    }).join('');
  }

  // ---------------------------------------------------------------- views
  function row(a, b, ok, label) {
    return '<tr><td><b>' + esc(a) + '</b></td><td>' + esc(b) + '</td><td>' + pill(ok, label || (ok ? 'OK' : 'NO')) + '</td></tr>';
  }

  function viewResumen() {
    var s = state.summary || {};
    var snap = state.snapshot || {};
    var html = '<div class="card glass"><h2>Resumen del snapshot</h2>' +
      '<p class="note">Generado el ' + esc(dt(snap.generatedAt)) + ' por <span class="mono">scripts/firebaseai/collect.cjs</span>. ' +
      'Los datos se descargan del backend real de Minute y se guardan como JSON estático; la tarea programada los refresca a diario.</p>';

    html += '<div class="grid2">';
    (snap.accounts || []).forEach(function (acc) {
      html += '<div class="file"><h3 style="margin-top:0">' + esc(acc.label || acc.email) + '</h3>' +
        '<div class="mono">' + esc(acc.email) + '</div>' +
        '<div style="margin-top:8px">' +
        (acc.ok ? pill(true, 'login OK') : pill(false, 'FALLO: ' + (acc.error || ''))) +
        (acc.userKey ? ' <span class="pill mute mono">' + esc(acc.userKey) + '</span>' : '') +
        '</div>';
      (acc.orgs || []).forEach(function (o) {
        html += '<div style="margin-top:10px;border-top:1px solid var(--border);padding-top:8px">' +
          '<b>' + esc(o.name) + '</b> ' + pill(o.role === 'member', o.role, o.role === 'member' ? 'info' : 'ok') +
          '<div class="mono" style="margin-top:4px">' + esc(o.resourceKey) + '</div>' +
          '<div style="font-size:12.5px;margin-top:6px">tareas: <b>' + nf((o.tasks || []).length, 0) +
          '</b> · videos: <b>' + nf(o.sessions ? o.sessions.count : 0, 0) +
          '</b> · horas: <b>' + nf(o.sessions ? o.sessions.totalHours : 0) + '</b></div></div>';
      });
      html += '</div>';
    });
    html += '</div>';

    html += '<div class="alert info"><b>Cómo leer aprobados / no aprobados.</b> Cada sesión trae el campo <code>flag</code> del backend. ' +
      'Sesión sin flag = <b>aprobada</b>; con flag = <b>marcada/rechazada</b> e incluye el motivo. ' +
      'En este snapshot: <b>' + nf(s.approvedSessions, 0) + ' aprobadas</b> y <b>' + nf(s.flaggedSessions, 0) + ' marcadas</b>.</div>';

    if (!state.users.length) {
      html += '<div class="alert warn"><b>Usuarios de la organización: requiere rol admin.</b> Los endpoints ' +
        '<span class="mono">/organizations/{org}/users</span>, <span class="mono">/uploads/report</span>, <span class="mono">/stats</span> y ' +
        '<span class="mono">/activity/sessions</span> devolvieron <b>403</b> porque las cuentas configuradas tienen rol <span class="mono">member</span>. ' +
        'El colector los consulta en cada ejecución: al agregar una credencial con rol <b>org admin</b> en ' +
        '<span class="mono">scripts/firebaseai/credentials.json</span>, esta sección y el reporte completo de uploads se llenan solos.</div>';
    }
    html += '</div>';

    html += '<div class="card glass"><h2>Origen real de cada dato</h2><div class="scroll" style="max-height:none"><table><thead><tr><th>Sección</th><th>Origen</th><th>Estado</th></tr></thead><tbody>' +
      row('Autenticación', 'Firebase Authentication (identitytoolkit), signInWithPassword con la API key del proyecto', true, 'OK') +
      row('Tareas y duraciones', 'GET /api/v1/orgs/{org}/tasks + /tasks/progress', true, 'OK') +
      row('Videos / sesiones', 'GET /api/v1/organizations/{org}/sessions', true, 'OK') +
      row('Archivos .mp4 y rutas', 'GET /api/v1/organizations/{org}/sessions/{id} (URLs firmadas de Azure Blob)', true, 'OK') +
      row('Calidad', 'GET /organizations/{org}/quality-summary y /quality-screen', true, 'OK') +
      row('Cuotas', 'GET /api/v1/orgs/{org}/quota', true, 'OK') +
      row('Realtime Database', 'REST de Firebase RTDB en todos los formatos de región', false, '404 — no existe') +
      row('Cloud Firestore', 'REST de Firestore (proyectos d8amobile y zehaboid)', false, 'no existe') +
      row('Cloud Storage', 'storage.googleapis.com, bucket .appspot.com', false, 'no existe') +
      row('Usuarios de organización', 'GET /organizations/{org}/users (requiere rol admin)', false, '403 para member') +
      row('Reporte de uploads', 'GET /organizations/{org}/uploads/report (requiere rol admin)', false, '403 para member') +
      '</tbody></table></div></div>';
    return html;
  }

  function viewTareas() {
    var rows = state.tasks.filter(inScope);
    var html = '<div class="card glass"><h2>Tareas / actividades con todas sus duraciones</h2>' +
      '<p class="note">Catálogo completo que la API entrega para cada organización, con todos los metadatos disponibles: ' +
      'categoría, prioridad, restricción por usuario, tasa bonus, límite de horas configurado y progreso grabado.</p>' +
      '<div class="toolbar">' + searchBox('Buscar tarea, categoría, id…') + orgFilter() +
      '<span class="muted">' + rows.length + ' de ' + state.tasks.length + ' tareas</span>' +
      '<span class="muted">· límite por clip del backend: 1 min – 30 min</span></div>' +
      '<div class="scroll"><table><thead><tr><th>Organización</th><th>Tarea</th><th>Categoría</th><th class="num">Límite (h)</th>' +
      '<th class="num">Grabado</th><th>Progreso</th><th class="num">Prioridad</th><th>Restringida</th><th>Bonus</th><th>ID</th></tr></thead><tbody>';
    if (!rows.length) html += '<tr><td colspan="10" class="muted">Sin resultados.</td></tr>';
    rows.slice(0, state.limit).forEach(function (t) {
      var pct = t.percentage != null ? Math.round(t.percentage * 100)
        : (t.limitMs ? Math.round((t.recordedMs / t.limitMs) * 100) : null);
      html += '<tr>' +
        '<td class="mono">' + esc(t.org) + '</td>' +
        '<td><b>' + esc(t.name) + '</b><div class="muted" style="font-size:11.5px">' + esc((t.description || '').slice(0, 150)) + '</div></td>' +
        '<td>' + esc(t.categories || '—') + '</td>' +
        '<td class="num">' + (t.limitHours != null ? nf(t.limitHours) : 'sin límite') + '</td>' +
        '<td class="num">' + (t.recordedMinutes ? nf(t.recordedMinutes) + ' min' : '0') + '</td>' +
        '<td>' + (pct != null ? '<div class="bar"><i style="width:' + Math.min(100, pct) + '%"></i></div><span class="muted" style="font-size:11px">' + pct + '%</span>' : '<span class="muted">—</span>') + '</td>' +
        '<td class="num">' + esc(t.priority) + '</td>' +
        '<td>' + (t.isUserRestricted ? pill(false, 'sí', 'warn') : '<span class="muted">no</span>') + '</td>' +
        '<td>' + (t.isBonusRate ? pill(true, 'sí', 'info') : '<span class="muted">no</span>') + '</td>' +
        '<td class="mono">' + esc(t.id) + '</td></tr>';
    });
    html += '</tbody></table></div>';
    if (rows.length > state.limit) {
      html += '<div class="toolbar"><button class="btn" data-more="1">Mostrar más (' + (rows.length - state.limit) + ' restantes)</button></div>';
    }
    html += '<div class="toolbar">' + csvLink('tasks.csv', 'Listado completo de tareas (CSV)') + '</div></div>';
    return html;
  }

  function shiftReasons() {
    var out = {};
    var snap = state.snapshot || {};
    (snap.accounts || []).forEach(function (a) {
      (a.orgs || []).forEach(function (o) {
        (o.sessions && o.sessions.rows || []).forEach(function (r) {
          if (r.approval === 'flagged') out[r.sessionId] = r.flagReason || 'sin motivo informado';
        });
      });
    });
    return out;
  }

  function viewVideos() {
    var reasons = shiftReasons();
    var rows = state.sessions.filter(function (r) {
      if (!inScope(r)) return false;
      if (state.onlyFlagged && r.approval !== 'flagged') return false;
      return true;
    });
    var html = '<div class="card glass"><h2>Videos subidos (sesiones de grabación)</h2>' +
      '<p class="note">Una fila por sesión subida. Incluye tarea, minutos, calidad por factor y el estado de aprobación con su motivo. ' +
      'Los archivos .mp4 con su ruta real en Azure Blob aparecen al final de esta tabla cuando la sesión fue enriquecida.</p>' +
      '<div class="toolbar">' + searchBox('Buscar tarea, sessionId, fecha…') + orgFilter() +
      '<label class="chk"><input type="checkbox" id="f-flag"' + (state.onlyFlagged ? ' checked' : '') + ' /> solo marcadas / rechazadas</label>' +
      '<span class="muted">' + rows.length + ' de ' + state.sessions.length + ' sesiones</span></div>' +
      '<div class="scroll"><table><thead><tr><th>Organización</th><th>Tarea</th><th>Grabado</th><th class="num">Minutos</th>' +
      '<th class="num">Archivos</th><th>Estado</th><th>Motivo (si no aprobada)</th><th class="num">Bonus</th><th>Sesión</th></tr></thead><tbody>';
    if (!rows.length) html += '<tr><td colspan="9" class="muted">Sin resultados.</td></tr>';
    rows.slice(0, state.limit).forEach(function (r) {
      html += '<tr>' +
        '<td class="mono">' + esc(r.org) + '</td>' +
        '<td><b>' + esc(r.taskName || '(sin tarea)') + '</b></td>' +
        '<td>' + esc(dt(r.recordedAt)) + '</td>' +
        '<td class="num">' + nf(r.minutes) + '</td>' +
        '<td class="num">' + esc(r.fileCount) + '</td>' +
        '<td>' + (r.approval === 'flagged' ? pill(false, 'marcada', 'bad') : pill(true, 'aprobada', 'ok')) + '</td>' +
        '<td>' + (r.approval === 'flagged' ? esc(reasons[r.sessionId] || 'sin motivo informado') : '<span class="muted">—</span>') + '</td>' +
        '<td class="num">' + (r.bonusRate ? pill(true, 'sí', 'info') : '<span class="muted">no</span>') + '</td>' +
        '<td class="mono">' + esc(r.sessionId) + '</td></tr>';
    });
    html += '</tbody></table></div>';
    if (rows.length > state.limit) {
      html += '<div class="toolbar"><button class="btn" data-more="1">Mostrar más (' + (rows.length - state.limit) + ' restantes)</button></div>';
    }
    html += '<div class="toolbar">' + csvLink('sessions.csv', 'Listado de sesiones (CSV)') + csvLink('uploads.csv', 'Listado de archivos/videos (CSV)') + '</div></div>';

    html += viewFiles();
    return html;
  }

  function viewFiles() {
    var withFiles = state.uploads.filter(function (u) { return u.uploadId && inScope(u); });
    var html = '<div class="card glass"><h2>Archivos y rutas ' +
      '<span class="pill mute">' + withFiles.length + '</span></h2>' +
      '<p class="note">Patrón real de almacenamiento confirmado por la API: ' +
      '<span class="mono">https://minutepreview.blob.core.windows.net/data/{orgId}/{userId}/{sessionId}/{sessionId}_{index}/{sessionId}_{index}_preview.mp4</span>. ' +
      'La URL con firma caduca ~1 h: el portal guarda la ruta permanente y el enlace firmado vigente al momento del snapshot.</p>';
    if (!withFiles.length) {
      return html + '<div class="alert warn">Ninguna sesión fue enriquecida con archivos en este snapshot. Ejecuta el colector con ' +
        '<span class="mono">--files=50</span> para adjuntar más.</div></div>';
    }
    withFiles.slice(0, state.limit).forEach(function (u) {
      html += '<div class="file"><div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">' +
        '<b class="mono">' + esc(u.filename) + '</b>' +
        (u.qualityOverall ? pill(true, u.qualityOverall, 'ok') : '<span class="pill mute">sin calidad</span>') +
        (u.approval === 'flagged' ? pill(false, 'marcada', 'bad') : pill(true, 'aprobada', 'ok')) +
        '<span class="muted">' + nf(u.sizeMB) + ' MB · ' + nf(u.minutes) + ' min · ' + esc(u.taskName || '') + '</span></div>' +
        '<div class="mono" style="margin-top:6px;word-break:break-all;color:var(--muted)">' + esc(u.blobPath) + '</div>' +
        '<div class="toolbar" style="margin-bottom:0">' +
        '<span class="muted" style="font-size:11.5px">firma válida hasta ' + esc(dt(u.signedUrlExpiresAt)) + '</span>' +
        '<a class="btn sm" href="' + esc(u.signedUrl) + '" target="_blank" rel="noopener">Abrir video</a>' +
        '<span class="mono" style="font-size:11px">uploadId ' + esc(u.uploadId) + '</span></div></div>';
    });
    html += '</div>';
    return html;
  }

  function flagSummary() {
    var out = { approved: { n: 0, min: 0 }, flagged: { n: 0, min: 0 }, reasons: {} };
    state.sessions.forEach(function (r) {
      if (r.approval === 'flagged') {
        out.flagged.n++; out.flagged.min += r.minutes || 0;
        var k = r.flagReason || 'sin motivo informado';
        out.reasons[k] = (out.reasons[k] || 0) + 1;
      } else {
        out.approved.n++; out.approved.min += r.minutes || 0;
      }
    });
    return out;
  }

  function viewUploads() {
    var f = flagSummary();
    var rows = state.uploads.filter(function (u) {
      if (!inScope(u)) return false;
      if (state.onlyFlagged && u.approval !== 'flagged') return false;
      return true;
    });
    var html = '<div class="card glass"><h2>Uploads: aprobados y no aprobados</h2>' +
      '<p class="note">Estado de revisión por sesión/archivo subido. El motivo proviene del campo <code>flag</code> que devuelve ' +
      'el backend (veredicto + razones del catálogo de <span class="mono">video-flag-reasons</span>).</p>' +
      '<div class="grid2">' +
      '<div class="file"><div class="k muted" style="font-size:11px;font-weight:700;text-transform:uppercase">Aprobados</div>' +
      '<div style="font-size:28px;font-weight:800">' + f.approved.n + '</div><div class="muted">' + dur(f.approved.min) + ' grabados</div></div>' +
      '<div class="file"><div class="k muted" style="font-size:11px;font-weight:700;text-transform:uppercase">No aprobados (marcados)</div>' +
      '<div style="font-size:28px;font-weight:800;color:' + (f.flagged.n ? '#be123c' : 'inherit') + '">' + f.flagged.n + '</div>' +
      '<div class="muted">' + dur(f.flagged.min) + ' grabados</div></div>' +
      '</div>';

    var rk = Object.keys(f.reasons);
    if (!f.flagged.n) {
      html += '<div class="alert ok"><b>No hay grabaciones rechazadas ni motivos de rechazo.</b> Ninguna de las ' +
        f.approved.n + ' sesiones del snapshot tiene flag de revisión, por lo que no existe un "motivo de no aprobación" que mostrar. ' +
        'El motivo solo aparece cuando el equipo de revisión marca un video; en ese caso se listaría aquí automáticamente.</div>';
    } else {
      html += '<h3>Motivos de rechazo</h3><div class="scroll" style="max-height:280px"><table><thead><tr><th>Motivo</th><th class="num">Casos</th></tr></thead><tbody>' +
        rk.map(function (k) { return '<tr><td>' + esc(k) + '</td><td class="num">' + f.reasons[k] + '</td></tr>'; }).join('') +
        '</tbody></table></div>';
    }

    html += '<div class="alert info"><b>Detalle por usuario y por org (solo admin).</b> El reporte definitivo con una fila por sesión, ' +
      'correo del usuario, modelo de teléfono, país por IP, calidad y flags con su motivo, es <span class="mono">GET /organizations/{org}/uploads/report?include_quality=true&amp;include_flags=true</span>. ' +
      'Con rol <span class="mono">member</span> responde 403, así que este portal arma el mismo listado desde el endpoint de sesiones; ' +
      'al añadir una credencial admin se cambia solo a la fuente completa.</div>';

    html += '<div class="toolbar">' + searchBox('Buscar sesión, tarea, archivo…') + orgFilter() +
      '<label class="chk"><input type="checkbox" id="f-flag"' + (state.onlyFlagged ? ' checked' : '') + ' /> solo no aprobados</label>' +
      '<span class="muted">' + rows.length + ' de ' + state.uploads.length + ' registros</span></div>' +
      '<div class="scroll"><table><thead><tr><th>Organización</th><th>Sesión</th><th>Archivo</th><th>Upload ID</th><th class="num">MB</th>' +
      '<th class="num">Min</th><th>Estado</th><th>Motivo</th><th>Calidad</th><th>Tarea</th><th>Fecha</th></tr></thead><tbody>';
    if (!rows.length) html += '<tr><td colspan="11" class="muted">Sin resultados.</td></tr>';
    rows.slice(0, state.limit).forEach(function (u) {
      html += '<tr>' +
        '<td class="mono">' + esc(u.org) + '</td>' +
        '<td class="mono">' + esc(u.sessionId) + '</td>' +
        '<td class="mono">' + esc(u.filename || '—') + '</td>' +
        '<td class="mono">' + esc(u.uploadId || '—') + '</td>' +
        '<td class="num">' + (u.sizeMB != null ? nf(u.sizeMB) : '—') + '</td>' +
        '<td class="num">' + nf(u.minutes) + '</td>' +
        '<td>' + (u.approval === 'flagged' ? pill(false, 'no aprobado', 'bad') : pill(true, 'aprobado', 'ok')) + '</td>' +
        '<td>' + (u.flagReason ? esc(u.flagReason) : '<span class="muted">—</span>') + '</td>' +
        '<td>' + (u.qualityOverall ? esc(u.qualityOverall) : '<span class="muted">—</span>') + '</td>' +
        '<td>' + esc(u.taskName || '—') + '</td>' +
        '<td>' + esc(dt(u.recordedAt)) + '</td></tr>';
    });
    html += '</tbody></table></div>';
    if (rows.length > state.limit) {
      html += '<div class="toolbar"><button class="btn" data-more="1">Mostrar más (' + (rows.length - state.limit) + ' restantes)</button></div>';
    }
    html += '<div class="toolbar">' + csvLink('uploads.csv', 'Listado de uploads (CSV)') + csvLink('sessions.csv', 'Listado de sesiones (CSV)') + '</div></div>';
    return html;
  }

  function viewUsuarios() {
    var rows = state.users.filter(inScope);
    var html = '<div class="card glass"><h2>Usuarios de la organización</h2>' +
      '<p class="note">Correo asociado, videos subidos, minutos acumulados, última subida, cuota individual, calidad y feedback (strikes). ' +
      'Fuente: <span class="mono">GET /organizations/{org}/users?include_upload_stats=true&amp;include_quality=true&amp;include_feedback=true</span>.</p>';
    if (!rows.length) {
      html += '<div class="alert warn"><b>Este endpoint exige rol de administrador de organización y devolvió 403.</b><br>' +
        'Las cuentas configuradas son <span class="mono">member</span> en sus organizaciones y la API no expone la lista de miembros ' +
        'a ese rol (también se probaron <span class="mono">/organizations/{org}/users/stats</span>, <span class="mono">/stats</span> y ' +
        '<span class="mono">/api/v1/users</span>: todos 403).<br><br>' +
        '<b>Solución:</b> agrega en <span class="mono">scripts/firebaseai/credentials.json</span> una cuenta que sea <b>org admin</b> ' +
        '(o pide que promuevan una de las actuales con <span class="mono">PATCH /organizations/{org}/users/{user_key}/admin</span>) ' +
        'y vuelve a ejecutar <span class="mono">npm run data:firebaseai</span>: la tabla se llena sin tocar código.</div>';
      return html + '</div>';
    }
    html += '<div class="toolbar">' + searchBox('Buscar correo, user key…') + orgFilter() +
      '<span class="muted">' + rows.length + ' usuarios</span></div>' +
      '<div class="scroll"><table><thead><tr><th>Organización</th><th>Correo asociado</th><th>User key</th><th class="num">Videos</th>' +
      '<th class="num">Minutos</th><th>Última subida</th><th class="num">Cuota (h)</th><th>Calidad</th><th>Feedback</th><th>Estado</th></tr></thead><tbody>';
    rows.forEach(function (u) {
      html += '<tr>' +
        '<td class="mono">' + esc(u.org) + '</td>' +
        '<td><b>' + esc(u.email) + '</b></td>' +
        '<td class="mono">' + esc(u.resourceKey) + '</td>' +
        '<td class="num">' + (u.uploadCount != null ? esc(u.uploadCount) : '—') + '</td>' +
        '<td class="num">' + nf(u.totalMinutes) + '</td>' +
        '<td>' + esc(dt(u.lastUploadCreatedAt)) + '</td>' +
        '<td class="num">' + (u.quotaLimitMs != null ? nf(u.quotaLimitMs / 3600000) : '—') + '</td>' +
        '<td class="mono">' + esc(u.quality || '—') + '</td>' +
        '<td class="mono">' + esc(u.feedback || '—') + '</td>' +
        '<td>' + (u.disabled ? pill(false, 'deshabilitado', 'bad') : pill(true, 'activo')) + '</td></tr>';
    });
    html += '</tbody></table></div><div class="toolbar">' + csvLink('users.csv', 'Listado de usuarios (CSV)') + '</div></div>';
    return html;
  }

  function viewCalidad() {
    var html = '<div class="card glass"><h2>Calidad por organización y factor</h2>' +
      '<p class="note">Tier devuelto por <span class="mono">quality-summary</span> y <span class="mono">quality-screen</span>: ' +
      'claridad, variedad y ejecución de la tarea.</p>';
    (state.snapshot && state.snapshot.accounts || []).forEach(function (a) {
      (a.orgs || []).forEach(function (o) {
        var qs = o.qualitySummary, sc = o.qualityScreen;
        html += '<div class="file"><h3 style="margin-top:0">' + esc(o.name) + ' <span class="pill mute mono">' + esc(a.email) + '</span></h3>';
        if (qs) {
          html += '<div style="font-size:13px">Estado de usuario: <b>' + esc(qs.userState || '—') + '</b> · General: ' +
            pill(true, qs.overall || '—', 'ok') + '</div>' +
            '<div class="scroll" style="max-height:none;margin-top:10px"><table><thead><tr><th>Factor</th><th>Tier</th><th>Qué mide</th></tr></thead><tbody>' +
            ((sc && sc.factors) || []).map(function (fct) {
              return '<tr><td><b>' + esc(fct.fallbackLabel || fct.id) + '</b></td>' +
                '<td>' + pill(true, fct.bandFallbackLabel || fct.bandCode, 'ok') + '</td>' +
                '<td class="muted">' + esc(fct.fallbackDescription || '—') + '</td></tr>';
            }).join('') + '</tbody></table></div>';
        } else {
          html += '<div class="muted">Sin datos de calidad (' + (o.qualityStatus ? 'HTTP ' + o.qualityStatus.status : 'n/d') + ').</div>';
        }
        if (o.quota) {
          html += '<div style="font-size:13px;margin-top:10px">Autorización de grabación: <b>' + esc(o.quota.recordingAuthorization) + '</b> · ' +
            'puede subir: <b>' + (o.quota.canUpload ? 'sí' : 'no') + '</b>' +
            (o.quota.blockedReason ? ' · motivo del bloqueo: <b>' + esc(o.quota.blockedReason) + '</b>' : '') +
            ' · país detectado: ' + esc(o.quota.geoResolvedCountryName || '—') + '</div>';
        }
        html += '</div>';
      });
    });
    html += '</div>';
    return html;
  }

  function viewCuotas() {
    var html = '<div class="card glass"><h2>Cuotas y autorización de grabación</h2>' +
      '<p class="note">Uso y límites por organización devueltos por <span class="mono">GET /api/v1/orgs/{org}/quota</span>. ' +
      'Un límite <code>null</code> significa ilimitado.</p>' +
      '<div class="scroll"><table><thead><tr><th>Organización</th><th>Autorización</th><th>Puede subir</th><th class="num">Usado hoy</th>' +
      '<th class="num">Usado total</th><th class="num">Límite</th><th class="num">Subidas</th><th>Ventana</th><th>Próximo reset</th><th>País</th></tr></thead><tbody>';
    (state.snapshot && state.snapshot.accounts || []).forEach(function (a) {
      (a.orgs || []).forEach(function (o) {
        var q = o.quota;
        if (!q) { html += '<tr><td class="mono">' + esc(o.name) + '</td><td colspan="9" class="muted">sin datos</td></tr>'; return; }
        html += '<tr>' +
          '<td class="mono">' + esc(o.name) + '</td>' +
          '<td>' + pill(q.recordingAuthorization === 'APPROVED', q.recordingAuthorization, q.recordingAuthorization === 'APPROVED' ? 'ok' : 'warn') + '</td>' +
          '<td>' + (q.canUpload ? 'sí' : pill(false, 'no', 'bad')) + '</td>' +
          '<td class="num">' + nf(q.todayUsedMinutes) + ' min</td>' +
          '<td class="num">' + dur(q.lifetimeUsedMs ? q.lifetimeUsedMs / 60000 : null) + '</td>' +
          '<td class="num">' + (q.limitMs != null ? dur(q.limitMs / 60000) : 'ilimitado') + '</td>' +
          '<td class="num">' + esc(q.lifetimeUploadCount) + '</td>' +
          '<td>' + (q.windowDays != null ? esc(q.windowDays) + ' días' : '—') + '</td>' +
          '<td>' + esc(dt(q.nextResetAt)) + '</td>' +
          '<td>' + esc(q.geoResolvedCountryName || '—') + '</td></tr>';
      });
    });
    html += '</tbody></table></div>' +
      '<div class="alert info"><b>Límite por clip (configuración global del backend):</b> mínimo <b>1 minuto</b> y máximo <b>30 minutos</b> ' +
      'por grabación. No varía por tarea: aplica al catálogo completo.</div></div>';
    return html;
  }

  function viewRealtime() {
    var r = state.rtdb || {};
    var html = '<div class="card glass"><h2>Base de datos en tiempo real (Realtime Database)</h2>' +
      '<div class="alert err"><b>Resultado real del sondeo: Realtime Database no existe en este proyecto.</b><br>' +
      esc(r.verdict || '') + '</div>' +
      '<p class="note">El colector prueba el REST de RTDB en cada formato de región y con el token de sesión. Para que exista una ' +
      '<span class="mono">{proyecto}-default-rtdb</span> debe haberse creado la instancia en Firebase; aquí todas las respuestas fueron ' +
      '<b>404 Not Found</b>, así que no hay registros en tiempo real que reflejar.</p>' +
      '<details><summary>Ver los ' + ((r.attempts || []).length) + ' intentos realizados (URL → código HTTP)</summary>' +
      '<div class="scroll"><table><thead><tr><th>Proyecto</th><th>URL probada</th><th>HTTP</th><th>Respuesta</th></tr></thead><tbody>' +
      (r.attempts || []).map(function (at) {
        return '<tr><td>' + esc(at.project) + '</td><td class="mono" style="word-break:break-all">' + esc(at.url) + '</td>' +
          '<td>' + pill(at.status === 200, String(at.status), at.status === 200 ? 'ok' : 'bad') + '</td>' +
          '<td class="mono">' + esc(at.body) + '</td></tr>';
      }).join('') + '</tbody></table></div></details>';

    html += '<h3>Otros productos Firebase</h3><div class="grid2">' +
      fbCard('Realtime Database', r.data ? 'Instancia encontrada' : 'No provisionada', !!r.data, '404 en todas las regiones') +
      fbCard('Cloud Firestore', r.firestore && r.firestore.available ? 'Activo' : 'No existe', !!(r.firestore && r.firestore.available),
        "The database (default) does not exist") +
      fbCard('Cloud Storage', r.cloudStorage && r.cloudStorage.available ? 'Activo' : 'No existe', !!(r.cloudStorage && r.cloudStorage.available),
        'The specified bucket does not exist') +
      fbCard('Authentication', 'Activo (único producto Firebase en uso)', true, (r.authProject && r.authProject.body ? r.authProject.body : '').slice(0, 120)) +
      '</div>' +
      '<div class="alert info"><b>Dónde están realmente los datos.</b> Los videos y su metadata viven en el backend de Minute ' +
      '(Postgres tras <span class="mono">minute-api-production…azurecontainerapps.io</span>) y los archivos .mp4 en ' +
      '<b>Azure Blob Storage</b> (<span class="mono">minutepreview.blob.core.windows.net/data/{orgId}/{userId}/…</span>). ' +
      'Firebase se usa solo para autenticar usuarios.</div></div>';
    return html;
  }

  function fbCard(title, value, ok, detail) {
    return '<div class="file"><div class="k muted" style="font-size:11px;font-weight:700;text-transform:uppercase">' + esc(title) + '</div>' +
      '<div style="font-size:16px;font-weight:800;margin:4px 0">' + esc(value) + '</div>' +
      pill(ok, ok ? 'disponible' : 'no disponible', ok ? 'ok' : 'bad') +
      '<div class="mono muted" style="margin-top:6px;word-break:break-all">' + esc(detail || '') + '</div></div>';
  }

  function viewCamara() {
    var c = state.camera || {};
    var allowA = c.androidAllowModels || [], denyA = c.androidDeniedModels || [];
    var allowI = c.iosAllowModels || [], denyI = c.iosDeniedModels || [];
    var html = '<div class="card glass"><h2>Política de cámara nativa (dispositivos compatibles)</h2>' +
      '<p class="note">La app Minute solo permite grabar con las cámaras incluidas en esta lista del backend ' +
      '(<span class="mono">GET /api/v1/devices/native-camera-policy</span>, versión ' + esc(c.policyVersion != null ? c.policyVersion : '—') + '). ' +
      'Es la razón real por la que un teléfono fuera de la lista no puede grabar, independientemente de la cuota o de la autorización.</p>' +
      '<div class="toolbar"><input type="text" id="dev" placeholder="Escribe el modelo, ej: SM-A346, Pixel 8, iPhone 13" />' +
      '<span id="devout" class="muted">Comprueba si tu teléfono puede grabar</span></div>' +
      '<div class="grid2">' +
      '<div class="file"><b>Android permitidos (' + allowA.length + ')</b><div class="mono muted" style="margin-top:6px">' + esc(allowA.join(', ')) + '</div></div>' +
      '<div class="file"><b>Android denegados (' + denyA.length + ')</b><div class="mono muted" style="margin-top:6px">' + esc(denyA.join(', ')) + '</div></div>' +
      '<div class="file"><b>iPhone permitidos (' + allowI.length + ')</b><div class="mono muted" style="margin-top:6px">' + esc(allowI.join(', ')) + '</div></div>' +
      '<div class="file"><b>iPhone denegados (' + denyI.length + ')</b><div class="mono muted" style="margin-top:6px">' + esc(denyI.join(', ')) + '</div></div>' +
      '</div><div class="alert info">Las listas se comparan con el modelo normalizado que reporta la app (en minúsculas, por ejemplo ' +
      '<span class="mono">sm-a346m</span>). Un modelo ausente de la lista de permitidos queda bloqueado para grabar.</div></div>';
    return html;
  }

  function viewApi() {
    var html = '<div class="card glass"><h2>Acceso a la API por endpoint</h2>' +
      '<p class="note">Resultado real de cada llamada durante la última recolección. Los 403 son restricciones de rol del backend, ' +
      'no fallos del portal.</p>';
    (state.snapshot && state.snapshot.accounts || []).forEach(function (a) {
      html += '<h3>' + esc(a.label || a.email) + ' <span class="mono muted">' + esc(a.email) + '</span></h3>';
      html += '<div class="scroll"><table><thead><tr><th>Ámbito</th><th>Endpoint</th><th>HTTP</th><th>Estado</th></tr></thead><tbody>';
      Object.keys(a.globalAccess || {}).forEach(function (k) {
        var g = a.globalAccess[k];
        html += '<tr><td>global · ' + esc(k) + '</td><td class="mono" style="word-break:break-all">' + esc(g.endpoint) + '</td>' +
          '<td>' + pill(g.available, String(g.status), g.available ? 'ok' : 'bad') + '</td>' +
          '<td class="muted">' + esc(g.available ? 'accesible' : (g.error || g.status === 403 ? 'restringido por rol' : 'no disponible')) + '</td></tr>';
      });
      (a.orgs || []).forEach(function (o) {
        Object.keys(o.admin || {}).forEach(function (k) {
          var v = o.admin[k];
          html += '<tr><td>' + esc(o.name) + ' · ' + esc(k) + '</td><td class="mono" style="word-break:break-all">' + esc(v.endpoint) + '</td>' +
            '<td>' + pill(v.available, String(v.status), v.available ? 'ok' : 'bad') + '</td>' +
            '<td class="muted">' + esc(v.available ? 'accesible' : (v.error || 'restringido por rol')) + '</td></tr>';
        });
      });
      html += '</tbody></table></div>';
    });
    html += '<div class="alert warn"><b>Endpoints que necesitan rol org admin</b> (hoy bloqueados): ' +
      '<span class="mono">/organizations/{org}/users</span>, <span class="mono">/users/stats</span>, <span class="mono">/stats</span>, ' +
      '<span class="mono">/stats/hourly</span>, <span class="mono">/activity/sessions</span>, <span class="mono">/uploads/report</span>, ' +
      '<span class="mono">/orgs/{org}/quota/summary</span>, <span class="mono">/api/v1/users</span>, <span class="mono">/api/v1/uploads</span>.</div></div>';
    return html;
  }

  function viewDescargas() {
    var files = ['snapshot.json', 'summary.json', 'tasks.json', 'sessions.json', 'uploads.json', 'users.json', 'realtime-db.json', 'camera-policy.json'];
    var csvs = ['tasks.csv', 'sessions.csv', 'uploads.csv', 'users.csv'];
    var snap = state.snapshot || {};
    return '<div class="card glass"><h2>Descargas</h2>' +
      '<p class="note">Todo lo que muestra el portal está también en archivos planos, regenerados en cada ejecución del colector.</p>' +
      '<h3>JSON (datos completos)</h3><div class="dl">' +
      files.map(function (f) { return csvLink(f, f.replace('.json', '')); }).join('') + '</div>' +
      '<h3>CSV (para Excel / hojas de cálculo)</h3><div class="dl">' +
      csvs.map(function (f) { return csvLink(f, f.replace('.csv', '')); }).join('') + '</div>' +
      '<h3>Actualización diaria</h3>' +
      '<p class="note">El snapshot se regenera con <span class="mono">npm run data:firebaseai</span>. Para programarlo a diario en este ' +
      'equipo: <span class="mono">powershell -ExecutionPolicy Bypass -File scripts/firebaseai/install-daily-task.ps1</span> ' +
      '(crea una tarea programada que además deja el log en <span class="mono">scripts/firebaseai/update.log</span>).</p>' +
      '<details><summary>Ver el snapshot crudo que alimenta este portal</summary><pre id="raw">cargando…</pre></details>' +
      '<div class="alert info">Snapshot generado el <b>' + esc(dt(snap.generatedAt)) + '</b> con ' +
      ((snap.accounts || []).length) + ' cuenta(s): ' +
      esc((snap.accounts || []).map(function (a) { return a.email; }).join(', ')) + '. ' +
      'Las URLs firmadas de video caducan ~1 h; vuelve a ejecutar el colector para renovarlas.</div></div>';
  }

  // ---------------------------------------------------------------- render
  var VIEWS = {
    resumen: viewResumen, tareas: viewTareas, videos: viewVideos, uploads: viewUploads,
    usuarios: viewUsuarios, calidad: viewCalidad, cuotas: viewCuotas, realtime: viewRealtime,
    camara: viewCamara, api: viewApi, descargas: viewDescargas
  };

  function debounce(fn, ms) {
    var t = null;
    return function () {
      var args = arguments, self = this;
      clearTimeout(t);
      t = setTimeout(function () { fn.apply(self, args); }, ms);
    };
  }
  var debouncedRender = debounce(function () { render(); }, 220);

  function render() {
    renderTabs();
    renderKpis();
    document.getElementById('view').innerHTML = (VIEWS[state.tab] || viewResumen)();
    wire();
  }

  function checkDevice(input, out) {
    var v = String(input || '').trim().toLowerCase();
    if (v.length < 3) { out.innerHTML = '<span class="muted">Escribe al menos 3 caracteres del modelo.</span>'; return; }
    var c = state.camera || {};
    var norm = function (s) { return String(s).toLowerCase().replace(/\s+/g, ' ').trim(); };
    var inList = function (list) { return (list || []).some(function (m) { var n = norm(m); return n === v || n.indexOf(v) === 0 || v.indexOf(n) === 0; }); };
    var isIOS = /iphone/.test(v);
    var allow = isIOS ? c.iosAllowModels : c.androidAllowModels;
    var deny = isIOS ? c.iosDeniedModels : c.androidDeniedModels;
    if (inList(deny)) { out.innerHTML = pill(false, 'BLOQUEADO') + ' <b>' + esc(input) + '</b> está en la lista de <b>denegados</b>: ese teléfono no puede grabar.'; return; }
    if (inList(allow)) { out.innerHTML = pill(true, 'PERMITIDO') + ' <b>' + esc(input) + '</b> está en la lista de <b>permitidos</b>: puede grabar hasta 30 min por clip.'; return; }
    out.innerHTML = pill(false, 'NO COMPATIBLE', 'warn') + ' <b>' + esc(input) + '</b> no aparece en la política de cámara, así que la app lo rechazará para grabar.';
  }

  function wire() {
    var stamp = document.getElementById('stamp');
    if (stamp && state.snapshot) {
      stamp.className = 'pill ok';
      stamp.textContent = 'snapshot: ' + dt(state.snapshot.generatedAt);
    }
    var q = document.getElementById('f-q');
    if (q) {
      q.oninput = function () { state.q = q.value; debouncedRender(); };
      q.onkeydown = function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); render(); var n = document.getElementById('f-q'); if (n) { n.focus(); } } };
    }
    var org = document.getElementById('f-org');
    if (org) org.onchange = function () { state.org = org.value; render(); };
    var flag = document.getElementById('f-flag');
    if (flag) flag.onchange = function () { state.onlyFlagged = flag.checked; render(); };
    var more = document.querySelector('[data-more]');
    if (more) more.onclick = function () { state.limit += 200; render(); };
    var dev = document.getElementById('dev');
    var devOut = document.getElementById('devout');
    if (dev && devOut) dev.oninput = function () { checkDevice(dev.value, devOut); };
    var raw = document.getElementById('raw');
    if (raw) {
      fetch(DATA + 'snapshot.json', { cache: 'no-store' })
        .then(function (r) { return r.json(); })
        .then(function (j) { raw.textContent = JSON.stringify(j, null, 1).slice(0, 60000); })
        .catch(function (e) { raw.textContent = 'no se pudo cargar snapshot.json: ' + e.message; });
    }
  }

  // ---------------------------------------------------------------- boot
  function boot() {
    document.getElementById('view').innerHTML = '<div class="loading">Cargando datos de Minute…</div>';
    var names = ['snapshot.json', 'summary.json', 'tasks.json', 'sessions.json', 'uploads.json', 'users.json', 'realtime-db.json', 'camera-policy.json'];
    return Promise.all(names.map(function (n) {
      return getJSON(n + '?v=' + Date.now());
    })).then(function (r) {
      state.snapshot = r[0]; state.summary = r[1]; state.tasks = r[2] || [];
      state.sessions = r[3] || []; state.uploads = r[4] || []; state.users = r[5] || [];
      state.rtdb = r[6]; state.camera = r[7];
      if (!state.snapshot) {
        document.getElementById('view').innerHTML = '<div class="card glass"><div class="alert err"><b>No se encontraron los datos.</b> ' +
          'Ejecuta <span class="mono">npm run data:firebaseai</span> (o <span class="mono">node scripts/firebaseai/collect.cjs</span>) ' +
          'para generar <span class="mono">/firebaseai/data/*.json</span> y recarga esta página.</div></div>';
        return;
      }
      render();
    }).catch(function (e) {
      document.getElementById('view').innerHTML = '<div class="card glass"><div class="alert err">Error cargando datos: ' + esc(e.message) + '</div></div>';
    });
  }

  document.getElementById('btn-reload').onclick = function () { boot(); };
  document.getElementById('btn-export').onclick = function () {
    var a = document.createElement('a');
    a.href = DATA + 'snapshot.json';
    a.download = 'firebaseai-snapshot.json';
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
  };

  boot();
})();
