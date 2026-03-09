// Basic SPA with hash routing, selections, particles, and theme toggle
(function(){
  const appEl = document.getElementById('app');
  const totalEl = document.getElementById('totalPrice');
  const viewSummaryBtn = document.getElementById('viewSummaryBtn');
  // Dark theme only; removed toggle

  // ---- State ----
  let build = loadState();
  function defaultState(){
    return { cpu:null, motherboard:null, gpu:null, memory:null, ssd:null, hdd:null, psu:null, case:null, cooler:null, setup:[] };
  }

  function renderAuth(){
    appEl.innerHTML = '';
    const header = el('div', {class:'section'}, [ el('h2', {}, ['Login / Sign Up']) ]);
    appEl.appendChild(header);
    const tabs = el('div', {class:'row', style:'gap:8px'});
    const content = el('div', {class:'section'});
    const signInBtn = el('button', {class:'ghost'}, ['Sign In']);
    const signUpBtn = el('button', {class:'primary'}, ['Sign Up']);
    tabs.appendChild(signInBtn); tabs.appendChild(signUpBtn);
    appEl.appendChild(tabs);

    function showSignIn(){
      signInBtn.className = 'primary'; signUpBtn.className = 'ghost';
      content.innerHTML = '';
      const form = el('form', {class:'form'});
      const email = el('input', {type:'email', placeholder:'Email'});
      const pass = el('input', {type:'password', placeholder:'Password'});
      const submit = el('button', {type:'submit', class:'primary'}, ['Sign In']);
      form.appendChild(email); form.appendChild(pass); form.appendChild(submit);
      form.addEventListener('submit', (e)=>{
        e.preventDefault();
        const raw = localStorage.getItem('pcbuild_users');
        const users = raw? JSON.parse(raw): [];
        const found = users.find(x=> x.email===email.value.trim() && x.password===pass.value);
        if(found){ setUserSession({username: found.username, email: found.email}); renderHome(); }
        else { alert('Invalid credentials'); }
      });
      content.appendChild(form);
    }
    function showSignUp(){
      signInBtn.className = 'ghost'; signUpBtn.className = 'primary';
      content.innerHTML = '';
      const form = el('form', {class:'form'});
      const username = el('input', {type:'text', placeholder:'Username'});
      const email = el('input', {type:'email', placeholder:'Email'});
      const pass = el('input', {type:'password', placeholder:'Password'});
      const submit = el('button', {type:'submit', class:'primary'}, ['Create Account']);
      form.appendChild(username); form.appendChild(email); form.appendChild(pass); form.appendChild(submit);
      form.addEventListener('submit', (e)=>{
        e.preventDefault();
        const u = username.value.trim(); const em = email.value.trim(); const pw = pass.value;
        if(!u || !em || !pw){ alert('Please fill all fields'); return; }
        const raw = localStorage.getItem('pcbuild_users');
        const users = raw? JSON.parse(raw): [];
        if(users.some(x=>x.email===em)) { alert('Email already registered'); return; }
        users.push({username: u, email: em, password: pw});
        localStorage.setItem('pcbuild_users', JSON.stringify(users));
        setUserSession({username: u, email: em});
        renderHome();
      });
      content.appendChild(form);
    }
    signInBtn.addEventListener('click', showSignIn);
    signUpBtn.addEventListener('click', showSignUp);
    appEl.appendChild(content);
    showSignUp();
    const nav = el('div', {class:'row', style:'margin-top:10px'});
    const backBtn = el('button', {class:'ghost', type:'button'}, ['Back']);
    backBtn.addEventListener('click', (e)=>{
      e.preventDefault();
      e.stopPropagation();
      location.hash = '#/'
      renderHome();
    });
    nav.appendChild(backBtn);
    appEl.appendChild(nav);
  }
  function storageKey(){
    const u = currentUser();
    return `pcbuild_state_v1_${u?.email || 'guest'}`;
  }
  function loadState(){
    try{
      const q = parseSharedFromHash();
      if(q) { localStorage.setItem(storageKey(), JSON.stringify(q)); location.hash = '#/'; return q; }
      const raw = localStorage.getItem(storageKey());
      if(!raw) return defaultState();
      const parsed = JSON.parse(raw);
      // migrations: if prior merged storage exists, split back to ssd/hdd
      if(parsed.storage && (parsed.storage.ssd || parsed.storage.hdd)){
        parsed.ssd = parsed.ssd ?? parsed.storage.ssd ?? null;
        parsed.hdd = parsed.hdd ?? parsed.storage.hdd ?? null;
        delete parsed.storage;
      }
      // ensure setup array
      if(!Array.isArray(parsed.setup)) parsed.setup = [];
      return { ...defaultState(), ...parsed };
    }catch{ return defaultState(); }
  }
  function saveState(){
    localStorage.setItem(storageKey(), JSON.stringify(build));
    updateTotal();
  }

  function currentUser(){
    try{ return JSON.parse(localStorage.getItem('pcbuild_user_session')||'null'); }catch{return null}
  }
  function setUserSession(user){
    if(user) localStorage.setItem('pcbuild_user_session', JSON.stringify(user)); else localStorage.removeItem('pcbuild_user_session');
    // reload per-user state when session changes
    build = loadState();
    updateTotal();
  }

  // ---- Routing ----
  const routes = {
    '/': renderHome,
    '/select': renderSelect,
    '/summary': renderSummary,
  };
  function parseRoute(){
    const h = location.hash || '#/';
    const raw = h.startsWith('#') ? h.slice(1) : h; // remove '#'
    const parts = raw.split('/').filter(Boolean);   // remove leading '' from '/'
    if(parts.length === 0) return { path:'/' };
    if(parts[0] === 'select') return { path:'/_select', comp: parts[1] };
    if(parts[0] === 'summary' || parts[0] === 'cart') return { path:'/summary' };
    return { path:'/' };
  }

  window.addEventListener('hashchange', () => router());
  viewSummaryBtn.addEventListener('click', () => { location.hash = '#/summary'; });

  function router(){
    const r = parseRoute();
    if(r.path === '/') return renderHome();
    if(r.path === '/_select') return renderSelect(r.comp);
    if(r.path === '/summary') return renderSummary();
    renderHome();
  }

  // ---- Utilities ----
  function el(tag, attrs={}, children=[]) {
    const e = document.createElement(tag);
    for(const [k,v] of Object.entries(attrs)){
      if(k === 'class') e.className = v;
      else if(k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2).toLowerCase(), v);
      else if(k === 'html') e.innerHTML = v;
      else e.setAttribute(k, v);
    }
    for(const c of [].concat(children)){
      if(c == null) continue;
      e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    }
    return e;
  }

  function updateTotal(){
    totalEl.textContent = formatPrice(calcTotal(build));
  }

  function nextComponent(current){
    const idx = ComponentOrder.indexOf(current);
    for(let i=idx+1;i<ComponentOrder.length;i++){
      if(true) return ComponentOrder[i];
    }
    return null;
  }

  function selectionBadge(key){
    const val = build[key];
    if(key === 'setup'){
      const list = (val||[]).map(id => Catalog.setup.options.find(o=>o.id===id)?.name).filter(Boolean);
      return list.length ? list.join(', ') : '';
    } else if(val){
      const opt = Catalog[key].options.find(o=>o.id===val);
      return opt ? `${opt.name} — ${formatPrice(opt.price)}` : '';
    }
    return '';
  }

  // ---- Views ----
  function renderHome(){
    appEl.innerHTML = '';
    const header = el('div', {class:'section'}, []);
    const top = el('div', {class:'row', style:'justify-content:space-between; align-items:center'});
    const left = el('div', {});
    left.appendChild(el('h2', {class:'app-title'}, ['Build Your Own PC']));
    left.appendChild(el('div', {class:'desc app-title'}, ['Pick parts directly or click Build Now to follow the guided steps.']));
    const right = el('div', {class:'row', style:'gap:8px'});
    const u = currentUser();
    if(u){
      right.appendChild(el('span', {}, [`Hello, ${u.username}`]));
      const myBuildsBtn = el('button', {class:'ghost'}, ['My Builds']);
      myBuildsBtn.addEventListener('click', ()=> renderMyBuilds());
      right.appendChild(myBuildsBtn);
      const lo = el('button', {class:'flat'}, ['Logout']);
      lo.addEventListener('click', ()=>{ setUserSession(null); renderHome(); });
      right.appendChild(lo);
    } else {
      const li = el('button', {class:'ghost'}, ['Login / Sign Up']);
      li.addEventListener('click', ()=> renderAuth());
      right.appendChild(li);
    }
    const buildNowBtn = el('button', {class:'primary', onClick: ()=> location.hash = `#/select/${ComponentOrder[0]}`}, ['Build Now']);
    right.appendChild(buildNowBtn);
    top.appendChild(left); top.appendChild(right);
    header.appendChild(top);
    appEl.appendChild(header);

    const grid = el('div', {class:'grid'});
    for(const key of ComponentOrder){
      const meta = Catalog[key];
      const card = el('div', {class:'card'});
      // name
      card.appendChild(el('h3', {}, [meta.title]));
      // selection summary
      const selText = selectionBadge(key);
      card.appendChild(el('div', {class:'desc'}, [selText]));
      // actions row
      const actionsRow = el('div', {class:'row', style:'gap:8px; justify-content:flex-end; margin-top:6px'});
      const selectBtn = el('button', {class:'ghost'}, ['Select']);
      selectBtn.addEventListener('click', (e)=>{
        card.classList.add('glow');
        setTimeout(()=> card.classList.remove('glow'), 350);
        location.hash = `#/select/${key}`;
      });
      actionsRow.appendChild(selectBtn);
      if(selText && selText.length){
        const updateBtn = el('button', {class:'flat', type:'button'}, ['Update']);
        updateBtn.addEventListener('click', (e)=>{
          e.preventDefault();
          e.stopPropagation();
          location.hash = `#/select/${key}`;
        });
        actionsRow.appendChild(updateBtn);
      }
      card.appendChild(actionsRow);
      grid.appendChild(card);
    }

    const actions = el('div', {class:'row', style:'margin-top:8px'});
    actions.appendChild(el('button', {class:'primary', onClick:()=> location.hash = '#/summary'}, ['Go to Summary']));

    appEl.appendChild(grid);
    appEl.appendChild(actions);
    updateTotal();
  }

  function renderSelect(component){
    if(!Catalog[component]){ location.hash = '#/'; return; }
    appEl.innerHTML = '';
    const meta = Catalog[component];

    // Progress and top controls
    const stepIndex = Math.max(0, ComponentOrder.indexOf(component));
    const totalSteps = ComponentOrder.length;
    const pct = Math.round(((stepIndex) / totalSteps) * 100);

    const header = el('div', {class:'section'}, []);
    const titleRow = el('div', {class:'row', style:'justify-content:space-between; align-items:center'});
    const leftTitle = el('div', {}, [ el('h2', {}, [meta.title]), el('div', {class:'desc'}, [meta.desc]) ]);
    const rightNav = el('div', {class:'row'});
    const prevKey = ComponentOrder[stepIndex-1];
    const nextKey = ComponentOrder[stepIndex+1];
    const backBtn = el('button', {class:'ghost', onClick: ()=> { if(prevKey) location.hash = `#/select/${prevKey}`; else location.hash = '#/'; }}, ['Back']);
    const nextBtn = el('button', {class:'primary', onClick: ()=> { if(nextKey) location.hash = `#/select/${nextKey}`; else location.hash = '#/summary'; }}, [nextKey? 'Next' : 'Finish']);
    rightNav.appendChild(backBtn);
    rightNav.appendChild(nextBtn);
    titleRow.appendChild(leftTitle);
    titleRow.appendChild(rightNav);
    const prog = el('div', {style:'height:6px; background:var(--border); border-radius:999px; overflow:hidden; margin-top:8px'});
    const bar = el('div', {style:`height:100%; width:${pct}%; background:linear-gradient(90deg, var(--accent), var(--accent-2));`});
    prog.appendChild(bar);
    header.appendChild(titleRow);
    header.appendChild(prog);

    const list = el('div', {class:'grid'});

    if(component === 'setup'){
      // multi-select by grouped sections: OS, MS Office, Antivirus
      const groups = ['OS','MS Office','Antivirus'];
      const byGroup = new Map(groups.map(g => [g, []]));
      const sorted = [...meta.options].sort((a,b)=> (a.price||0) - (b.price||0));
      for(const opt of sorted){
        const g = groups.includes(opt.group) ? opt.group : 'OS';
        byGroup.get(g).push(opt);
      }
      for(const g of groups){
        const section = el('div', {class:'section'});
        section.appendChild(el('h3', {}, [g]));
        if(g === 'Antivirus'){
          // Render as table with rows for device counts and columns for durations
          const tbl = el('table', {class:'table'});
          const head = el('thead');
          head.appendChild(el('tr', {}, [
            el('th', {}, ['Devices']),
            el('th', {}, ['3 Months']),
            el('th', {}, ['6 Months']),
            el('th', {}, ['1 Year']),
            el('th', {}, ['2 Years']),
            el('th', {}, ['3 Years'])
          ]));
          tbl.appendChild(head);
          const durations = ['3m','6m','1y','2y','3y'];
          const body = el('tbody');
          for(const devices of [1,2,3]){
            const tr = el('tr');
            tr.appendChild(el('td', {}, [`${devices} Device${devices>1?'s':''}`]));
            for(const d of durations){
              const opt = byGroup.get(g).find(o=>o.device===devices && o.duration===d);
              const active = opt ? build.setup.includes(opt.id) : false;
              const btn = el('button', {class: active? 'flat':'primary'}, [opt? formatPrice(opt.price): '—']);
              if(opt){
                btn.addEventListener('click', ()=>{
                  const isActive = (build.setup||[]).includes(opt.id);
                  if(isActive){
                    build.setup = (build.setup||[]).filter(id => id !== opt.id);
                  } else {
                    build.setup = (build.setup||[]).filter(id => {
                      const o = Catalog.setup.options.find(x=>x.id===id);
                      return o && o.group !== 'Antivirus';
                    });
                    build.setup.push(opt.id);
                  }
                  saveState();
                  renderSelect('setup');
                });
              } else {
                btn.setAttribute('disabled','');
              }
              const td = el('td'); td.appendChild(btn); tr.appendChild(td);
            }
            body.appendChild(tr);
          }
          tbl.appendChild(body);
          section.appendChild(tbl);
        } else {
          const grid = el('div', {class:'grid'});
          for(const opt of byGroup.get(g)){
            const active = build.setup.includes(opt.id);
            const card = el('div', {class:'card'});
            card.appendChild(el('div', {class:'row'}, [
              el('h3', {}, [opt.name]),
              el('span', {class:'badge'}, [formatPrice(opt.price)])
            ]));
            const btn = el('button', {class: active? 'flat' : 'primary'} , [active? 'Selected' : 'Select']);
            btn.addEventListener('click', ()=>{
              const groupName = opt.group;
              const isActive = (build.setup||[]).includes(opt.id);
              if(isActive){
                // unselect just this one
                build.setup = (build.setup||[]).filter(id => id !== opt.id);
              } else {
                // replace any from same group, then select this one
                build.setup = (build.setup||[]).filter(id => {
                  const o = Catalog.setup.options.find(x=>x.id===id);
                  return o && o.group !== groupName;
                });
                build.setup.push(opt.id);
              }
              saveState();
              renderSelect('setup');
            });
            card.appendChild(btn);
            grid.appendChild(card);
          }
          section.appendChild(grid);
        }
        appEl.appendChild(section);
      }
    } else {
      // Special rendering for merged storage (two sections SSD/HDD)
      if(component === 'storage'){
        const groups = ['SSD','HDD'];
        const byGroup = new Map(groups.map(g => [g, []]));
        const sorted = [...meta.options].sort((a,b)=> (a.price||0) - (b.price||0));
        for(const opt of sorted){ byGroup.get(opt.group).push(opt); }
        for(const g of groups){
          const section = el('div', {class:'section'});
          section.appendChild(el('h3', {}, [g]));
          const grid2 = el('div', {class:'grid'});
          for(const opt of byGroup.get(g)){
            const keySel = g.toLowerCase();
            const selected = (build.storage && build.storage[keySel]) === opt.id;
            const card = el('div', {class:'card'});
            card.appendChild(el('div', {class:'row'}, [
              el('h3', {}, [opt.name || opt.id]),
              el('span', {class:'badge'}, [formatPrice(opt.price)])
            ]));
            const kv = el('div', {class:'kv'});
            for(const [k,v] of Object.entries(opt)){
              if(['id','name','price'].includes(k)) continue;
              kv.appendChild(el('div', {class:'k'}, [k]));
              kv.appendChild(el('div', {class:'v'}, [String(v)]));
            }
            card.appendChild(kv);
            const btn = el('button', {class: selected? 'flat':'primary'}, [selected? 'Selected':'Choose']);
            btn.addEventListener('click', ()=>{
              build.storage = build.storage || { ssd:null, hdd:null };
              build.storage[keySel] = opt.id;
              saveState();
              // do not auto-advance to allow choosing both SSD and HDD; provide Next in header
              renderSelect('storage');
            });
            card.appendChild(btn);
            grid2.appendChild(card);
          }
          section.appendChild(grid2);
          appEl.appendChild(section);
        }
        // Append header and early return
        appEl.insertBefore(header, appEl.firstChild);
        const actions = el('div', {class:'row', style:'margin-top:10px'});
        actions.appendChild(el('button', {class:'ghost', onClick: ()=> history.back()}, ['Back']));
        actions.appendChild(el('button', {class:'flat', onClick: ()=> location.hash = '#/'}, ['Home']));
        actions.appendChild(el('button', {class:'primary', onClick: downloadTxt}, ['Download TXT Bill']));
        actions.appendChild(el('button', {class:'primary', onClick: saveBuildForUser}, ['Save Build']));
        appEl.appendChild(actions);
        updateTotal();
        return;
      }
      const options = [...meta.options].sort((a,b)=> (a.price||0) - (b.price||0));
      for(const opt of options){
        const selected = build[component] === opt.id;
        const card = el('div', {class:'card'});
        card.appendChild(el('div', {class:'row'}, [
          el('h3', {}, [opt.name || opt.id]),
          el('span', {class:'badge'}, [formatPrice(opt.price)])
        ]));
        // extra lines
        const kv = el('div', {class:'kv'});
        for(const [k,v] of Object.entries(opt)){
          if(['id','name','price'].includes(k)) continue;
          kv.appendChild(el('div', {class:'k'}, [k]));
          kv.appendChild(el('div', {class:'v'}, [String(v)]));
        }
        card.appendChild(kv);

        const btn = el('button', {class: selected? 'flat':'primary'}, [selected? 'Selected':'Choose']);
        btn.addEventListener('click', ()=>{
          // toggle: if already selected, unselect, else select
          if(build[component] === opt.id){
            build[component] = null;
          } else {
            build[component] = opt.id;
          }
          saveState();
          // stay on page; Next button controls navigation
          renderSelect(component);
        });
        card.appendChild(btn);
        list.appendChild(card);
      }
      appEl.appendChild(header);
      appEl.appendChild(list);
    }

    const nav = el('div', {class:'row', style:'margin-top:10px'});
    nav.appendChild(el('button', {class:'ghost', onClick: ()=> history.back()}, ['Back']));
    nav.appendChild(el('button', {class:'flat', onClick: ()=> location.hash = '#/'}, ['Home']));
    nav.appendChild(el('button', {class:'primary', onClick: ()=> location.hash = '#/summary'}, ['Go to Summary']));

    if(component !== 'setup'){
      // header and list already appended above; for software, header appended earlier per group
    } else {
      appEl.insertBefore(header, appEl.firstChild);
    }
    appEl.appendChild(nav);
    updateTotal();
  }

  function compatibilityWarnings(b){
    const notes = [];
    // Memory type vs CPU platform assumptions
    const cpu = Catalog.cpu.options.find(o=>o.id===b.cpu);
    const mem = Catalog.memory.options.find(o=>o.id===b.memory);
    const mobo = Catalog.motherboard.options.find(o=>o.id===b.motherboard);
    if(cpu && mem){
      const intelLga1700 = cpu.socket === 'LGA1700'; // can be DDR4 or DDR5, warn softly
      if(cpu.socket === 'AM4' && mem.type === 'DDR5'){
        notes.push({severity:'error', text:'AM4 platform does not support DDR5 RAM. Choose a DDR4 kit.'});
      }
      if(cpu.socket === 'AM5' && mem.type === 'DDR4'){
        notes.push({severity:'error', text:'AM5 platform requires DDR5 RAM. Choose a DDR5 kit.'});
      }
      if(intelLga1700){
        notes.push({severity:'warn', text:'LGA1700 motherboards can be DDR4 or DDR5. Ensure your board matches the RAM type.'});
      }
    }
    // CPU vs Motherboard socket check
    if(cpu && mobo){
      if(cpu.socket && mobo.socket && cpu.socket !== mobo.socket){
        notes.push({
          severity: 'error',
          text: `CPU (${cpu.name}) uses ${cpu.socket} but Motherboard (${mobo.name}) uses ${mobo.socket}. Sockets must match.`
        });
      }
    }
    // PSU watt guidance
    const est = estimatePower(b);
    const psu = Catalog.psu.options.find(o=>o.id===b.psu);
    if(psu){
      if(psu.watt < est){
        notes.push({severity:'error', text:`Selected PSU (${psu.watt}W) is below estimated requirement (~${est}W). Consider higher wattage.`});
      } else if(psu.watt < est + 100){
        notes.push({severity:'warn', text:`PSU headroom may be low. Estimated ~${est}W, PSU ${psu.watt}W.`});
      } else {
        notes.push({severity:'ok', text:`PSU wattage looks sufficient. Estimated ~${est}W.`});
      }
    }
    return notes;
  }

  function renderSummary(){
    appEl.innerHTML = '';

    const header = el('div', {class:'section'}, [
      el('h2', {}, ['Build Summary']),
      el('div', {class:'desc'}, ['Review selections, see compatibility notes, and download your bill.'])
    ]);

    const table = el('table', {class:'table'});
    const thead = el('thead');
    thead.appendChild(el('tr', {}, [
      el('th', {}, ['Component']),
      el('th', {}, ['Selection']),
      el('th', {}, ['Price'])
    ]));
    table.appendChild(thead);

    const tbody = el('tbody');
    for(const key of ComponentOrder){
      const tr = el('tr');
      const label = Catalog[key].title;
      let name = '—'; let price = 0;
      if(key === 'setup'){
        const sw = build.setup || [];
        name = sw.map(id => Catalog.setup.options.find(o=>o.id===id)?.name).filter(Boolean).join(', ') || '—';
        price = sw.reduce((s,id)=>{
          const o = Catalog.setup.options.find(x=>x.id===id); return s + (o?o.price:0);
        }, 0);
      } else if(build[key]){
        const opt = Catalog[key].options.find(o=>o.id===build[key]);
        name = opt?.name || build[key];
        price = opt?.price || 0;
      }
      tr.appendChild(el('td', {}, [label]));
      tr.appendChild(el('td', {}, [name]));
      tr.appendChild(el('td', {}, [formatPrice(price)]));
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);

    const tfoot = el('tfoot');
    const trf = el('tr');
    trf.appendChild(el('td', {colspan:'2'}, ['Total']));
    trf.appendChild(el('td', {}, [formatPrice(calcTotal(build))]));
    tfoot.appendChild(trf);
    table.appendChild(tfoot);

    const notes = compatibilityWarnings(build);
    const notesBox = el('div', {class:'section'});
    for(const n of notes){
      const klass = n.severity==='error' ? 'badge warn' : n.severity==='warn' ? 'badge warn' : 'badge ok';
      notesBox.appendChild(el('div', {class:'row'}, [ el('span', {class:klass}, [n.severity.toUpperCase()]), el('span', {}, [n.text]) ]));
    }

    const actions = el('div', {class:'row', style:'margin-top:12px'});
    actions.appendChild(el('button', {class:'ghost', onClick: ()=> location.hash = '#/'}, ['Edit Build']));
    actions.appendChild(el('button', {class:'flat', onClick: downloadTxt}, ['Download TXT Bill']));
    actions.appendChild(el('button', {class:'primary', onClick: saveBuildForUser}, ['Save Build']));

    const shareBtn = el('button', {class:'primary'}, ['Copy Shareable Link']);
    shareBtn.addEventListener('click', ()=>{
      const link = location.origin + location.pathname + '#/share=' + encodeState(build);
      navigator.clipboard?.writeText(link);
      shareBtn.textContent = 'Link Copied!';
      setTimeout(()=> shareBtn.textContent='Copy Shareable Link', 1500);
    });
    actions.appendChild(shareBtn);

    appEl.appendChild(header);
    appEl.appendChild(table);
    appEl.appendChild(notesBox);
    appEl.appendChild(actions);
    updateTotal();
  }

  function downloadTxt(){
    const blob = new Blob([buildSummaryText()], {type:'text/plain'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'pc_build_summary.txt'; a.click();
    URL.revokeObjectURL(url);
  }

  function buildSummaryText(){
    const lines = [];
    lines.push('Build Your Own PC - Bill');
    lines.push('================================');
    for(const key of ComponentOrder){
      const title = Catalog[key].title;
      if(key === 'setup'){
        const sw = build.setup || [];
        if(sw.length===0){ lines.push(`${title}: (none)`); continue; }
        for(const id of sw){
          const o = Catalog.setup.options.find(x=>x.id===id);
          if(o) lines.push(`${title}: ${o.name} - ${formatPrice(o.price)}`);
        }
      } else {
        const id = build[key];
        if(!id){ lines.push(`${title}: (none)`); continue; }
        const o = Catalog[key].options.find(x=>x.id===id);
        if(o) lines.push(`${title}: ${o.name} - ${formatPrice(o.price)}`);
      }
    }
    lines.push('--------------------------------');
    lines.push(`Total: ${formatPrice(calcTotal(build))}`);
    return lines.join('\n');
  }

  function saveBuildForUser(){
    const u = currentUser();
    if(!u){ alert('Login required to save your build'); return; }
    const key = `pcbuild_builds_${u.email}`;
    const raw = localStorage.getItem(key);
    const arr = raw ? JSON.parse(raw) : [];
    const now = new Date();
    const item = {
      id: `${now.getTime()}`,
      createdAt: now.toISOString(),
      total: calcTotal(build),
      build: JSON.parse(JSON.stringify(build))
    };
    arr.push(item);
    localStorage.setItem(key, JSON.stringify(arr));
    alert('Build saved to your profile');
  }

  function renderMyBuilds(){
    const u = currentUser();
    if(!u){ alert('Please login to view your builds'); return; }
    appEl.innerHTML = '';
    const header = el('div', {class:'section'}, [ el('h2', {}, ['My Saved Builds']) ]);
    appEl.appendChild(header);
    const key = `pcbuild_builds_${u.email}`;
    const arr = JSON.parse(localStorage.getItem(key) || '[]');
    if(arr.length === 0){ appEl.appendChild(el('div', {class:'desc'}, ['No builds saved yet.'])); }
    const list = el('div', {class:'section'});
    for(const it of arr){
      const row = el('div', {class:'card'});
      row.appendChild(el('div', {class:'row'}, [
        el('div', {}, [new Date(it.createdAt).toLocaleString()]),
        el('span', {class:'badge'}, [formatPrice(it.total)])
      ]));
      const actions = el('div', {class:'row', style:'gap:8px; justify-content:flex-end; margin-top:6px'});
      const loadBtn = el('button', {class:'ghost'}, ['Load Build']);
      loadBtn.addEventListener('click', ()=>{
        build = it.build;
        saveState();
        location.hash = '#/summary';
      });
      const delBtn = el('button', {class:'flat'}, ['Delete']);
      delBtn.addEventListener('click', ()=>{
        const rest = arr.filter(x=>x.id !== it.id);
        localStorage.setItem(key, JSON.stringify(rest));
        renderMyBuilds();
      });
      actions.appendChild(loadBtn);
      actions.appendChild(delBtn);
      row.appendChild(actions);
      list.appendChild(row);
    }
    appEl.appendChild(list);
    const nav = el('div', {class:'row', style:'margin-top:10px'});
    const backBtn = el('button', {class:'ghost', type:'button'}, ['Back']);
    backBtn.addEventListener('click', (e)=>{
      e.preventDefault();
      e.stopPropagation();
      location.hash = '#/'
      renderHome();
    });
    nav.appendChild(backBtn);
    appEl.appendChild(nav);
  }

  // ---- Shareable link helpers ----
  function encodeState(s){
    try{ return btoa(unescape(encodeURIComponent(JSON.stringify(s)))); }catch{ return ''; }
  }
  function decodeState(str){
    try{ return JSON.parse(decodeURIComponent(escape(atob(str)))); }catch{ return null; }
  }
  function parseSharedFromHash(){
    const h = location.hash;
    if(h.startsWith('#/share=')){
      const encoded = h.split('=#/share=').pop(); // fallback
      const enc = h.replace('#/share=','');
      return decodeState(enc || encoded);
    }
    return null;
  }

  // ---- Particles background with gyro/mouse ----
  const canvas = document.getElementById('bg-canvas');
  const ctx = canvas.getContext('2d');
  let W=0,H=0; let particles=[]; let tiltX=0, tiltY=0; let mouseX=0, mouseY=0;

  function resize(){
    const dpr = Math.min(window.devicePixelRatio||1, 2);
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = W*dpr; canvas.height = H*dpr; ctx.setTransform(dpr,0,0,dpr,0,0);
    spawnParticles();
  }
  window.addEventListener('resize', resize);
  resize();

  function spawnParticles(){
    const count = Math.round(Math.sqrt(W*H)/3);
    particles = new Array(count).fill(0).map(()=>({
      x: Math.random()*W,
      y: Math.random()*H,
      r: Math.random()*2 + 0.5,
      vx: (Math.random()-0.5)*0.2,
      vy: (Math.random()-0.5)*0.2,
      hue: Math.random()<0.5? 190 : 265,
    }));
  }

  function anim(){
    requestAnimationFrame(anim);
    ctx.clearRect(0,0,W,H);
    const gx = tiltX*0.4 + (mouseX/W - 0.5)*0.6;
    const gy = tiltY*0.4 + (mouseY/H - 0.5)*0.6;
    for(const p of particles){
      p.vx += gx*0.002; p.vy += gy*0.002;
      p.x += p.vx; p.y += p.vy;
      if(p.x<0||p.x>W) p.vx*=-1;
      if(p.y<0||p.y>H) p.vy*=-1;
      ctx.beginPath();
      ctx.fillStyle = `hsla(${p.hue}, 90%, 70%, 0.5)`;
      ctx.arc(p.x, p.y, p.r, 0, Math.PI*2);
      ctx.fill();
    }
  }
  anim();

  if(window.DeviceOrientationEvent){
    window.addEventListener('deviceorientation', (e)=>{
      const maxTilt = 30;
      const x = Math.max(-maxTilt, Math.min(maxTilt, e.beta||0));
      const y = Math.max(-maxTilt, Math.min(maxTilt, e.gamma||0));
      tiltX = y/maxTilt; tiltY = x/maxTilt;
    }, true);
  }
  window.addEventListener('mousemove', (e)=>{ mouseX = e.clientX; mouseY = e.clientY; });

  // ---- Init ----
  function init(){
    updateTotal();
    router();
  }
  init();
})();
