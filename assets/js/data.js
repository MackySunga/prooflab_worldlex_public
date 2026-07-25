function buildCatalog(asjpRows, glottologRows) {
  const glottologByCode = new Map();
  const glottologByISO = new Map();

  for (const row of glottologRows) {
    if ((row.Level || '').toLowerCase() !== 'language') continue;
    const countries = uniq(String(row.Countries || '').split(';').map(value => value.trim()));
    const metadata = {
      countries,
      name: row.Name || '',
      familyId: row.Family_ID || ''
    };
    if (row.Glottocode) glottologByCode.set(row.Glottocode, metadata);
    if (row.ISO639P3code && !glottologByISO.has(row.ISO639P3code)) {
      glottologByISO.set(row.ISO639P3code, metadata);
    }
  }

  const aggregated = new Map();
  state.wordlistToNode.clear();

  for (const row of asjpRows) {
    const key = row.Glottocode || row.ISO639P3code || row.ID;
    if (!key) continue;
    state.wordlistToNode.set(row.ID, key);

    let node = aggregated.get(key);
    if (!node) {
      const glottologMetadata = glottologByCode.get(row.Glottocode) || glottologByISO.get(row.ISO639P3code) || {};
      node = {
        key,
        name: row.Glottolog_Name || glottologMetadata.name || row.Name || key,
        iso3: row.ISO639P3code || '',
        glottocode: row.Glottocode || '',
        family: row.Family || 'Unclassified',
        macroarea: row.Macroarea || 'Unspecified',
        countries: glottologMetadata.countries || [],
        wordlists: [],
        recentlyExtinct: String(row.recently_extinct).toLowerCase() === 'true',
        longExtinct: String(row.long_extinct).toLowerCase() === 'true'
      };
      aggregated.set(key, node);
    }
    node.wordlists.push(row.ID);
  }

  state.nodesCatalog = [...aggregated.values()].sort((a, b) => a.name.localeCompare(b.name));
  state.nodeByKey = new Map(state.nodesCatalog.map(node => [node.key, node]));
  buildAliasMap();

  state.familyColors.clear();
  uniq(state.nodesCatalog.map(node => node.family)).sort().forEach((family, index) => {
    state.familyColors.set(family, PALETTE[index % PALETTE.length]);
  });

  state.macroColors.clear();
  uniq(state.nodesCatalog.map(node => node.macroarea)).sort().forEach((macroarea, index) => {
    state.macroColors.set(macroarea, PALETTE[index % PALETTE.length]);
  });

  state.countryColors.clear();
  uniq(state.nodesCatalog.flatMap(node => node.countries)).sort((a, b) => countryName(a).localeCompare(countryName(b))).forEach((code, index) => {
    const hue = Math.round((index * 137.508) % 360);
    state.countryColors.set(code, `hsl(${hue}, 68%, 48%)`);
  });

  state.catalogReady = true;
  state.population.available = state.nodesCatalog.length;
  updateBuildAvailability();
  el.catalogBadge.textContent = `${state.nodesCatalog.length.toLocaleString()} lexical language nodes available`;
  el.loadNotice.className = 'notice good';
  el.loadNotice.innerHTML = `Loaded the global ASJP lexical catalogue. <b>${state.nodesCatalog.length.toLocaleString()}</b> aggregated language nodes are available for selection. Country remains metadata only.`;

  populatePopulationFilters();
  refreshSelectionPreview();
  updatePopulationStatus();
  setProgress(0, 'Catalogue ready. Select at least one country to begin.');
}

function buildAliasMap() {
  const candidates = new Map();
  const addAlias = (alias, key) => {
    const normalized = String(alias || '').trim().toLowerCase();
    if (!normalized) return;
    if (!candidates.has(normalized)) candidates.set(normalized, new Set());
    candidates.get(normalized).add(key);
  };

  for (const node of state.nodesCatalog) {
    addAlias(node.key, node.key);
    addAlias(node.iso3, node.key);
    addAlias(node.glottocode, node.key);
    addAlias(node.name, node.key);
  }

  state.aliasToKey = new Map();
  for (const [alias, keys] of candidates) {
    if (keys.size === 1) state.aliasToKey.set(alias, [...keys][0]);
  }
}

function resolveNodeKey(identifier) {
  if (!identifier) return null;
  const raw = String(identifier).trim();
  if (state.nodeByKey.has(raw)) return raw;
  return state.aliasToKey.get(raw.toLowerCase()) || null;
}

async function autoLoadCatalog() {
  try {
    setProgress(8, 'Loading ASJP v21 language catalogue…');
    const asjpText = await fetchText(ASJP_LANG_URL);
    setProgress(42, 'Loading Glottolog country metadata…');
    const glottologText = await fetchText(GLOTTO_LANG_URL);
    setProgress(72, 'Parsing global language catalogues…');
    state.asjpRows = parseCSV(asjpText);
    state.glottoRows = parseCSV(glottologText);
    buildCatalog(state.asjpRows, state.glottoRows);
    await tryLoadBundledPrecomputed();
    setProgress(0, 'Catalogue ready. Choose a population and build the network.');
  } catch (error) {
    console.error(error);
    el.catalogBadge.textContent = 'Automatic load failed';
    el.loadNotice.className = 'notice bad';
    el.loadNotice.innerHTML = 'The browser could not fetch the official source files. Open <b>Data inputs & manual fallback</b> and load ASJP v21 languages.csv, forms.csv, and Glottolog languages.csv.';
    setProgress(0, 'Waiting for manual catalogue files.');
  }
}

function populateSelect(select, options, allLabel) {
  const current = select.value;
  select.innerHTML = `<option value="all">${escapeHtml(allLabel)}</option>`;
  for (const [value, label] of options) {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = label;
    select.appendChild(option);
  }
  if ([...select.options].some(option => option.value === current)) select.value = current;
}

function populatePopulationFilters() {
  const countryCodes = uniq(state.nodesCatalog.flatMap(node => node.countries))
    .sort((a, b) => countryName(a).localeCompare(countryName(b)));
  const validCountryCodes = new Set(countryCodes);
  state.countrySelection = new Set([...state.countrySelection].filter(code => validCountryCodes.has(code)));

  const families = uniq(state.nodesCatalog.map(node => node.family)).sort();
  const macroareas = uniq(state.nodesCatalog.map(node => node.macroarea)).sort();

  populateSelect(el.familyFilter, families.map(family => [family, family]), 'All families');
  populateSelect(el.macroFilter, macroareas.map(macroarea => [macroarea, macroarea]), 'All macroareas');
  renderCountrySelectionList();
}

function nodeMatchesSelectedCountries(node) {
  if (!state.countrySelection.size) return false;
  return (node.countries || []).some(code => state.countrySelection.has(code));
}

function getCountryUniverse() {
  if (!state.countrySelection.size) return [];
  return state.nodesCatalog.filter(node => nodeMatchesSelectedCountries(node));
}

function getFilteredUniverse() {
  const family = el.familyFilter.value;
  const macroarea = el.macroFilter.value;
  const query = el.catalogSearch.value.trim().toLowerCase();

  return getCountryUniverse().filter(node => {
    if (family !== 'all' && node.family !== family) return false;
    if (macroarea !== 'all' && node.macroarea !== macroarea) return false;
    if (query) {
      const searchText = [
        node.name,
        node.iso3,
        node.glottocode,
        node.family,
        node.macroarea,
        countryText(node.countries)
      ].join(' ').toLowerCase();
      if (!searchText.includes(query)) return false;
    }
    return true;
  });
}

function stratifiedSample(nodes, requestedCount) {
  const count = Math.max(0, Math.min(nodes.length, Math.floor(requestedCount)));
  if (count >= nodes.length) return nodes.slice();

  const groups = new Map();
  for (const node of nodes) {
    if (!groups.has(node.family)) groups.set(node.family, []);
    groups.get(node.family).push(node);
  }

  const orderedGroups = [...groups.values()]
    .map(group => group.slice().sort((a, b) => a.name.localeCompare(b.name)))
    .sort((a, b) => b.length - a.length);

  const selected = [];
  let index = 0;
  while (selected.length < count) {
    let added = false;
    for (const group of orderedGroups) {
      if (index < group.length && selected.length < count) {
        selected.push(group[index]);
        added = true;
      }
    }
    if (!added) break;
    index++;
  }
  return selected;
}

function recommendedAutoCount(universeSize) {
  const hardware = Number(navigator.hardwareConcurrency || 4);
  const memory = Number(navigator.deviceMemory || 4);
  const precomputed = el.computationMode.value === 'precomputed';

  let recommended;
  if (precomputed) {
    recommended = memory >= 16 ? 3000 : memory >= 8 ? 1800 : 900;
  } else {
    recommended = hardware >= 12 && memory >= 16 ? 500 : hardware >= 8 && memory >= 8 ? 320 : hardware >= 6 ? 220 : 140;
  }
  return Math.min(universeSize, recommended);
}

function selectPopulationNodes() {
  const mode = el.selectionMode.value;
  const filtered = getFilteredUniverse();
  state.filteredUniverse = filtered;

  if (mode === 'all') return getCountryUniverse().slice();
  if (mode === 'filtered') return filtered.slice();
  if (mode === 'custom') return stratifiedSample(filtered, Number(el.customCount.value || 0));
  if (mode === 'manual') {
    const filteredKeys = new Set(filtered.map(node => node.key));
    return state.nodesCatalog.filter(node => state.manualSelection.has(node.key) && filteredKeys.has(node.key));
  }
  return stratifiedSample(filtered, recommendedAutoCount(filtered.length));
}

async function readFormsStream(selectedNodes, onProgress) {
  const wantedWordlists = new Map();
  for (const node of selectedNodes) {
    for (const wordlist of node.wordlists) wantedWordlists.set(wordlist, node.key);
  }

  const lexicons = {};
  for (const node of selectedNodes) lexicons[node.key] = {};

  let stream;
  let totalBytes = 0;
  if (state.manualFormsFile) {
    stream = state.manualFormsFile.stream();
    totalBytes = state.manualFormsFile.size;
  } else {
    const response = await fetch(ASJP_FORMS_URL, { cache: 'no-store' });
    if (!response.ok) throw new Error(`forms.csv ${response.status}`);
    stream = response.body;
    totalBytes = Number(response.headers.get('content-length') || 0);
  }

  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let carry = '';
  let loadedBytes = 0;
  let header = null;
  let columnIndex = null;
  let selectedForms = 0;

  const processLine = line => {
    if (!header) {
      header = parseCSVLine(line);
      columnIndex = Object.fromEntries(header.map((name, index) => [name, index]));
      return;
    }
    if (!line) return;
    const row = parseCSVLine(line);
    const languageId = row[columnIndex.Language_ID];
    const nodeKey = wantedWordlists.get(languageId);
    if (!nodeKey) return;
    if (String(row[columnIndex.Loan] || '').toLowerCase() === 'true') return;

    const concept = row[columnIndex.Parameter_ID];
    const form = (row[columnIndex.Value] || row[columnIndex.Form] || '').trim();
    if (!concept || !form || form === 'XXX') return;

    if (!lexicons[nodeKey][concept]) lexicons[nodeKey][concept] = [];
    if (!lexicons[nodeKey][concept].includes(form) && lexicons[nodeKey][concept].length < 2) {
      lexicons[nodeKey][concept].push(form);
      selectedForms++;
    }
  };

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    loadedBytes += value.byteLength;
    carry += decoder.decode(value, { stream: true });
    const lines = carry.split(/\r?\n/);
    carry = lines.pop() || '';
    for (const line of lines) processLine(line);
    onProgress(totalBytes ? loadedBytes / totalBytes : 0, selectedForms);
  }

  if (carry) processLine(carry);
  return lexicons;
}

function makeSimilarityWorker() {
  const workerCode = `
    function lev(a,b){a=Array.from(a);b=Array.from(b);if(a.length>b.length){const t=a;a=b;b=t;}let prev=new Array(a.length+1);for(let i=0;i<=a.length;i++)prev[i]=i;for(let j=1;j<=b.length;j++){const cur=[j];for(let i=1;i<=a.length;i++)cur[i]=Math.min(cur[i-1]+1,prev[i]+1,prev[i-1]+(a[i-1]===b[j-1]?0:1));prev=cur;}return prev[a.length];}
    function ldn(a,b){const m=Math.max(Array.from(a).length,Array.from(b).length);return m?lev(a,b)/m:0;}
    function conceptDistance(A,B){let sum=0,n=0;for(const a of A)for(const b of B){sum+=ldn(a,b);n++;}return n?sum/n:1;}
    function retain(top,key,pair,maxK){const arr=top.get(key);arr.push(pair);arr.sort((a,b)=>b.similarity-a.similarity);if(arr.length>maxK)arr.length=maxK;}
    onmessage=e=>{
      const {nodes,lex,maxPoolK}=e.data;
      const top=new Map(nodes.map(n=>[n.key,[]]));
      const total=nodes.length*(nodes.length-1)/2;
      let done=0;
      for(let i=0;i<nodes.length;i++){
        const A=lex[nodes[i].key]||{};
        const conceptsA=Object.keys(A);
        for(let j=i+1;j<nodes.length;j++){
          const B=lex[nodes[j].key]||{};
          const conceptsB=Object.keys(B);
          const conceptsBSet=new Set(conceptsB);
          const shared=conceptsA.filter(key=>conceptsBSet.has(key));
          if(shared.length){
            let same=0;
            for(const key of shared)same+=conceptDistance(A[key],B[key]);
            const dsame=same/shared.length;
            let different=0,differentCount=0;
            for(const keyA of conceptsA)for(const keyB of conceptsB){if(keyA===keyB)continue;different+=conceptDistance(A[keyA],B[keyB]);differentCount++;}
            const ddiff=differentCount?different/differentCount:0;
            if(ddiff>0){
              const ldnd=dsame/ddiff;
              const pair={a:nodes[i].key,b:nodes[j].key,sharedCount:shared.length,dsame,ddiff,ldnd,similarity:1-ldnd};
              retain(top,pair.a,pair,maxPoolK);
              retain(top,pair.b,pair,maxPoolK);
            }
          }
          done++;
          if(done%20===0)postMessage({type:'progress',done,total});
        }
      }
      const dedup=new Map();
      for(const arr of top.values())for(const pair of arr){const id=pair.a<pair.b?pair.a+'|'+pair.b:pair.b+'|'+pair.a;const old=dedup.get(id);if(!old||pair.similarity>old.similarity)dedup.set(id,pair);}
      postMessage({type:'done',pairs:[...dedup.values()],total});
    };
  `;
  return new Worker(URL.createObjectURL(new Blob([workerCode], { type: 'text/javascript' })));
}

function estimatePairComparisons(nodeCount) {
  return nodeCount > 1 ? nodeCount * (nodeCount - 1) / 2 : 0;
}

function openLargeAnalysisWarning(selectedNodes) {
  const pairCount = estimatePairComparisons(selectedNodes.length);
  state.pendingBuildNodes = selectedNodes;
  el.largeAnalysisMessage.innerHTML = `<b>${selectedNodes.length.toLocaleString()} selected languages</b> require approximately <b>${formatPairCount(pairCount)} pairwise LDND comparisons</b> in live mode. The calculation runs in a Web Worker, but large requests may take minutes to hours depending on the computer and selected lexical coverage.`;
  el.largeAnalysisModal.classList.add('open');
  el.largeAnalysisModal.setAttribute('aria-hidden', 'false');
}

function closeLargeAnalysisWarning() {
  el.largeAnalysisModal.classList.remove('open');
  el.largeAnalysisModal.setAttribute('aria-hidden', 'true');
}

async function requestBuildLexicalNetwork() {
  if (!state.catalogReady) return;
  if (!state.countrySelection.size) {
    el.loadNotice.className = 'notice bad';
    el.loadNotice.textContent = 'Select at least one country to begin the analysis.';
    updateBuildAvailability();
    return;
  }
  const selected = selectPopulationNodes();
  state.previewSelection = selected;
  refreshSelectionPreview();

  if (selected.length < 2) {
    el.loadNotice.className = 'notice bad';
    el.loadNotice.textContent = 'The selected population contains fewer than two languages. Change the filters or selection mode.';
    return;
  }

  if (el.computationMode.value === 'live' && estimatePairComparisons(selected.length) > LIVE_PAIR_WARNING_THRESHOLD) {
    openLargeAnalysisWarning(selected);
    return;
  }

  await executeBuild(selected);
}

async function executeBuild(selectedNodes) {
  closeLargeAnalysisWarning();
  state.pendingBuildNodes = null;

  if (el.computationMode.value === 'precomputed' && !state.precomputed.loaded) {
    // Defensive fallback: an unavailable precomputed state must never make Build unusable.
    el.computationMode.value = 'live';
    updateComputationModeStatus();
    refreshSelectionPreview();
    el.loadNotice.className = 'notice';
    el.loadNotice.innerHTML = 'No precomputed lexical edge dataset is loaded. The build was safely continued using <b>Live Pairwise Analysis</b>.';
  }

  if (el.computationMode.value === 'precomputed') {
    await buildPrecomputedLexicalNetwork(selectedNodes);
  } else {
    await buildLiveLexicalNetwork(selectedNodes);
  }
}

function initializeBuildState(selectedNodes) {
  resetRankingForNewGraph();
  showRankingBuildState('Building lexical network…');
  state.selectedNodes = selectedNodes.map(node => ({ ...node, x: 0, y: 0, vx: 0, vy: 0, r: 7 }));
  state.selected = null;
  state.pairs = [];
  state.edges = [];
  state.metrics.clear();
  state.pathKeys = [];
  state.population.selected = selectedNodes.length;
  state.population.eligible = 0;
  state.population.coverageExcluded = 0;
  state.population.comparisonExcluded = 0;
  state.population.visible = 0;
  state.population.edges = 0;
  updatePopulationStatus();
  el.buildBtn.disabled = true;
  el.relayoutBtn.disabled = true;
}

async function buildLiveLexicalNetwork(selectedNodes) {
  initializeBuildState(selectedNodes);
  el.loadNotice.className = 'notice good';
  el.loadNotice.innerHTML = `Live pairwise analysis requested for <b>${selectedNodes.length.toLocaleString()}</b> language nodes. Countries remain metadata only.`;

  try {
    setProgress(1, 'Streaming ASJP lexical forms for the selected languages…');
    const lexicons = await readFormsStream(selectedNodes, (progress, retainedForms) => {
      setProgress(Math.min(55, 2 + progress * 53), `Streaming ASJP forms… ${retainedForms.toLocaleString()} selected lexical forms retained.`);
    });
    state.lexicons = lexicons;

    const coverageEligible = state.selectedNodes.filter(node => Object.keys(lexicons[node.key] || {}).length >= MIN_ATTESTED_ITEMS);
    state.population.coverageExcluded = state.selectedNodes.length - coverageEligible.length;
    state.population.eligible = coverageEligible.length;
    state.selectedNodes = coverageEligible;
    updatePopulationStatus();

    if (coverageEligible.length < 2) throw new Error('Too few languages meet the minimum lexical-coverage requirement.');

    const pairCount = estimatePairComparisons(coverageEligible.length);
    setProgress(58, `Computing exact pairwise LDND for ${coverageEligible.length.toLocaleString()} eligible languages (${formatPairCount(pairCount)} pairs)…`);

    if (state.simWorker) state.simWorker.terminate();
    state.simWorker = makeSimilarityWorker();

    await new Promise((resolve, reject) => {
      state.simWorker.onmessage = event => {
        const message = event.data;
        if (message.type === 'progress') {
          setProgress(58 + 39 * (message.done / message.total), `Computing lexical distances… ${message.done.toLocaleString()} / ${message.total.toLocaleString()} language pairs.`);
        } else if (message.type === 'done') {
          state.pairs = message.pairs;
          resolve();
        }
      };
      state.simWorker.onerror = reject;
      state.simWorker.postMessage({
        nodes: coverageEligible.map(node => ({ key: node.key })),
        lex: lexicons,
        maxPoolK: MAX_LIVE_PAIR_POOL_K
      });
    });

    const comparedKeys = new Set(state.pairs.flatMap(pair => [pair.a, pair.b]));
    const comparisonEligible = state.selectedNodes.filter(node => comparedKeys.has(node.key));
    state.population.comparisonExcluded = state.selectedNodes.length - comparisonEligible.length;
    state.selectedNodes = comparisonEligible;
    state.population.visible = comparisonEligible.length;
    state.population.eligible = comparisonEligible.length;

    if (comparisonEligible.length < 2) throw new Error('No usable pairwise lexical comparisons were produced for the selected population.');

    setProgress(99, 'Constructing the sparse lexical similarity graph and network-science analysis…');
    state.analysisMode = 'Live pairwise LDND; exact lexical comparisons; sparse top-neighbor pair pool';
    state.ranking.resetViewport = true;
    rebuildEdges(true);
    setProgress(100, 'Lexical network ready. Communities, centralities, clustering, layouts, paths, and ranking navigation are available.');
    updateBuildAvailability();
    el.relayoutBtn.disabled = false;
  } catch (error) {
    console.error(error);
    el.loadNotice.className = 'notice bad';
    el.loadNotice.textContent = `Build failed: ${error.message}`;
    setProgress(0, 'Build stopped.');
    showRankingBuildState('Ranking unavailable because the lexical build stopped.');
    updateBuildAvailability();
    updatePopulationStatus();
  }
}

async function buildPrecomputedLexicalNetwork(selectedNodes) {
  initializeBuildState(selectedNodes);
  state.lexicons = null;

  if (!state.precomputed.loaded || !state.precomputed.pairs.length) {
    el.loadNotice.className = 'notice bad';
    el.loadNotice.innerHTML = 'Global Precomputed Network mode requires a sparse lexical edge CSV. Open <b>Data inputs & manual fallback</b> and load a precomputed edge file, or switch to Live Pairwise Analysis.';
    setProgress(0, 'Precomputed edge dataset not loaded.');
    updateBuildAvailability();
    return;
  }

  try {
    setProgress(18, `Filtering ${state.precomputed.pairs.length.toLocaleString()} precomputed lexical pairs to the selected language population…`);
    const selectedKeys = new Set(selectedNodes.map(node => node.key));
    const pairs = state.precomputed.pairs.filter(pair => selectedKeys.has(pair.a) && selectedKeys.has(pair.b));

    const comparedKeys = new Set(pairs.flatMap(pair => [pair.a, pair.b]));
    const comparisonEligible = state.selectedNodes.filter(node => comparedKeys.has(node.key));
    state.population.coverageExcluded = 0;
    state.population.comparisonExcluded = state.selectedNodes.length - comparisonEligible.length;
    state.population.eligible = comparisonEligible.length;
    state.population.visible = comparisonEligible.length;
    state.selectedNodes = comparisonEligible;
    state.pairs = pairs;

    if (comparisonEligible.length < 2) throw new Error('The loaded precomputed edge dataset contains fewer than two comparable languages for this selection.');

    setProgress(76, 'Constructing the thresholded global lexical network…');
    state.analysisMode = `Precomputed sparse lexical network (${state.precomputed.source})`;
    state.ranking.resetViewport = true;
    rebuildEdges(true);
    setProgress(100, 'Precomputed lexical network ready. Thresholding and network analysis are interactive.');
    updateBuildAvailability();
    el.relayoutBtn.disabled = false;
  } catch (error) {
    console.error(error);
    el.loadNotice.className = 'notice bad';
    el.loadNotice.textContent = `Build failed: ${error.message}`;
    setProgress(0, 'Build stopped.');
    showRankingBuildState('Ranking unavailable because the lexical build stopped.');
    updateBuildAvailability();
    updatePopulationStatus();
  }
}

async function tryLoadBundledPrecomputed() {
  try {
    const response = await fetch(BUNDLED_PRECOMPUTED_URL, { cache: 'no-store' });
    if (!response.ok) return;
    const text = await response.text();
    const rows = parseCSV(text);
    if (!rows.length) return;
    loadPrecomputedRows(rows, 'bundled assets/data/precomputed_edges.csv');
  } catch {
    // A bundled precomputed dataset is optional. Manual import remains available.
  }
}

function parsePrecomputedPairObject(row) {
  const sourceRaw = row.Source ?? row.source ?? row.SOURCE ?? row.a ?? row.A;
  const targetRaw = row.Target ?? row.target ?? row.TARGET ?? row.b ?? row.B;
  const source = resolveNodeKey(sourceRaw);
  const target = resolveNodeKey(targetRaw);
  if (!source || !target || source === target) return null;

  const similarityRaw = row.Similarity ?? row.similarity ?? row.similarity_1_minus_ldnd ?? row['1-LDND'];
  const ldndRaw = row.LDND ?? row.ldnd;
  let similarity = Number(similarityRaw);
  let ldnd = Number(ldndRaw);
  if (!Number.isFinite(similarity) && Number.isFinite(ldnd)) similarity = 1 - ldnd;
  if (!Number.isFinite(ldnd) && Number.isFinite(similarity)) ldnd = 1 - similarity;
  if (!Number.isFinite(similarity)) return null;

  const sharedRaw = row.Shared_Concepts ?? row.shared_concepts ?? row.sharedCount ?? row.Comparable_Items ?? row.comparable_items;
  const sharedCount = sharedRaw === undefined || sharedRaw === '' ? null : Number(sharedRaw);

  return {
    a: source,
    b: target,
    similarity,
    ldnd: Number.isFinite(ldnd) ? ldnd : 1 - similarity,
    sharedCount: Number.isFinite(sharedCount) ? sharedCount : null,
    dsame: Number(row.dsame ?? row.DSame ?? NaN),
    ddiff: Number(row.ddiff ?? row.DDiff ?? NaN)
  };
}

function loadPrecomputedRows(rows, sourceName) {
  const deduplicated = new Map();
  let hasSharedCount = false;

  for (const row of rows) {
    const pair = parsePrecomputedPairObject(row);
    if (!pair) continue;
    if (pair.sharedCount != null) hasSharedCount = true;
    const pairId = pair.a < pair.b ? `${pair.a}|${pair.b}` : `${pair.b}|${pair.a}`;
    const oldPair = deduplicated.get(pairId);
    if (!oldPair || pair.similarity > oldPair.similarity) deduplicated.set(pairId, pair);
  }

  const pairs = [...deduplicated.values()];
  if (!pairs.length) throw new Error('No valid lexical edge rows could be matched to the loaded language catalogue.');

  state.precomputed = {
    loaded: true,
    pairs,
    nodeKeys: new Set(pairs.flatMap(pair => [pair.a, pair.b])),
    source: sourceName,
    hasSharedCount
  };

  el.precomputedStatus.textContent = `${pairs.length.toLocaleString()} precomputed lexical pairs loaded from ${sourceName}. ${state.precomputed.nodeKeys.size.toLocaleString()} catalogue languages are represented.${hasSharedCount ? ' Comparable-item counts are available as edge metadata.' : ' Comparable-item counts are not present.'} Precomputed imports are expected to have been generated under the 28-attested-item coverage treatment.`;
  syncPrecomputedModeAvailability();
  updateComputationModeStatus();
  refreshSelectionPreview();
}

async function loadPrecomputedFile() {
  const file = el.precomputedEdgesFile.files[0];
  if (!file) {
    el.precomputedStatus.textContent = 'Choose a precomputed lexical edges CSV first.';
    return;
  }
  if (!state.catalogReady) {
    el.precomputedStatus.textContent = 'Load the ASJP/Glottolog catalogue before importing precomputed edges.';
    return;
  }

  try {
    setProgress(5, `Reading ${file.name}…`);
    const deduplicated = new Map();
    let processedRows = 0;
    let matchedRows = 0;
    let hasSharedCount = false;

    await streamCSVFile(file, (row, header) => {
      processedRows++;
      const object = Object.fromEntries(header.map((name, index) => [name, row[index] ?? '']));
      const pair = parsePrecomputedPairObject(object);
      if (!pair) return;
      matchedRows++;
      if (pair.sharedCount != null) hasSharedCount = true;
      const pairId = pair.a < pair.b ? `${pair.a}|${pair.b}` : `${pair.b}|${pair.a}`;
      const oldPair = deduplicated.get(pairId);
      if (!oldPair || pair.similarity > oldPair.similarity) deduplicated.set(pairId, pair);
    }, progress => {
      setProgress(Math.min(92, 5 + progress * 87), `Reading precomputed edges… ${processedRows.toLocaleString()} rows, ${matchedRows.toLocaleString()} matched.`);
    });

    const pairs = [...deduplicated.values()];
    if (!pairs.length) throw new Error('No valid lexical edge rows could be matched to the current catalogue.');

    state.precomputed = {
      loaded: true,
      pairs,
      nodeKeys: new Set(pairs.flatMap(pair => [pair.a, pair.b])),
      source: file.name,
      hasSharedCount
    };
    el.precomputedStatus.textContent = `${pairs.length.toLocaleString()} precomputed lexical pairs loaded from ${file.name}. ${state.precomputed.nodeKeys.size.toLocaleString()} catalogue languages are represented.${hasSharedCount ? ' Comparable-item counts are available as edge metadata.' : ' Comparable-item counts are absent.'} Precomputed imports are expected to satisfy the 28-attested-item coverage treatment.`;
    setProgress(100, 'Precomputed lexical edge dataset ready.');
    syncPrecomputedModeAvailability();
    el.computationMode.value = 'precomputed';
    updateComputationModeStatus();
    refreshSelectionPreview();
    el.loadNotice.className = 'notice good';
    el.loadNotice.innerHTML = `Loaded <b>${pairs.length.toLocaleString()}</b> precomputed lexical edges. Global Precomputed Network mode is now enabled and selected.`;
  } catch (error) {
    console.error(error);
    el.precomputedStatus.textContent = `Precomputed import failed: ${error.message}`;
    setProgress(0, 'Precomputed import stopped.');
  }
}
