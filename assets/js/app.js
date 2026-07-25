function findShortestPath() {
  const source = el.pathSource.value;
  const target = el.pathTarget.value;
  if (!source || !target || source === target) {
    el.pathResult.textContent = 'Choose two different visible languages.';
    return;
  }

  const adjacency = buildAdj();
  const { dist, prev } = dijkstra(source, adjacency);
  if (!Number.isFinite(dist.get(target))) {
    state.pathKeys = [];
    el.pathResult.textContent = 'No lexical path connects the selected languages at the current threshold and nearest-neighbor settings.';
    draw();
    return;
  }

  const path = [];
  let current = target;
  while (current != null) {
    path.push(current);
    if (current === source) break;
    current = prev.get(current);
  }
  path.reverse();
  state.pathKeys = path;
  const names = path.map(key => state.selectedNodes.find(node => node.key === key)?.name || key);
  el.pathResult.innerHTML = `<b>Distance: ${dist.get(target).toFixed(4)}</b><br>${names.map(escapeHtml).join(' → ')}`;
  draw();
}

function exportNodes() {
  const lines = [[
    'id','language','iso639p3','glottocode','family_metadata','macroarea','countries','community',
    'degree','strength','betweenness','closeness','eigenvector','clustering','weighted_clustering','computation_mode'
  ].join(',')];

  for (const node of state.selectedNodes) {
    const metric = state.metrics.get(node.key) || {};
    lines.push([
      node.key,node.name,node.iso3,node.glottocode,node.family,node.macroarea,countryText(node.countries),
      state.communities.get(node.key) || '',metric.degree || 0,(metric.strength || 0).toFixed(6),
      (metric.betweenness || 0).toFixed(8),(metric.closeness || 0).toFixed(8),(metric.eigenvector || 0).toFixed(8),
      (metric.clustering || 0).toFixed(6),(metric.weightedClustering || 0).toFixed(6),state.analysisMode
    ].map(csvEscape).join(','));
  }
  downloadText('world_lexical_language_nodes_phase_c.csv', lines.join('\n'));
}

function exportEdges() {
  const lines = [[
    'source','target','source_language','target_language','similarity_1_minus_ldnd','ldnd','shared_concepts',
    'source_community','target_community','computation_mode'
  ].join(',')];

  for (const edge of state.edges) {
    const source = state.nodeByKey.get(edge.a);
    const target = state.nodeByKey.get(edge.b);
    lines.push([
      edge.a,edge.b,source?.name || edge.a,target?.name || edge.b,edge.similarity.toFixed(6),
      edge.ldnd.toFixed(6),edge.sharedCount ?? '',state.communities.get(edge.a) || '',state.communities.get(edge.b) || '',state.analysisMode
    ].map(csvEscape).join(','));
  }
  downloadText('world_lexical_language_edges_phase_c.csv', lines.join('\n'));
}

function refreshPopulationUI() {
  refreshSelectionModeVisibility();
  refreshSelectionPreview();
}

const refreshPopulationUIDebounced = debounce(refreshPopulationUI, 120);
const refreshRankingDebounced = debounce(() => {
  state.ranking.search = el.rankingSearch.value;
  state.ranking.page = 1;
  state.ranking.resetViewport = true;
  renderRanking();
}, 90);
const refreshManualDebounced = debounce(() => renderManualLanguageList(), 90);
const refreshCountrySearchDebounced = debounce(() => renderCountrySelectionList(), 80);

el.canvas.addEventListener('pointerdown', event => {
  const node = findNodeAt(event.clientX, event.clientY);
  state.pointer.down = true;
  state.pointer.lastX = event.clientX;
  state.pointer.lastY = event.clientY;

  if (node) {
    state.pointer.dragNode = node;
    selectNode(node.key);
  } else {
    state.pointer.pan = true;
  }
  el.canvas.setPointerCapture(event.pointerId);
});

el.canvas.addEventListener('pointermove', event => {
  const rectangle = el.canvas.getBoundingClientRect();
  if (state.pointer.down) {
    const deltaX = event.clientX - state.pointer.lastX;
    const deltaY = event.clientY - state.pointer.lastY;
    state.pointer.lastX = event.clientX;
    state.pointer.lastY = event.clientY;

    if (state.pointer.dragNode) {
      state.pointer.dragNode.x += deltaX / state.view.scale;
      state.pointer.dragNode.y += deltaY / state.view.scale;
      state.pointer.dragNode.vx = 0;
      state.pointer.dragNode.vy = 0;
      draw();
    } else if (state.pointer.pan) {
      state.view.tx += deltaX;
      state.view.ty += deltaY;
      draw();
    }
    return;
  }

  const node = findNodeAt(event.clientX, event.clientY);
  state.hovered = node;
  showTooltip(node, event.clientX - rectangle.left, event.clientY - rectangle.top);
  draw();
});

el.canvas.addEventListener('pointerup', event => {
  state.pointer.down = false;
  state.pointer.dragNode = null;
  state.pointer.pan = false;
  try { el.canvas.releasePointerCapture(event.pointerId); } catch { /* no-op */ }
});

el.canvas.addEventListener('pointerleave', () => {
  if (!state.pointer.down) {
    state.hovered = null;
    showTooltip(null);
    draw();
  }
});

el.canvas.addEventListener('wheel', event => {
  event.preventDefault();
  const rectangle = el.canvas.getBoundingClientRect();
  zoomAt(event.deltaY < 0 ? 1.12 : 0.89, event.clientX - rectangle.left, event.clientY - rectangle.top);
}, { passive: false });

el.collapseControlsBtn.addEventListener('click', () => {
  state.controlsCollapsed = !state.controlsCollapsed;
  el.controlsPanel.classList.toggle('collapsed', state.controlsCollapsed);
  el.mainGrid.classList.toggle('controlsCollapsed', state.controlsCollapsed);
  el.collapseControlsBtn.textContent = state.controlsCollapsed ? '▶' : '◀';
  setTimeout(() => {
    resizeCanvas();
    fitView();
  }, 220);
});

el.computationMode.addEventListener('change', () => {
  if (el.computationMode.value === 'precomputed' && !state.precomputed.loaded) {
    el.computationMode.value = 'live';
    el.loadNotice.className = 'notice';
    el.loadNotice.innerHTML = 'Global Precomputed Network becomes available only after a valid sparse lexical edge CSV is loaded. Continuing in <b>Live Pairwise Analysis</b>.';
  }
  updateComputationModeStatus();
  refreshSelectionPreview();
});

el.selectionMode.addEventListener('change', refreshPopulationUI);
el.countrySearch.addEventListener('input', refreshCountrySearchDebounced);

el.countrySelectionList.addEventListener('change', event => {
  const checkbox = event.target.closest('input[data-country-code]');
  if (!checkbox) return;
  const code = checkbox.dataset.countryCode;
  if (checkbox.checked) state.countrySelection.add(code);
  else state.countrySelection.delete(code);
  el.countrySelectedCount.textContent = state.countrySelection.size
    ? `${state.countrySelection.size.toLocaleString()} selected`
    : '0 selected · country required';
  refreshPopulationUI();
});

el.selectAllCountriesBtn.addEventListener('click', () => {
  for (const code of state.countryVisibleCodes) state.countrySelection.add(code);
  renderCountrySelectionList();
  refreshPopulationUI();
});

el.clearCountriesBtn.addEventListener('click', () => {
  state.countrySelection.clear();
  renderCountrySelectionList();
  refreshPopulationUI();
});
el.familyFilter.addEventListener('change', refreshPopulationUI);
el.macroFilter.addEventListener('change', refreshPopulationUI);
el.catalogSearch.addEventListener('input', refreshPopulationUIDebounced);
el.customCount.addEventListener('input', refreshPopulationUIDebounced);
el.manualSearch.addEventListener('input', refreshManualDebounced);

el.manualLanguageList.addEventListener('change', event => {
  const checkbox = event.target.closest('input[data-manual-key]');
  if (!checkbox) return;
  const key = checkbox.dataset.manualKey;
  if (checkbox.checked) state.manualSelection.add(key);
  else state.manualSelection.delete(key);
  el.manualSelectedCount.textContent = `${state.manualSelection.size.toLocaleString()} selected`;
  refreshSelectionPreview();
});

el.selectAllFilteredBtn.addEventListener('click', () => {
  for (const node of getFilteredUniverse()) state.manualSelection.add(node.key);
  renderManualLanguageList();
  refreshSelectionPreview();
});

el.selectVisibleManualBtn.addEventListener('click', () => {
  for (const key of state.manualVisibleKeys) state.manualSelection.add(key);
  renderManualLanguageList();
  refreshSelectionPreview();
});

el.clearManualBtn.addEventListener('click', () => {
  state.manualSelection.clear();
  renderManualLanguageList();
  refreshSelectionPreview();
});


el.simThreshold.addEventListener('input', () => {
  el.simThresholdVal.textContent = Number(el.simThreshold.value).toFixed(2);
  clearTimeout(state.thresholdTimer);
  if (state.pairs.length) state.thresholdTimer = setTimeout(() => rebuildEdges(true), 140);
});

el.nearestK.addEventListener('input', () => {
  el.nearestKVal.textContent = el.nearestK.value;
  clearTimeout(state.thresholdTimer);
  if (state.pairs.length) state.thresholdTimer = setTimeout(() => rebuildEdges(true), 140);
});

el.communityAlgorithm.addEventListener('change', () => {
  if (state.selectedNodes.length) {
    computeMetrics();
    updateStats();
    updatePopulationStatus();
    renderRanking();
    renderSelection();
    applyLayout();
  }
});

el.communityFocus.addEventListener('change', draw);
el.focusCountry.addEventListener('change', draw);
el.colorMode.addEventListener('change', draw);
el.sizeMode.addEventListener('change', draw);
el.layoutMode.addEventListener('change', () => {
  el.ringMetric.disabled = el.layoutMode.value !== 'concentric';
  applyLayout();
});
el.ringMetric.addEventListener('change', () => {
  if (el.layoutMode.value === 'concentric') applyLayout();
});
el.labelMode.addEventListener('change', draw);
el.layoutJitter.addEventListener('change', applyLayout);
el.buildBtn.addEventListener('click', requestBuildLexicalNetwork);
el.relayoutBtn.addEventListener('click', applyLayout);
el.fitBtn.addEventListener('click', fitView);
el.findPathBtn.addEventListener('click', findShortestPath);
el.clearPathBtn.addEventListener('click', () => {
  state.pathKeys = [];
  el.pathResult.textContent = 'Select two visible languages.';
  draw();
});
el.zoomInBtn.addEventListener('click', () => zoomAt(1.2));
el.zoomOutBtn.addEventListener('click', () => zoomAt(0.83));
el.resetZoomBtn.addEventListener('click', () => {
  state.view = { scale: 1, tx: 0, ty: 0 };
  draw();
});
el.exportNodesBtn.addEventListener('click', exportNodes);
el.exportEdgesBtn.addEventListener('click', exportEdges);

el.rankingSearch.addEventListener('input', refreshRankingDebounced);
el.clearRankingSearchBtn.addEventListener('click', () => {
  el.rankingSearch.value = '';
  state.ranking.search = '';
  state.ranking.page = 1;
  state.ranking.resetViewport = true;
  renderRanking();
});
el.rankingPageSize.addEventListener('change', () => {
  state.ranking.pageSize = el.rankingPageSize.value === 'all' ? 'all' : Number(el.rankingPageSize.value);
  state.ranking.page = 1;
  state.ranking.resetViewport = true;
  renderRanking();
});
el.rankingPrevBtn.addEventListener('click', () => {
  state.ranking.page = Math.max(1, state.ranking.page - 1);
  state.ranking.resetViewport = true;
  renderRanking();
});
el.rankingNextBtn.addEventListener('click', () => {
  state.ranking.page += 1;
  state.ranking.resetViewport = true;
  renderRanking();
});
el.exportRankingBtn.addEventListener('click', exportFilteredRanking);

document.querySelectorAll('.rankingTable th[data-sort]').forEach(header => {
  header.addEventListener('click', () => {
    const key = header.dataset.sort;
    if (state.ranking.sortKey === key) {
      state.ranking.sortDir = state.ranking.sortDir === 'asc' ? 'desc' : 'asc';
    } else {
      state.ranking.sortKey = key;
      state.ranking.sortDir = ['language', 'country'].includes(key) ? 'asc' : 'desc';
    }
    state.ranking.page = 1;
    state.ranking.resetViewport = true;
    renderRanking();
  });
});

el.loadManualBtn.addEventListener('click', async () => {
  try {
    const asjpFile = el.asjpLangFile.files[0];
    const glottologFile = el.glottoFile.files[0];
    if (!asjpFile || !glottologFile) throw new Error('Select ASJP languages.csv and Glottolog languages.csv.');
    state.manualFormsFile = el.asjpFormsFile.files[0] || null;
    setProgress(20, 'Reading manual catalogue files…');
    const [asjpText, glottologText] = await Promise.all([asjpFile.text(), glottologFile.text()]);
    state.asjpRows = parseCSV(asjpText);
    state.glottoRows = parseCSV(glottologText);
    buildCatalog(state.asjpRows, state.glottoRows);
    setProgress(0, state.manualFormsFile
      ? 'Manual catalogue and forms files ready.'
      : 'Manual catalogues ready. ASJP forms.csv will be fetched automatically when building live analysis.');
  } catch (error) {
    el.loadNotice.className = 'notice bad';
    el.loadNotice.textContent = error.message;
  }
});

el.loadPrecomputedBtn.addEventListener('click', loadPrecomputedFile);

el.continueLiveBtn.addEventListener('click', async () => {
  const selected = state.pendingBuildNodes?.slice() || [];
  if (!selected.length) {
    closeLargeAnalysisWarning();
    return;
  }
  await executeBuild(selected);
});

el.switchPrecomputedBtn.addEventListener('click', async () => {
  const selected = state.pendingBuildNodes?.slice() || [];
  closeLargeAnalysisWarning();

  if (!state.precomputed.loaded) {
    el.computationMode.value = 'live';
    updateComputationModeStatus();
    refreshSelectionPreview();
    el.loadNotice.className = 'notice';
    el.loadNotice.innerHTML = 'No precomputed lexical edge dataset is loaded, so Global Precomputed Network is not available yet. The app remains in <b>Live Pairwise Analysis</b>; load a sparse lexical edge CSV under <b>Data inputs & manual fallback</b> to enable the global mode.';
    state.pendingBuildNodes = null;
    return;
  }

  el.computationMode.value = 'precomputed';
  updateComputationModeStatus();
  refreshSelectionPreview();
  await executeBuild(selected);
});

el.cancelBuildBtn.addEventListener('click', () => {
  state.pendingBuildNodes = null;
  closeLargeAnalysisWarning();
  setProgress(0, 'Large live analysis cancelled. The requested selection remains unchanged.');
});

window.addEventListener('resize', resizeCanvas);
el.ringMetric.disabled = true;

// Always start in a working computation mode. Do not inherit a stale browser-restored
// precomputed selection from an earlier refresh when no edge file is loaded.
el.computationMode.value = 'live';
el.selectionMode.value = 'all';
syncPrecomputedModeAvailability();
updateComputationModeStatus();
updateRankingSortMarks();
resizeCanvas();
autoLoadCatalog();
