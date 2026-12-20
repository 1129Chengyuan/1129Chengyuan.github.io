/* ============================================================
   EDIT ME — one source of truth for the whole site.

   STATS    : every benchmark number shown anywhere. STATS.totals
              is COMPUTED from PROJECTS at load — never hand-edit it.
   PROJECTS : the ontology (home), the case-study grid, and each case
              study's roadmap/source button read this. Add a project
              here and it shows up everywhere. `related` holds true
              links to a project or a role, e.g. [['smalldb','Evaluated']]
              or [['gfs','Built at']]; `pos` places a project on the
              ontology slab if assets/ontology.js has no spot for it.
   ROLES    : jobs/positions (the ontology's purple objects).
   UPCOMING : accepted roles not started yet (About's timeline only,
              not the ontology).
   SKILLS   : resume skills; projects and roles list theirs in `skills`.
   EDUCATION: the About page's education block.
   Each project's `topic` is its filter on the case-study page (TOPICS);
   `island` names its snapshot in assets/islands/ (rendered from the home
   page's 3D islands), if it has one.
   ============================================================ */
var STATS = {
  /* totals is filled in by deriveTotals() — do not edit by hand */
  totals: {},
  smalldb: {
    writes:   '52,874/s',
    latency:  '18.91µs',
    bloom:    '174→15,515/s',
    speedup:  '89x',
    recovery: '<30 ms'
  },
  gfs: {
    savings: '$50K+/yr',
    scan:    '97.8%'
  },
  kalshi: {
    trades:  '1M+/day',
    markets: '175K+'
  },
  mpc: {
    sims:  '120→4,000+',
    scale: '~33x'
  }
};

/* Order matters: it is the case-study grid order and the prev/next order. */
var PROJECTS = [
  /* company work: gh stays null, never link it */
  { id:'dataform-slots-optimization', name:'BigQuery Cost Optimizer', file:'dataform-slots.html', status:'done',
    cat:'cloud cost automation · Python on Google Cloud',
    desc:'An automated Google Cloud service that checks what every scheduled BigQuery job costs, picks the cheaper billing mode for each table, and opens a pull request to switch it. Saves $50K+ a year.',
    stats:[['SAVINGS',STATS.gfs.savings],['REVIEW','manual → automated']], pos:{x:80,y:85}, gh:null,
    started:'2026-05', topic:'data', island:'gfs',
    tags:['BigQuery','Cloud Run','Cloud Scheduler','Terraform'],
    skills:['Python','SQL','GCP','Terraform','REST APIs','Git'],
    related:[['gfs','Built at']],
    roadmap:'require slots to beat on-demand by a configurable margin, so a table never flips between billing modes over pennies' },

  { id:'smalldb', name:'SmallDB', file:'smalldb.html', status:'done',
    cat:'key-value database · C++',
    desc:'A key-value database built from scratch in C++, modeled after RocksDB. It stores data durably on disk and recovers from a crash in under 30 ms.',
    stats:[['WRITES',STATS.smalldb.writes],['READS',STATS.smalldb.speedup+' faster']], pos:{x:15,y:-100},
    gh:'https://github.com/1129Chengyuan/SmallDB',
    started:'2025-08', topic:'systems', island:'smalldb',
    tags:['C++20','LSM-tree','WAL','bloom filter'],
    skills:['C++','LSM-Trees','Concurrency','Performance Optimization'],
    roadmap:'benchmark against RocksDB and SQLite on the same workload so the numbers have a baseline, then leveled compaction to cut write amplification' },

  /* private repo: gh stays null, never link it */
  { id:'predictmarket', name:'Kalshi Market Pipeline', file:'predictmarket.html', status:'wip',
    cat:'data pipeline & lakehouse · Python',
    desc:'A pipeline that captures every trade on Kalshi’s prediction markets (1M+ a day) into immutable local files and an incremental Databricks lakehouse, for checking how well market prices predict real outcomes.',
    stats:[['TRADES',STATS.kalshi.trades],['MARKETS',STATS.kalshi.markets]], pos:{x:-120,y:75}, gh:null,
    started:'2026-08', topic:'data', island:'kalshi',
    tags:['asyncio','Databricks','Delta Lake','launchd'],
    skills:['Python','Async I/O','REST APIs','ETL Pipelines','Databricks','Data Modeling'],
    related:[['smalldb','Evaluated']],
    roadmap:'build the redesign one phase at a time, each tested before the next: shared paths and job locks, then the rate-limited client, immutable Bronze parts, resumable jobs, incremental Silver, and finally point-in-time calibration tables' },

  { id:'hector-mpc', name:'Bipedal Robot Control on GPU', file:'hector-mpc.html', status:'done',
    cat:'robotics simulation · C++ → PyTorch',
    desc:'Moved a bipedal robot’s control software from C++ to PyTorch so it runs in batches on a GPU, scaling from 120 to 4,000+ simultaneous simulations.',
    stats:[['SIMULATIONS',STATS.mpc.sims],['SCALE',STATS.mpc.scale]], pos:{x:-160,y:60}, gh:null,
    started:'2024-12', topic:'systems', island:'gt',
    tags:['C++','PyTorch','GPU'],
    skills:['C++','Python','PyTorch','Performance Optimization'],
    related:[['lidar','Built at']],
    roadmap:'profile the batched controller at larger batch sizes to find where GPU scaling stops' },

  /* private repo: gh stays null */
  { id:'pokemon-run', name:'Pokémon Kanto Run', file:'pokemon-run.html', status:'done',
    cat:'browser game · JavaScript, vibecoded',
    desc:'A roguelite through the start of Pokémon FireRed, from Oak’s Lab to Brock, played in the browser. Pick a path across real routes and towns; every fight is a real-time battle where attacks travel and can be dodged.',
    stats:[['BATTLES','real-time'],['STATUS','playable']], pos:{x:165,y:-10}, gh:null,
    play:'https://1129chengyuan.github.io/pokemon-battle-royale/run.html',
    started:'2026-10', topic:'games', island:'pokemon',
    tags:['JavaScript','Canvas','GitHub Pages'],
    skills:['JavaScript'],
    roadmap:'carry the run past Brock into the next stretch of Kanto' }
];

/* the case-study page's filter pills, in order */
var TOPICS = [['systems','Systems'],['data','Data & cloud'],['games','Games']];

/* UPCOMING: accepted roles that have not started (newest first). */
var UPCOMING = [
  { org:'Capstone Investment Advisors', title:'Software Engineer Intern', team:'Execution Technology', period:'Jun 2027 – Aug 2027' },
  { org:'Delta Air Lines', title:'Software Engineer Intern / Co-Op', team:'Ops Planning & Performance', period:'Jan 2027 – May 2027' }
];

/* ROLES: jobs and positions, from the resume. `skills` names entries in SKILLS. */
var ROLES = [
  { id:'gfs', title:'Data Engineer Intern', team:'Data Systems', org:'Gordon Food Service',
    period:'May 2026 – Aug 2026', place:'Atlanta, GA',
    bullets:[
      'Built an automated Google Cloud service that analyzes BigQuery usage and opens pull requests moving each table to its cheaper billing mode, saving $50,000+ per year.',
      'Migrated a 7 TB weekly full-refresh table to incremental merges, cutting data scanned by 97.8% (7 TB to 150 GB) and eliminating timeouts.',
      'Built an asynchronous pipeline that processes 3 TB of BigQuery audit logs across 4,000+ jobs, with batch retries and error monitoring.'
    ],
    skills:['Python','SQL','GCP','Terraform','Docker','Git','ETL Pipelines','Agile'] },

  { id:'gatech-ta', title:'Teaching Assistant', team:'CS 4400 Database Systems · CS 1331 Intro to OOP', org:'Georgia Tech',
    period:'Jan 2025 – Present', place:'Atlanta, GA',
    bullets:[
      'CS 4400 (Database Systems): support 450+ students on schema design, SQL, indexing (B+ trees, hash indexes), query optimization, and transaction isolation.',
      'CS 1331 (Intro to OOP): lead weekly labs for 220+ undergraduates on object-oriented design, code review, and test-driven development with JUnit.'
    ],
    skills:['SQL','Java','TDD','Data Modeling'] },

  { id:'astar', title:'Systems Research Intern', team:'Institute of High Performance Computing', org:'A*STAR',
    period:'May 2025 – Aug 2025', place:'Singapore',
    bullets:[
      'Built a Python benchmarking framework that measures inference throughput, memory use, and latency across 40+ transformer architectures.',
      'Analyzed multi-gigabyte GPU execution traces to isolate KV-cache memory bottlenecks; presented the findings to senior researchers and supported a research manuscript.'
    ],
    skills:['Python','Performance Optimization'] },

  { id:'lidar', title:'Undergrad Researcher', team:'Laboratory for Intelligent Decision and Autonomous Robots', org:'Georgia Tech LIDAR',
    period:'Dec 2024 – May 2025', place:'Atlanta, GA',
    bullets:[
      'Worked with PhD students on the HECTOR bipedal robot, converting its Model Predictive Control logic from C++ to PyTorch for batched GPU execution.',
      'Scaled simulations from 120 to 4,000+ simultaneous runs (about 33x).'
    ],
    skills:['C++','PyTorch'] }
];

/* SKILLS: the resume's skills, grouped as on the resume. Projects and roles
   point at these by name through their `skills` field. Only list what I can
   discuss in an interview. */
var SKILLS = [
  { group:'LANGUAGES', items:['Python','C++','Java','SQL','JavaScript','Bash'] },
  { group:'BACKEND & DATA', items:['REST APIs','Async I/O','ETL Pipelines','PySpark','Databricks','Airflow','Data Modeling'] },
  { group:'CLOUD & TOOLING', items:['GCP','AWS','Terraform','Docker','Linux','CI/CD','Git'] },
  { group:'SYSTEMS & PRACTICE', items:['LSM-Trees','Concurrency','Performance Optimization','PyTorch','TDD','Agile'] }
];

/* EDUCATION: the About page's education block. */
var EDUCATION = {
  school:'Georgia Institute of Technology', degree:'B.S. Computer Science', period:'Aug 2024 – May 2028 (expected)',
  gpa:'4.0 / 4.0 · Faculty Honors', threads:'Information Internetworks + Modeling & Simulation',
  courses:['Data Structures & Algorithms','Design & Analysis of Algorithms','Database Management Systems','Object-Oriented Programming','Machine Learning','Computer Modeling & Simulation','Probability & Statistics','Discrete Mathematics']
};

var R = window.SITE_ROOT || '';
var PAGE = window.SITE_PAGE || '';
var $ = function(s){ return document.querySelector(s); };

/* ---------------- derived totals ---------------- */
function deriveTotals(){
  var done = PROJECTS.filter(function(p){ return p.status==='done'; }).length;
  STATS.totals = {
    projects: PROJECTS.length,
    done: done,
    inProgress: PROJECTS.length - done
  };
}


/* ---------------- shared shell: a persistent header + footer ---------------- */
/* Injected into every page, home included, so navigation is identical
   everywhere and lives in exactly one place. Styles: assets/chrome.css. */
var NAV = [
  ['index.html', 'Home', 'home'],
  ['about.html', 'About', 'about'],
  ['projects/index.html', 'Case studies', 'projects']
];
/* the dismissible strip above the header; set to null to turn it off.
   `id` names the dismissal, so a new banner shows again for everyone. */
/* none for now; e.g. { id:'pokemon-run', text:'Check out my game here!', href:'https://…' } */
var BANNER = null;
function mountBanner(){
  if(!BANNER) return;
  var KEY = 'banner-dismissed:'+BANNER.id;
  try { if(localStorage.getItem(KEY)) return; } catch(e){}
  var bar = document.createElement('div');
  bar.className = 'site-banner';
  bar.innerHTML = '<a href="'+BANNER.href+'" target="_blank" rel="noopener">'+BANNER.text+' &rarr;</a>'+
    '<button type="button" aria-label="Dismiss">&times;</button>';
  bar.querySelector('button').addEventListener('click', function(){
    bar.remove();
    try { localStorage.setItem(KEY, '1'); } catch(e){}
  });
  document.body.insertBefore(bar, document.body.firstChild);
}
function currentProject(){
  return PROJECTS.filter(function(p){ return p.id === PAGE || p.file === PAGE + '.html'; })[0];
}
function mountChrome(){
  var header = document.createElement('header');
  header.className = 'site-head';
  // a case study counts as being under Case studies
  var here = currentProject() ? 'projects' : PAGE;
  header.innerHTML =
    '<div class="inner">'+
      '<a class="brand" href="'+R+'index.html">Cheng-Yuan Li</a>'+
      '<nav aria-label="Site">'+
        NAV.map(function(n){
          var cur = n[2]===here;
          return '<a href="'+R+n[0]+'"'+(cur?' class="cur" aria-current="page"':'')+'>'+n[1]+'</a>';
        }).join('')+
        '<a class="primary" href="'+R+'assets/resume.pdf" target="_blank" rel="noopener">Resume</a>'+
      '</nav>'+
    '</div>';
  document.body.insertBefore(header, document.body.firstChild);
  mountBanner();

  var foot = document.createElement('footer');
  foot.className = 'site-foot';
  foot.innerHTML = '<div class="inner"><span>Cheng-Yuan Li · Georgia Tech</span>'+
    '<span class="links"><a href="https://github.com/1129Chengyuan" target="_blank" rel="noopener">GitHub</a>'+
    '<a href="https://www.linkedin.com/in/cheng-yuan-li/" target="_blank" rel="noopener">LinkedIn</a>'+
    '<a href="mailto:cli895@gatech.edu">Email</a></span></div>';
  document.body.appendChild(foot);

  // case studies: a way back to the list, and to the neighbouring write-ups
  var p = currentProject(), main = $('main');
  if(p && main){
    var crumb = document.createElement('a');
    crumb.className = 'crumb'; crumb.href = R+'projects/index.html'; crumb.textContent = '← All case studies';
    main.insertBefore(crumb, main.firstChild);
    var order = byDate(), i = order.indexOf(p), prev = order[i-1], next = order[i+1];
    var pager = document.createElement('nav');
    pager.className = 'pager'; pager.setAttribute('aria-label','More case studies');
    pager.innerHTML =
      (prev ? '<a class="prev" href="'+R+'projects/'+prev.file+'"><small>← PREVIOUS</small>'+prev.name+'</a>' : '')+
      (next ? '<a class="next" href="'+R+'projects/'+next.file+'"><small>NEXT →</small>'+next.name+'</a>' : '');
    main.appendChild(pager);
  }
}

var MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
function monthYear(ym){ var p = ym.split('-'); return MONTHS[+p[1]-1]+' '+p[0]; }
var ARROW = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 8h10.5 M9 4l4 4-4 4"/></svg>';

/* ---------------- case studies (projects/index only) ---------------- */
/* one article per project: a ruled kicker (number · started · status), its
   island snapshot (if it has one), name, category, description, headline
   numbers, tags, and links on. The pills above filter by `topic`. */
/* case studies newest first (by start month), for the list and the prev/next links */
function byDate(){
  return PROJECTS.slice().sort(function(a, b){ return a.started < b.started ? 1 : a.started > b.started ? -1 : 0; });
}

function renderCaseStudies(){
  var el = $('#studies'); if(!el) return;
  el.innerHTML = byDate().map(function(p, i){
    var n = (i+1 < 10 ? '0' : '')+(i+1);
    var when = monthYear(p.started)+' · '+(p.status==='done' ? 'Shipped' : 'In progress');
    var role = (p.related||[]).map(function(r){ return ROLES.filter(function(x){ return x.id===r[0]; })[0]; }).filter(Boolean)[0];
    var links = '<a href="'+R+'projects/'+p.file+'">Read case study '+ARROW+'</a>'+
      (p.gh ? '<a href="'+p.gh+'" target="_blank" rel="noopener">Source '+ARROW+'</a>' : '')+
      (p.play ? '<a href="'+p.play+'" target="_blank" rel="noopener">Play '+ARROW+'</a>' : '');
    return '<article class="study" data-topic="'+p.topic+'">'+
      '<div class="ruled"><span></span><span class="label">'+n+' · '+when+'</span><span></span></div>'+
      '<div class="study-body'+(p.island ? '' : ' no-art')+'">'+
        (p.island ? '<a class="art" href="'+R+'projects/'+p.file+'" tabindex="-1" aria-hidden="true"><img src="'+R+'assets/islands/'+p.island+'.png" alt="" width="440" height="300" loading="lazy"></a>' : '')+
        '<div class="text">'+
          '<div><h2><a href="'+R+'projects/'+p.file+'">'+p.name+'</a></h2><p class="sub">'+p.cat+(role ? ' · built at '+role.org : '')+'</p></div>'+
          '<p>'+p.desc+'</p>'+
          '<ul>'+p.stats.map(function(s){ return '<li><b>'+s[1]+'</b> '+s[0].toLowerCase()+'</li>'; }).join('')+'</ul>'+
          '<div class="foot"><div class="tags">'+p.tags.map(function(t){ return '<span>'+t+'</span>'; }).join('')+'</div>'+
          '<div class="go">'+links+'</div></div>'+
        '</div>'+
      '</div>'+
    '</article>';
  }).join('');

  var pills = $('#topics'); if(!pills) return;
  var used = TOPICS.filter(function(t){ return PROJECTS.some(function(p){ return p.topic===t[0]; }); });
  pills.innerHTML = [['all','All']].concat(used).map(function(t, i){
    return '<button type="button" role="tab" data-topic="'+t[0]+'" aria-selected="'+(i===0)+'">'+t[1]+'</button>';
  }).join('');
  pills.addEventListener('click', function(ev){
    var btn = ev.target.closest('button'); if(!btn) return;
    var topic = btn.getAttribute('data-topic');
    pills.querySelectorAll('button').forEach(function(b){ b.setAttribute('aria-selected', String(b===btn)); });
    el.querySelectorAll('.study').forEach(function(a){ a.hidden = topic!=='all' && a.getAttribute('data-topic')!==topic; });
  });
}

/* ---------------- about page: timeline, facts, stack ---------------- */
/* upcoming roles, then ROLES, then education: one row each */
function renderTimeline(){
  var el = $('#timeline'); if(!el) return;
  var rows = UPCOMING.map(function(u){ return [u.org, u.title+' · '+u.team, u.period]; })
    .concat(ROLES.map(function(r){ return [r.org, r.title+' · '+r.team, r.period]; }))
    .concat([[EDUCATION.school, EDUCATION.degree+' · '+EDUCATION.gpa.split(' ·')[0].replace(' / 4.0','')+' GPA', EDUCATION.period.replace(' (expected)','')]]);
  el.innerHTML = rows.map(function(r){
    return '<div class="row"><div class="what"><b>'+r[0]+'</b><small>'+r[1]+'</small></div><span class="when">'+r[2]+'</span></div>';
  }).join('');
}
function renderFacts(){
  var el = $('#facts'); if(!el) return;
  var ta = ROLES.filter(function(r){ return r.id==='gatech-ta'; })[0];
  var facts = [
    ['Focus', 'Backend systems and data infrastructure'],
    ['Education', 'B.S. CS, Georgia Tech · '+EDUCATION.gpa.split(' ·')[0].replace(' / 4.0','')+' GPA · '+EDUCATION.period.replace(/^.*– /,'').replace(' (expected)','')],
    ['Threads', EDUCATION.threads]
  ].concat(ta ? [['Teaching', ta.title+' · '+ta.team]] : []).concat([['Languages', 'English · Mandarin Chinese']]);
  el.innerHTML = facts.map(function(f){ return '<div><dt>'+f[0]+'</dt><dd>'+f[1]+'</dd></div>'; }).join('');
}
function renderStack(){
  var el = $('#stack'); if(!el) return;
  var title = function(g){ return g.charAt(0)+g.slice(1).toLowerCase().replace(/\b(api|aws|gcp)\b/g, function(m){ return m.toUpperCase(); }); };
  el.innerHTML = SKILLS.map(function(g){
    return '<div><h3>'+title(g.group)+'</h3><p>'+g.items.join(', ')+'</p></div>';
  }).join('');
}

/* ---------------- inject shared stats ---------------- */
function injectStats(){
  document.querySelectorAll('[data-stat]').forEach(function(el){
    var path = el.getAttribute('data-stat').split('.');
    var v = STATS;
    for(var i=0;i<path.length;i++){ v = v && v[path[i]]; }
    if(v !== undefined && v !== null) el.textContent = v;
  });
}

/* ---------------- disable dead source links ---------------- */
function markDeadLinks(){
  var page = currentProject();
  var btn = $('#src-link');
  if(!btn) return;
  if(page && page.gh){
    btn.href = page.gh; btn.removeAttribute('aria-disabled');
  } else {
    btn.classList.add('disabled');
    btn.removeAttribute('href');
    btn.setAttribute('aria-disabled','true');
    btn.title = 'source not published';
    btn.textContent = 'source not published';
  }
}

/* ---------------- project tab switcher (shared) ---------------- */
function tab(btn,id){
  btn.parentElement.querySelectorAll('button').forEach(function(b){b.classList.remove('active');});
  btn.classList.add('active');
  document.querySelectorAll('.pane').forEach(function(p){p.classList.remove('on');});
  var pane = document.getElementById('pane-'+id); if(pane) pane.classList.add('on');
}

/* ---------------- project page meta (roadmap + timeline) ---------------- */
/* fills #p-roadmap and #p-timeline from PROJECTS so dates/plans live in one
   place, never typed into the project HTML twice. */
function renderProjectMeta(){
  var p = currentProject();
  if(!p) return;
  var rm = $('#p-roadmap');
  if(rm){
    rm.classList.add('roadmap');
    if(p.status!=='done') rm.classList.add('wip');
    var next = p.roadmap.replace(/^next:\s*/,'');
    rm.innerHTML = '<span>'+next.charAt(0).toUpperCase()+next.slice(1)+'.</span>';
  }
  var tl = $('#p-timeline');
  if(tl){
    tl.classList.add('timeline-strip');
    tl.innerHTML = '<span class="node">started '+p.started+'</span>'+
      '<span class="bar'+(p.status==='done'?'':' wip')+'"></span>'+
      '<span class="node">'+(p.status==='done'?'shipped':'in progress')+'</span>';
  }
}

document.addEventListener('DOMContentLoaded', function(){
  deriveTotals();
  mountChrome();
  renderCaseStudies(); renderTimeline(); renderFacts(); renderStack();
  injectStats(); markDeadLinks(); renderProjectMeta();
});
