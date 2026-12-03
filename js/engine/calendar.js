/*
 * AgroNex AI - crop calendar engine (pure functions).
 * Builds FAO-56 stage bands and dated task list from a sowing date.
 *
 * Browser: window.AgroNex.engine.calendar   Node: module.exports
 * Reads AgroNex.data.cropsCatalog and AgroNex.data.calendars (templates) unless
 * opts.crop / opts.template are given.
 *
 * Template task: {key, type, dayOffset, repeatEvery?, repeatUntil?, titleKey, notesKey, title{en,hi,mr}, notes{en,hi,mr}}
 * Output task:   {id, date, type, titleKey, notesKey, title, notes, status}
 * status: done (id in opts.completedIds, or older than overdueWindowDays when opts.assumePastDone)
 *         overdue (past, not done) | due (today .. today+dueWindowDays) | upcoming
 */
(function (root) {
  'use strict';
  root.AgroNex = root.AgroNex || {};
  var A = root.AgroNex;
  A.engine = A.engine || {};

  function parseDate(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || ''));
    return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : NaN;
  }
  function fmtDate(ms) { return new Date(ms).toISOString().slice(0, 10); }
  function addDays(s, n) { return fmtDate(parseDate(s) + n * 86400000); }
  function diffDays(a, b) { return Math.round((parseDate(a) - parseDate(b)) / 86400000); }
  function todayStr() {
    var d = new Date();
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }
  function err(msg, field) { var e = new Error(msg); e.code = 'VALIDATION'; e.field = field; return e; }
  function r2(x) { return Math.round(x * 100) / 100; }

  var STAGE_KEYS = ['ini', 'dev', 'mid', 'late'];

  // stage bands: end date is the last day of the stage (inclusive)
  function stages(crop, sowingDate) {
    var sd = crop.stageDays, out = [], offset = 0;
    var kcs = [
      crop.kcIni,
      (crop.kcIni + crop.kcMid) / 2,
      crop.kcMid,
      (crop.kcMid + crop.kcEnd) / 2
    ];
    for (var i = 0; i < 4; i++) {
      out.push({
        key: STAGE_KEYS[i],
        start: addDays(sowingDate, offset),
        end: addDays(sowingDate, offset + sd[i] - 1),
        kc: r2(kcs[i])
      });
      offset += sd[i];
    }
    return out;
  }

  function statusOf(id, date, today, o) {
    if (o.completed[id]) return 'done';
    var d = diffDays(date, today);
    if (d < 0) {
      if (o.assumePastDone && -d > o.overdueWindowDays) return 'done';
      return 'overdue';
    }
    return d <= o.dueWindowDays ? 'due' : 'upcoming';
  }

  function generate(cropKey, sowingDate, opts) {
    opts = opts || {};
    var crop = opts.crop || (A.data && A.data.cropsCatalog && A.data.cropsCatalog[cropKey]);
    if (!crop) throw err('Unknown cropKey: ' + cropKey, 'cropKey');
    if (isNaN(parseDate(sowingDate))) throw err('Invalid sowingDate', 'sowingDate');
    var tpls = A.data && A.data.calendars;
    var template = opts.template || (tpls && (tpls[cropKey] || tpls._default)) || [];
    var total = crop.stageDays.reduce(function (a, b) { return a + b; }, 0);
    var today = opts.today || todayStr();
    var o = {
      completed: {},
      assumePastDone: !!opts.assumePastDone,
      overdueWindowDays: opts.overdueWindowDays == null ? 3 : opts.overdueWindowDays,
      dueWindowDays: opts.dueWindowDays == null ? 2 : opts.dueWindowDays
    };
    (opts.completedIds || []).forEach(function (id) { o.completed[id] = true; });

    var tasks = [];
    template.forEach(function (t) {
      var first = t.atEnd ? total - 1 : t.dayOffset;
      var offsets = [first];
      if (t.repeatEvery) {
        var until = t.repeatUntil != null ? t.repeatUntil : total - 1;
        for (var off = first + t.repeatEvery; off <= until; off += t.repeatEvery) offsets.push(off);
      }
      offsets.forEach(function (off, i) {
        var date = addDays(sowingDate, off);
        var id = cropKey + ':' + t.key + (offsets.length > 1 ? ':' + (i + 1) : '');
        tasks.push({
          id: id, date: date, type: t.type,
          titleKey: t.titleKey, notesKey: t.notesKey,
          title: t.title, notes: t.notes,
          status: statusOf(id, date, today, o)
        });
      });
    });
    tasks.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : (a.id < b.id ? -1 : 1); });

    return {
      cropKey: cropKey,
      sowingDate: sowingDate,
      stages: stages(crop, sowingDate),
      tasks: tasks
    };
  }

  var api = { generate: generate, stages: stages, statusOf: statusOf };
  A.engine.calendar = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
