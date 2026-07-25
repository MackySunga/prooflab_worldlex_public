(() => {
  const CHANNEL_NAME = 'prooflab-lexical-session-v1';
  const SNAPSHOT_KEY = 'prooflab.lexical.snapshot.v1';
  const channel = 'BroadcastChannel' in window ? new BroadcastChannel(CHANNEL_NAME) : null;
  let suppressSelectionBroadcast = false;
  let publishTimer = null;
  let networkWindow = null;
  let rankingWindow = null;

  function serializableMetric(metric = {}) {
    return {
      degree: Number(metric.degree || 0),
      strength: Number(metric.strength || 0),
      betweenness: Number(metric.betweenness || 0),
      closeness: Number(metric.closeness || 0),
      eigenvector: Number(metric.eigenvector || 0),
      clustering: Number(metric.clustering || 0),
      weightedClustering: Number(metric.weightedClustering || 0),
      neighbors: (metric.neighbors || []).map(neighbor => ({ key: neighbor.key, w: Number(neighbor.w || 0) }))
    };
  }

  function getSnapshot() {
    if (!state.selectedNodes?.length) return null;
    const rows = typeof createRankingRows === 'function' ? createRankingRows() : [];
    return {
      schema: 'prooflab-lexical-workspace-v1',
      generatedAt: new Date().toISOString(),
      analysisMode: state.analysisMode,
      nodes: state.selectedNodes.map(node => ({
        key: node.key, name: node.name, iso3: node.iso3 || '', glottocode: node.glottocode || '',
        family: node.family || '', macroarea: node.macroarea || '', countries: [...(node.countries || [])],
        x: Number(node.x || 0), y: Number(node.y || 0),
        radius: Number(typeof nodeRadius === 'function' ? nodeRadius(node) : (node.r || 7)),
        fillColor: typeof nodeColor === 'function' ? nodeColor(node) : '#3d88ad',
        community: Number(state.communities.get(node.key) || 0),
        metric: serializableMetric(state.metrics.get(node.key))
      })),
      edges: state.edges.map(edge => ({
        a: edge.a, b: edge.b, similarity: Number(edge.similarity || 0),
        ldnd: Number(edge.ldnd ?? (1 - Number(edge.similarity || 0))), sharedCount: edge.sharedCount ?? null
      })),
      rankingRows: rows.map(row => ({...row})),
      selectedKey: state.selected?.key || null,
      countryColors: Object.fromEntries(state.countryColors),
      communityColors: Object.fromEntries(state.communityColors),
      selectedCountries: [...state.countrySelection],
      settings: {
        threshold: Number(el.simThreshold.value), nearestK: Number(el.nearestK.value),
        colorMode: el.colorMode.value, sizeMode: el.sizeMode.value, layoutMode: el.layoutMode.value,
        labelMode: el.labelMode.value, communityFocus: el.communityFocus.value, focusCountry: el.focusCountry?.value || 'all',
        rankingSearch: state.ranking.search, rankingSortKey: state.ranking.sortKey,
        rankingSortDir: state.ranking.sortDir, rankingPageSize: state.ranking.pageSize
      },
      summary: {...state.summary, communityCount: state.communityCount, modularity: state.modularity},
      statusText: el.canvasStatusText?.textContent || ''
    };
  }

  function cacheSnapshot(snapshot) {
    if (!snapshot) return;
    try { localStorage.setItem(SNAPSHOT_KEY, JSON.stringify(snapshot)); } catch (error) {
      console.warn('Workspace snapshot exceeds local cache capacity; live channel remains available.', error);
    }
  }

  function publishSnapshot() {
    const snapshot = getSnapshot();
    if (!snapshot) return null;
    cacheSnapshot(snapshot);
    channel?.postMessage({ type: 'snapshot', snapshot });
    return snapshot;
  }

  function publishSnapshotSoon(delay = 80) {
    clearTimeout(publishTimer);
    publishTimer = setTimeout(publishSnapshot, delay);
  }

  function publishSelection(key) {
    if (suppressSelectionBroadcast) return;
    channel?.postMessage({ type: 'selection', key: key || null });
  }

  function applyRemoteSelection(key) {
    if (!key || !state.selectedNodes.some(node => node.key === key)) return;
    suppressSelectionBroadcast = true;
    try { selectNode(key, true); } finally { suppressSelectionBroadcast = false; }
  }

  channel?.addEventListener('message', event => {
    const message = event.data || {};
    if (message.type === 'request-state') publishSnapshot();
    else if (message.type === 'selection') applyRemoteSelection(message.key);
  });

  function requireGraph() {
    if (state.selectedNodes?.length) return true;
    alert('Build a lexical network first. The workspace opens the current analytical result and does not rebuild the network.');
    return false;
  }

  function openNetworkWorkspace() {
    if (!requireGraph()) return;
    publishSnapshot();
    networkWindow = window.open('network-workspace.html', 'ProofLabNetworkWorkspace', 'popup=yes,width=1500,height=940,resizable=yes,scrollbars=no');
    networkWindow?.focus();
    setTimeout(publishSnapshot, 250);
  }

  function openRankingWorkspace() {
    if (!requireGraph()) return;
    publishSnapshot();
    rankingWindow = window.open('ranking-workspace.html', 'ProofLabRankingWorkspace', 'popup=yes,width=1500,height=940,resizable=yes,scrollbars=no');
    rankingWindow?.focus();
    setTimeout(publishSnapshot, 250);
  }

  document.getElementById('openNetworkWorkspaceBtn')?.addEventListener('click', openNetworkWorkspace);
  document.getElementById('openRankingWorkspaceBtn')?.addEventListener('click', openRankingWorkspace);

  ['colorMode','sizeMode','labelMode','communityFocus','focusCountry'].forEach(id => {
    document.getElementById(id)?.addEventListener('change', () => publishSnapshotSoon(100));
  });

  window.addEventListener('beforeunload', () => channel?.close());
  window.ProofLabWorkspaceBridge = { getSnapshot, publishSnapshot, publishSnapshotSoon, publishSelection, openNetworkWorkspace, openRankingWorkspace };
})();
