function syncPrecomputedModeAvailability() {
  if (!el.precomputedModeOption) return;
  const ready = state.precomputed.loaded && state.precomputed.pairs.length > 0;
  el.precomputedModeOption.disabled = !ready;
  el.precomputedModeOption.textContent = ready
    ? `Global precomputed network — ${state.precomputed.pairs.length.toLocaleString()} edges loaded`
    : 'Global precomputed network — load edge CSV first';

  // Browser form-state restoration can preserve an old select value after refresh.
  // Never allow the app to start in an unavailable computation mode.
  if (!ready && el.computationMode.value === 'precomputed') {
    el.computationMode.value = 'live';
  }
}

function updateComputationModeStatus() {
  syncPrecomputedModeAvailability();
  if (el.computationMode.value === 'precomputed' && state.precomputed.loaded) {
    el.computationStatus.innerHTML = `<b>Global Precomputed Network:</b> ${state.precomputed.pairs.length.toLocaleString()} lexical pairs loaded from ${escapeHtml(state.precomputed.source)}. Thresholding and nearest-neighbor filtering are interactive.`;
  } else {
    el.computationStatus.innerHTML = '<b>Live Pairwise Analysis:</b> exact LDND comparisons are calculated from ASJP wordlists for the requested language population. Large populations trigger an explicit workload warning.';
  }
}

function renderCountrySelectionList() {
  if (!state.catalogReady) return;
  const query = el.countrySearch.value.trim().toLowerCase();
  const counts = new Map();
  for (const node of state.nodesCatalog) {
    for (const code of node.countries || []) counts.set(code, (counts.get(code) || 0) + 1);
  }

  const matches = [...counts.keys()]
    .filter(code => !query || [countryName(code), code].join(' ').toLowerCase().includes(query))
    .sort((a, b) => countryName(a).localeCompare(countryName(b)));

  state.countryVisibleCodes = matches;
  el.countrySelectedCount.textContent = state.countrySelection.size
    ? `${state.countrySelection.size.toLocaleString()} selected`
    : '0 selected · country required';
  el.countryVisibleCount.textContent = `${matches.length.toLocaleString()} shown of ${counts.size.toLocaleString()} countries`;

  el.countrySelectionList.innerHTML = matches.length
    ? matches.map(code => `
        <label class="countrySelectionRow">
          <input type="checkbox" data-country-code="${escapeHtml(code)}" ${state.countrySelection.has(code) ? 'checked' : ''}>
          <span><b>${escapeHtml(countryName(code))}</b><span class="countryCode">${escapeHtml(code)}</span><div class="countrySelectionMeta">${formatInteger(counts.get(code) || 0)} catalogue languages associated</div></span>
        </label>`).join('')
    : '<div class="small" style="padding:10px">No countries match the current country search.</div>';
}

function selectedCountrySummary() {
  if (!state.countrySelection.size) return 'no country selected';
  const names = [...state.countrySelection].map(countryName).sort();
  if (names.length <= 4) return names.join(', ');
  return `${names.slice(0, 4).join(', ')} + ${names.length - 4} more`;
}

function refreshSelectionModeVisibility() {
  const mode = el.selectionMode.value;
  el.customCountWrap.style.display = mode === 'custom' ? 'block' : 'none';
  el.manualSelectionWrap.style.display = mode === 'manual' ? 'block' : 'none';
  if (mode === 'manual') renderManualLanguageList();
}

function updateBuildAvailability() {
  const countryReady = state.countrySelection.size > 0;
  el.buildBtn.disabled = !state.catalogReady || !countryReady;
}

function refreshSelectionPreview() {
  if (!state.catalogReady) return;
  const countryUniverse = getCountryUniverse();
  state.filteredUniverse = getFilteredUniverse();
  const selected = selectPopulationNodes();
  state.previewSelection = selected;

  state.population.available = state.nodesCatalog.length;
  state.population.matches = countryUniverse.length;
  state.population.selected = selected.length;
  updatePopulationStatus();
  updateBuildAvailability();
  populateFocusCountry();
  renderCountryRingLegend();

  if (!state.countrySelection.size) {
    el.selectionPreview.className = 'notice bad selectionPreview countryRequired';
    el.selectionPreview.innerHTML = '<b>Country selection required.</b> Select at least one country to begin the analysis. The network will not build without an explicit country population.';
    return;
  }

  el.selectionPreview.className = 'notice good selectionPreview';
  const mode = el.selectionMode.value;
  let description;
  if (mode === 'all') {
    description = `<b>${selected.length.toLocaleString()} languages selected.</b> All languages associated with ${escapeHtml(selectedCountrySummary())} are requested. Additional family, macroarea, and catalogue-search filters are not applied in this mode.`;
  } else if (mode === 'filtered') {
    description = `<b>${selected.length.toLocaleString()} languages selected.</b> All languages from ${escapeHtml(selectedCountrySummary())} that also match the family, macroarea, and catalogue-search filters will be used.`;
  } else if (mode === 'custom') {
    const requested = Math.max(0, Number(el.customCount.value || 0));
    description = `<b>${selected.length.toLocaleString()} languages selected from ${state.filteredUniverse.length.toLocaleString()} matching selected-country entries.</b> Requested: ${requested.toLocaleString()}. The selection is family-stratified.`;
  } else if (mode === 'manual') {
    description = `<b>${selected.length.toLocaleString()} manually selected languages are active within ${escapeHtml(selectedCountrySummary())}.</b> ${state.manualSelection.size.toLocaleString()} language keys are stored in the manual selection set.`;
  } else {
    description = `<b>${selected.length.toLocaleString()} languages selected automatically from ${state.filteredUniverse.length.toLocaleString()} matching selected-country entries.</b> The exact count is reported rather than hidden.`;
  }

  const pairCount = estimatePairComparisons(selected.length);
  const workText = el.computationMode.value === 'live'
    ? ` Fixed lexical coverage requirement: ${MIN_ATTESTED_ITEMS} attested non-loan items per language. Estimated live workload: ${formatPairCount(pairCount)} language pairs.`
    : state.precomputed.loaded
      ? ` Precomputed coverage currently represents ${state.precomputed.nodeKeys.size.toLocaleString()} catalogue languages; imported edges are expected to satisfy the ${MIN_ATTESTED_ITEMS}-item coverage treatment.`
      : ' A precomputed edge dataset must be loaded before building in precomputed mode.';

  el.selectionPreview.innerHTML = description + workText;
  if (mode === 'manual') renderManualLanguageList();
}

function renderManualLanguageList() {
  if (!state.catalogReady || el.selectionMode.value !== 'manual') return;
  const query = el.manualSearch.value.trim().toLowerCase();
  const matches = getFilteredUniverse().filter(node => {
    if (!query) return true;
    return [node.name, node.iso3, node.glottocode, node.family, countryText(node.countries)]
      .join(' ').toLowerCase().includes(query);
  });

  const visible = matches.slice(0, 300);
  state.manualVisibleKeys = visible.map(node => node.key);
  el.manualSelectedCount.textContent = `${state.manualSelection.size.toLocaleString()} selected`;
  el.manualVisibleCount.textContent = `${visible.length.toLocaleString()} shown of ${matches.length.toLocaleString()} matches`;

  el.manualLanguageList.innerHTML = visible.length
    ? visible.map(node => `
        <label class="manualLanguageRow">
          <input type="checkbox" data-manual-key="${escapeHtml(node.key)}" ${state.manualSelection.has(node.key) ? 'checked' : ''}>
          <span><b>${escapeHtml(node.name)}</b><div class="manualLanguageMeta">${escapeHtml(countryText(node.countries))} · ${escapeHtml(node.family)} · ${escapeHtml(node.iso3 || node.glottocode || node.key)}</div></span>
        </label>`).join('')
    : '<div class="small" style="padding:10px">No languages match the current manual-selector search and filters.</div>';
}

function updatePopulationStatus() {
  const population = state.population;
  el.popAvailable.textContent = formatInteger(population.available);
  el.popMatches.textContent = formatInteger(population.matches);
  el.popSelected.textContent = formatInteger(population.selected);
  el.popEligible.textContent = formatInteger(population.eligible);
  el.popCoverageExcluded.textContent = formatInteger(population.coverageExcluded);
  el.popComparisonExcluded.textContent = formatInteger(population.comparisonExcluded);
  el.popVisible.textContent = formatInteger(population.visible);
  el.popEdges.textContent = formatInteger(population.edges);

  if (!state.selectedNodes.length) {
    el.analysisTransparency.textContent = 'No analysis built yet. Exclusions will be reported explicitly after lexical coverage and comparison checks.';
    return;
  }

  const coverageRule = el.computationMode.value === 'precomputed'
    ? `Coverage treatment: imported precomputed edges are expected to satisfy the fixed ${MIN_ATTESTED_ITEMS}-attested-item rule.`
    : `Coverage treatment: fixed minimum of ${MIN_ATTESTED_ITEMS} attested non-loan items per language.`;

  el.analysisTransparency.innerHTML = `<b>Computation:</b> ${escapeHtml(state.analysisMode)}. <b>Similarity threshold:</b> ${Number(el.simThreshold.value).toFixed(2)}. <b>Nearest neighbors:</b> ${el.nearestK.value}. ${escapeHtml(coverageRule)} Exclusions are not silent.`;
}

function populateFocusCountry() {
  if (!el.focusCountry) return;
  const current = el.focusCountry.value;
  const represented = state.selectedNodes.length
    ? uniq(state.selectedNodes.flatMap(node => (node.countries || []).filter(code => state.countrySelection.has(code))))
    : [...state.countrySelection];
  represented.sort((a, b) => countryName(a).localeCompare(countryName(b)));
  el.focusCountry.innerHTML = '<option value="all">All selected countries</option>';
  for (const code of represented) {
    const option = document.createElement('option');
    option.value = code;
    option.textContent = countryName(code);
    el.focusCountry.appendChild(option);
  }
  if ([...el.focusCountry.options].some(option => option.value === current)) el.focusCountry.value = current;
}

function renderCountryRingLegend() {
  if (!el.countryRingLegend) return;
  const represented = state.selectedNodes.length
    ? uniq(state.selectedNodes.flatMap(node => (node.countries || []).filter(code => state.countrySelection.has(code))))
    : [...state.countrySelection];
  represented.sort((a, b) => countryName(a).localeCompare(countryName(b)));
  if (!represented.length) {
    el.countryRingLegend.innerHTML = '<div class="tiny">Select at least one country to display country-ring colors.</div>';
    return;
  }
  el.countryRingLegend.innerHTML = represented.map(code => `
    <div class="countryLegendItem"><span class="countryLegendSwatch" style="--legend-color:${state.countryColors.get(code) || '#888'}"></span><span>${escapeHtml(countryName(code))}</span></div>
  `).join('');
}

function populateCommunityFocus() {
  const current = el.communityFocus.value;
  el.communityFocus.innerHTML = '<option value="all">All communities</option>';
  const counts = new Map();
  for (const community of state.communities.values()) counts.set(community, (counts.get(community) || 0) + 1);

  [...counts.entries()]
    .sort((a, b) => Number(a[0]) - Number(b[0]))
    .forEach(([community, count]) => {
      const option = document.createElement('option');
      option.value = String(community);
      option.textContent = `Community ${community} (${count})`;
      el.communityFocus.appendChild(option);
    });

  if ([...el.communityFocus.options].some(option => option.value === current)) el.communityFocus.value = current;
}

function populatePathSelectors() {
  const nodes = state.selectedNodes.slice().sort((a, b) => a.name.localeCompare(b.name));
  for (const select of [el.pathSource, el.pathTarget]) {
    const current = select.value;
    select.innerHTML = nodes.map(node => `<option value="${escapeHtml(node.key)}">${escapeHtml(node.name)}</option>`).join('');
    if (nodes.some(node => node.key === current)) select.value = current;
  }
  if (nodes.length > 1 && el.pathTarget.value === el.pathSource.value) el.pathTarget.selectedIndex = 1;
}

function rebuildEdges(doLayout = false) {
  const threshold = Number(el.simThreshold.value);
  const nearestK = Number(el.nearestK.value);
  const candidates = new Map(state.selectedNodes.map(node => [node.key, []]));

  for (const pair of state.pairs) {
    if (pair.similarity < threshold) continue;
    candidates.get(pair.a)?.push(pair);
    candidates.get(pair.b)?.push(pair);
  }

  const retained = new Map();
  for (const pairs of candidates.values()) {
    pairs.sort((a, b) => b.similarity - a.similarity);
    for (const pair of pairs.slice(0, nearestK)) {
      const pairId = pair.a < pair.b ? `${pair.a}|${pair.b}` : `${pair.b}|${pair.a}`;
      retained.set(pairId, pair);
    }
  }

  state.edges = [...retained.values()];
  state.population.visible = state.selectedNodes.length;
  state.population.edges = state.edges.length;

  computeMetrics();
  updateStats();
  updatePopulationStatus();
  renderRanking();
  renderSelection();

  if (doLayout || !state.selectedNodes.some(node => Number.isFinite(node.x) && node.x !== 0)) {
    applyLayout();
  } else {
    if (el.layoutMode.value === 'force') startSimulation();
    draw();
  }
  window.ProofLabWorkspaceBridge?.publishSnapshotSoon(120);
}

function updateStats() {
  const summary = state.summary;
  el.statNodes.textContent = state.selectedNodes.length.toLocaleString();
  el.statEdges.textContent = state.edges.length.toLocaleString();
  el.statCommunities.textContent = state.communityCount.toLocaleString();
  el.statModularity.textContent = state.edges.length ? state.modularity.toFixed(3) : '—';
  el.statComponents.textContent = (summary.components || 0).toLocaleString();
  el.statIsolates.textContent = (summary.isolates || 0).toLocaleString();
  el.statDensity.textContent = Number.isFinite(summary.density) ? summary.density.toFixed(4) : '—';
  el.statAvgDegree.textContent = Number.isFinite(summary.avgDegree) ? summary.avgDegree.toFixed(2) : '—';
  el.statAvgStrength.textContent = Number.isFinite(summary.avgStrength) ? summary.avgStrength.toFixed(3) : '—';
  el.statClustering.textContent = Number.isFinite(summary.avgClustering) ? summary.avgClustering.toFixed(3) : '—';
  el.statTransitivity.textContent = Number.isFinite(summary.transitivity) ? summary.transitivity.toFixed(3) : '—';
  el.statSimilarity.textContent = state.edges.length ? summary.avgSimilarity.toFixed(3) : '—';
  el.statDiameter.textContent = summary.diameter == null ? '—' : summary.diameter.toFixed(3);
  el.statPathLength.textContent = summary.avgPath == null ? '—' : summary.avgPath.toFixed(3);
  el.statLargestComponent.textContent = (summary.largest || 0).toLocaleString();
  el.canvasStatusText.textContent = `${state.selectedNodes.length.toLocaleString()} languages · ${state.edges.length.toLocaleString()} lexical edges · ${state.communityCount.toLocaleString()} communities · threshold ${Number(el.simThreshold.value).toFixed(2)} · k=${el.nearestK.value} · country rings on`;
  populateFocusCountry();
  renderCountryRingLegend();
}

function createRankingRows() {
  const strengthOrder = state.selectedNodes
    .map(node => ({ node, metric: state.metrics.get(node.key) || {} }))
    .sort((a, b) => (b.metric.strength || 0) - (a.metric.strength || 0) || (b.metric.betweenness || 0) - (a.metric.betweenness || 0) || a.node.name.localeCompare(b.node.name));
  const rankByKey = new Map(strengthOrder.map((row, index) => [row.node.key, index + 1]));

  return state.selectedNodes.map(node => {
    const metric = state.metrics.get(node.key) || {};
    return {
      key: node.key,
      node,
      rank: rankByKey.get(node.key),
      language: node.name,
      country: countryText(node.countries),
      community: state.communities.get(node.key) || 0,
      degree: metric.degree || 0,
      strength: metric.strength || 0,
      betweenness: metric.betweenness || 0,
      closeness: metric.closeness || 0,
      eigenvector: metric.eigenvector || 0,
      clustering: metric.clustering || 0,
      family: node.family,
      iso3: node.iso3,
      glottocode: node.glottocode
    };
  });
}

function rankingSortValue(row, key) {
  return row[key];
}

function compareRankingRows(a, b) {
  const key = state.ranking.sortKey;
  const direction = state.ranking.sortDir === 'asc' ? 1 : -1;
  const valueA = rankingSortValue(a, key);
  const valueB = rankingSortValue(b, key);

  let comparison;
  if (typeof valueA === 'number' && typeof valueB === 'number') comparison = valueA - valueB;
  else comparison = String(valueA ?? '').localeCompare(String(valueB ?? ''), undefined, { sensitivity: 'base' });

  if (comparison === 0) comparison = a.language.localeCompare(b.language);
  return comparison * direction;
}

function getFilteredRankingRows() {
  const query = state.ranking.search.trim().toLowerCase();
  const rows = createRankingRows().filter(row => {
    if (!query) return true;
    return [row.language, row.country, row.community, row.family, row.iso3, row.glottocode]
      .join(' ').toLowerCase().includes(query);
  });
  rows.sort(compareRankingRows);
  return rows;
}

function updateRankingSortMarks() {
  document.querySelectorAll('.rankingTable th[data-sort]').forEach(header => {
    const marker = header.querySelector('.sortMark');
    if (!marker) return;
    marker.textContent = header.dataset.sort === state.ranking.sortKey
      ? (state.ranking.sortDir === 'asc' ? '▲' : '▼')
      : '↕';
  });
}

function updateRankingSelectionHighlight() {
  if (!el.rankingBody) return;
  el.rankingBody.querySelectorAll('tr[data-key]').forEach(row => {
    row.classList.toggle('isSelected', Boolean(state.selected?.key && row.dataset.key === state.selected.key));
  });
}

function resetRankingForNewGraph() {
  state.ranking.search = '';
  state.ranking.page = 1;
  state.ranking.resetViewport = true;
  el.rankingSearch.value = '';
  if (el.rankingTableWrap) {
    el.rankingTableWrap.scrollTop = 0;
    el.rankingTableWrap.scrollLeft = 0;
  }
}

function showRankingBuildState(message = 'Building lexical network…') {
  el.rankingBody.innerHTML = `<tr class="rankingStateRow"><td colspan="10">${escapeHtml(message)}</td></tr>`;
  el.rankingStatus.textContent = message;
  el.rankingPageLabel.textContent = 'Page 1 of 1';
  el.rankingPrevBtn.disabled = true;
  el.rankingNextBtn.disabled = true;
  if (el.rankingTableWrap) {
    el.rankingTableWrap.scrollTop = 0;
    el.rankingTableWrap.scrollLeft = 0;
  }
}

function renderRanking() {
  const rows = getFilteredRankingRows();
  state.ranking.filteredRows = rows;
  const pageSize = state.ranking.pageSize === 'all' ? Math.max(1, rows.length) : Number(state.ranking.pageSize);
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
  state.ranking.page = Math.max(1, Math.min(pageCount, state.ranking.page));
  const startIndex = (state.ranking.page - 1) * pageSize;
  const visibleRows = rows.slice(startIndex, startIndex + pageSize);

  const fragment = document.createDocumentFragment();
  if (!visibleRows.length) {
    const emptyRow = document.createElement('tr');
    emptyRow.className = 'rankingStateRow';
    const emptyCell = document.createElement('td');
    emptyCell.colSpan = 10;
    emptyCell.textContent = state.ranking.search ? `No languages match “${state.ranking.search}”.` : 'No ranking available.';
    emptyRow.appendChild(emptyCell);
    fragment.appendChild(emptyRow);
  } else {
    for (const row of visibleRows) {
      const tr = document.createElement('tr');
      tr.dataset.key = row.key;
      if (state.selected?.key === row.key) tr.classList.add('isSelected');
      const values = [
        [row.rank, 'stickyRank', ''],
        [row.language, 'stickyLanguage', row.language],
        [row.country, '', ''],
        [row.community || '—', '', ''],
        [row.degree, '', ''],
        [row.strength.toFixed(3), '', ''],
        [row.betweenness.toFixed(5), '', ''],
        [row.closeness.toFixed(5), '', ''],
        [row.eigenvector.toFixed(5), '', ''],
        [row.clustering.toFixed(3), '', '']
      ];
      for (const [value, className, title] of values) {
        const td = document.createElement('td');
        if (className) td.className = className;
        if (title) td.title = title;
        td.textContent = String(value);
        tr.appendChild(td);
      }
      tr.addEventListener('click', () => selectNode(row.key, true));
      fragment.appendChild(tr);
    }
  }
  el.rankingBody.replaceChildren(fragment);

  if (!rows.length) {
    el.rankingStatus.textContent = state.ranking.search ? `0 languages match “${state.ranking.search}”.` : 'No ranking available.';
  } else {
    const endIndex = Math.min(rows.length, startIndex + visibleRows.length);
    el.rankingStatus.textContent = `Showing ${(startIndex + 1).toLocaleString()}–${endIndex.toLocaleString()} of ${rows.length.toLocaleString()} matching languages${state.ranking.search ? ` for “${state.ranking.search}”` : ''}.`;
  }

  el.rankingPageLabel.textContent = `Page ${state.ranking.page.toLocaleString()} of ${pageCount.toLocaleString()}`;
  el.rankingPrevBtn.disabled = state.ranking.page <= 1;
  el.rankingNextBtn.disabled = state.ranking.page >= pageCount;
  updateRankingSortMarks();

  if (state.ranking.resetViewport && el.rankingTableWrap) {
    state.ranking.resetViewport = false;
    requestAnimationFrame(() => {
      el.rankingTableWrap.scrollTop = 0;
      el.rankingTableWrap.scrollLeft = 0;
    });
  }
}

function exportFilteredRanking() {
  const rows = getFilteredRankingRows();
  const lines = [[
    'rank','language','country','community','degree','strength','betweenness','closeness','eigenvector','clustering','family','iso639p3','glottocode'
  ].join(',')];

  for (const row of rows) {
    lines.push([
      row.rank,row.language,row.country,row.community,row.degree,row.strength.toFixed(6),row.betweenness.toFixed(8),
      row.closeness.toFixed(8),row.eigenvector.toFixed(8),row.clustering.toFixed(6),row.family,row.iso3,row.glottocode
    ].map(csvEscape).join(','));
  }
  downloadText('world_lexical_language_ranking_phase_c.csv', lines.join('\n'));
}

function renderSelection() {
  if (!state.selected) {
    el.selectionBox.innerHTML = '<b>No language selected</b><div class="small" style="margin-top:6px">Click a language node or a ranking-table row to see country information, structural measures, and lexical neighbors.</div>';
    return;
  }

  const node = state.selected;
  const metric = state.metrics.get(node.key) || {
    degree: 0, strength: 0, neighbors: [], betweenness: 0, closeness: 0,
    eigenvector: 0, clustering: 0, weightedClustering: 0
  };
  const neighbors = metric.neighbors.slice().sort((a, b) => b.w - a.w).slice(0, 10).map(neighbor => ({
    node: state.nodeByKey.get(neighbor.key) || state.selectedNodes.find(candidate => candidate.key === neighbor.key),
    weight: neighbor.w
  }));
  const conceptText = state.lexicons ? Object.keys(state.lexicons[node.key] || {}).length.toLocaleString() : 'Precomputed edge mode';

  el.selectionBox.innerHTML = `
    <b style="font-size:1.05rem">${escapeHtml(node.name)}</b>
    <div class="kv">
      <div>Countries</div><div>${escapeHtml(countryText(node.countries))}</div>
      <div>Family metadata</div><div>${escapeHtml(node.family)}</div>
      <div>Macroarea</div><div>${escapeHtml(node.macroarea)}</div>
      <div>ISO 639-3</div><div>${escapeHtml(node.iso3 || '—')}</div>
      <div>Glottocode</div><div>${escapeHtml(node.glottocode || '—')}</div>
      <div>Community</div><div>${state.communities.get(node.key) || '—'}</div>
      <div>Degree</div><div>${metric.degree}</div>
      <div>Weighted strength</div><div>${metric.strength.toFixed(4)}</div>
      <div>Betweenness</div><div>${metric.betweenness.toFixed(5)}</div>
      <div>Closeness</div><div>${metric.closeness.toFixed(5)}</div>
      <div>Eigenvector</div><div>${metric.eigenvector.toFixed(5)}</div>
      <div>Clustering</div><div>${metric.clustering.toFixed(4)}</div>
      <div>Weighted clustering</div><div>${metric.weightedClustering.toFixed(4)}</div>
      <div>Lexical concepts</div><div>${conceptText}</div>
    </div>
    <details class="neighborDetails">
      <summary><span>Strongest lexical neighbors</span><span class="tiny">${neighbors.length.toLocaleString()} shown</span></summary>
      <div class="neighborList">${neighbors.length
        ? neighbors.map(neighbor => `<div class="neighbor"><span>${escapeHtml(neighbor.node?.name || neighbor.key)} · ${escapeHtml(countryText(neighbor.node?.countries || []))}</span><b>${neighbor.weight.toFixed(3)}</b></div>`).join('')
        : '<div class="small">No edges survive the current threshold.</div>'}
      </div>
    </details>`;
}

function selectNode(key, navigate = false) {
  state.selected = state.selectedNodes.find(node => node.key === key) || null;
  renderSelection();
  updateRankingSelectionHighlight();
  if (navigate && state.selected) centerOnNode(state.selected);
  else draw();
  window.ProofLabWorkspaceBridge?.publishSelection(state.selected?.key || null);
}

function metricValue(node, mode) {
  const metric = state.metrics.get(node.key) || {};
  if (mode === 'degree') return metric.degree || 0;
  if (mode === 'strength') return metric.strength || 0;
  if (mode === 'betweenness') return metric.betweenness || 0;
  if (mode === 'closeness') return metric.closeness || 0;
  if (mode === 'eigenvector') return metric.eigenvector || 0;
  if (mode === 'clustering') return metric.clustering || 0;
  return 0;
}

function updateMetricRanges() {
  state.metricRanges.clear();
  for (const mode of ['degree','strength','betweenness','closeness','eigenvector','clustering']) {
    let minimum = Infinity;
    let maximum = -Infinity;
    for (const node of state.selectedNodes) {
      const value = metricValue(node, mode);
      minimum = Math.min(minimum, value);
      maximum = Math.max(maximum, value);
    }
    state.metricRanges.set(mode, { minimum: Number.isFinite(minimum) ? minimum : 0, maximum: Number.isFinite(maximum) ? maximum : 0 });
  }
}

function normalizeMetric(mode, node) {
  const range = state.metricRanges.get(mode) || { minimum: 0, maximum: 0 };
  return range.maximum > range.minimum
    ? (metricValue(node, mode) - range.minimum) / (range.maximum - range.minimum)
    : 0.5;
}

function scalarColor(value) {
  const t = Math.max(0, Math.min(1, value));
  const start = [61, 136, 173];
  const end = [233, 120, 24];
  const rgb = start.map((channel, index) => Math.round(channel + (end[index] - channel) * t));
  return `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
}

function nodeColor(node) {
  const mode = el.colorMode.value;
  if (mode === 'community') return state.communityColors.get(state.communities.get(node.key)) || '#888';
  if (mode === 'family') return state.familyColors.get(node.family) || '#888';
  if (mode === 'macroarea') return state.macroColors.get(node.macroarea) || '#888';
  return scalarColor(normalizeMetric(mode, node));
}

function nodeRadius(node) {
  const mode = el.sizeMode.value;
  if (mode === 'uniform') return 7;
  const normalized = normalizeMetric(mode, node);
  return 5 + Math.sqrt(normalized) * 12;
}

function spreadFactor() {
  if (el.layoutJitter.value === 'compact') return 0.72;
  if (el.layoutJitter.value === 'wide') return 1.35;
  return 1;
}
