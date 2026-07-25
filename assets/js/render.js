function resizeCanvas() {
  const rectangle = el.canvas.getBoundingClientRect();
  const devicePixelRatioValue = window.devicePixelRatio || 1;
  el.canvas.width = Math.max(1, Math.round(rectangle.width * devicePixelRatioValue));
  el.canvas.height = Math.max(1, Math.round(rectangle.height * devicePixelRatioValue));
  ctx.setTransform(devicePixelRatioValue, 0, 0, devicePixelRatioValue, 0, 0);
  draw();
}

function screenToWorld(x, y) {
  return {
    x: (x - state.view.tx) / state.view.scale,
    y: (y - state.view.ty) / state.view.scale
  };
}

function selectedCountryCodesForNode(node) {
  return (node.countries || []).filter(code => state.countrySelection.has(code));
}

function drawCountryRing(node, radius) {
  const codes = selectedCountryCodesForNode(node);
  if (!codes.length) return;
  const ringRadius = radius + 3.2 / state.view.scale;
  const lineWidth = 3.6 / state.view.scale;
  if (codes.length === 1) {
    ctx.beginPath();
    ctx.arc(node.x, node.y, ringRadius, 0, Math.PI * 2);
    ctx.strokeStyle = state.countryColors.get(codes[0]) || '#777';
    ctx.lineWidth = lineWidth;
    ctx.stroke();
    return;
  }
  const segment = Math.PI * 2 / codes.length;
  codes.forEach((code, index) => {
    ctx.beginPath();
    ctx.arc(node.x, node.y, ringRadius, -Math.PI / 2 + index * segment, -Math.PI / 2 + (index + 1) * segment);
    ctx.strokeStyle = state.countryColors.get(code) || '#777';
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  });
}

function draw() {
  const width = el.canvas.clientWidth;
  const height = el.canvas.clientHeight;
  ctx.clearRect(0, 0, width, height);
  ctx.save();
  ctx.translate(state.view.tx, state.view.ty);
  ctx.scale(state.view.scale, state.view.scale);

  const nodeMap = new Map(state.selectedNodes.map(node => [node.key, node]));
  const selectedKey = state.selected?.key;
  const selectedNeighbors = new Set((state.metrics.get(selectedKey)?.neighbors || []).map(neighbor => neighbor.key));
  const communityFocus = el.communityFocus.value;
  const focusCountry = el.focusCountry?.value || 'all';
  const pathSet = new Set(state.pathKeys);

  for (const edge of state.edges) {
    const source = nodeMap.get(edge.a);
    const target = nodeMap.get(edge.b);
    if (!source || !target) continue;

    const selectedEdge = selectedKey && (edge.a === selectedKey || edge.b === selectedKey);
    const pathEdge = state.pathKeys.length > 1 && state.pathKeys.some((key, index) =>
      index < state.pathKeys.length - 1
      && ((key === edge.a && state.pathKeys[index + 1] === edge.b)
        || (key === edge.b && state.pathKeys[index + 1] === edge.a))
    );
    const communityDim = communityFocus !== 'all'
      && String(state.communities.get(edge.a)) !== communityFocus
      && String(state.communities.get(edge.b)) !== communityFocus;
    const countryDim = focusCountry !== 'all'
      && !(source.countries || []).includes(focusCountry)
      && !(target.countries || []).includes(focusCountry);
    const focusDim = communityDim || countryDim;

    ctx.beginPath();
    ctx.moveTo(source.x, source.y);
    ctx.lineTo(target.x, target.y);
    const baseAlpha = state.edges.length > 40000 ? 0.025 : state.edges.length > 10000 ? 0.045 : 0.08;
    ctx.strokeStyle = pathEdge
      ? 'rgba(45,136,173,.95)'
      : selectedEdge
        ? 'rgba(225,112,20,.88)'
        : `rgba(91,76,64,${focusDim ? 0.012 : baseAlpha + edgeWeight(edge) * 0.28})`;
    ctx.lineWidth = (pathEdge ? 3 : selectedEdge ? 2.4 : 0.5 + edgeWeight(edge) * 1.9) / state.view.scale;
    ctx.stroke();
  }

  const labels = [];
  for (const node of state.selectedNodes) {
    const radius = nodeRadius(node);
    node.r = radius;
    const selected = node.key === selectedKey;
    const neighbor = selectedNeighbors.has(node.key);
    const hovered = state.hovered?.key === node.key;
    const communityDim = communityFocus !== 'all' && String(state.communities.get(node.key)) !== communityFocus;
    const countryDim = focusCountry !== 'all' && !(node.countries || []).includes(focusCountry);
    const focusDim = communityDim || countryDim;

    ctx.globalAlpha = focusDim ? 0.12 : 1;
    drawCountryRing(node, radius);
    ctx.beginPath();
    ctx.arc(node.x, node.y, radius, 0, Math.PI * 2);
    ctx.fillStyle = nodeColor(node);
    ctx.fill();
    ctx.strokeStyle = pathSet.has(node.key)
      ? '#225f7a'
      : selected
        ? '#1d1712'
        : hovered
          ? '#fff'
          : neighbor
            ? 'rgba(229,119,24,.95)'
            : 'rgba(255,255,255,.9)';
    ctx.lineWidth = (pathSet.has(node.key) ? 3.2 : selected ? 3 : hovered ? 2.5 : neighbor ? 2 : 1.1) / state.view.scale;
    ctx.stroke();
    ctx.globalAlpha = 1;

    const labelMode = el.labelMode.value;
    const smartLabel = labelMode === 'smart'
      && (state.selectedNodes.length <= 80 || selected || neighbor || hovered || pathSet.has(node.key));
    if (labelMode === 'all' || smartLabel || (labelMode === 'selected' && (selected || hovered))) labels.push(node);
  }

  ctx.font = `${12 / state.view.scale}px Segoe UI, Arial`;
  ctx.textBaseline = 'middle';
  for (const node of labels) {
    const text = node.name;
    const labelX = node.x + (node.r + 5) / state.view.scale;
    ctx.lineWidth = 3.5 / state.view.scale;
    ctx.strokeStyle = 'rgba(255,255,255,.95)';
    ctx.strokeText(text, labelX, node.y);
    ctx.fillStyle = '#2a211a';
    ctx.fillText(text, labelX, node.y);
  }

  ctx.restore();
}

function findNodeAt(clientX, clientY) {
  const rectangle = el.canvas.getBoundingClientRect();
  const point = screenToWorld(clientX - rectangle.left, clientY - rectangle.top);
  let best = null;
  let bestDistance = Infinity;

  for (const node of state.selectedNodes) {
    const distanceSquared = (node.x - point.x) ** 2 + (node.y - point.y) ** 2;
    const radiusSquared = (node.r + 5 / state.view.scale) ** 2;
    if (distanceSquared <= radiusSquared && distanceSquared < bestDistance) {
      best = node;
      bestDistance = distanceSquared;
    }
  }
  return best;
}

function fitView() {
  if (!state.selectedNodes.length) {
    state.view = { scale: 1, tx: 0, ty: 0 };
    draw();
    return;
  }

  const xValues = state.selectedNodes.map(node => node.x);
  const yValues = state.selectedNodes.map(node => node.y);
  const minimumX = Math.min(...xValues) - 50;
  const maximumX = Math.max(...xValues) + 50;
  const minimumY = Math.min(...yValues) - 50;
  const maximumY = Math.max(...yValues) + 50;
  const width = el.canvas.clientWidth;
  const height = el.canvas.clientHeight;
  const scale = Math.max(0.08, Math.min(2.5,
    Math.min(width / Math.max(1, maximumX - minimumX), height / Math.max(1, maximumY - minimumY)) * 0.88
  ));

  state.view.scale = scale;
  state.view.tx = width / 2 - ((minimumX + maximumX) / 2) * scale;
  state.view.ty = height / 2 - ((minimumY + maximumY) / 2) * scale;
  draw();
}

function centerOnNode(node) {
  if (!node) return;
  const scale = Math.max(state.view.scale, 1.15);
  state.view.scale = Math.min(4, scale);
  state.view.tx = el.canvas.clientWidth / 2 - node.x * state.view.scale;
  state.view.ty = el.canvas.clientHeight / 2 - node.y * state.view.scale;
  draw();
}

function zoomAt(factor, centerX = el.canvas.clientWidth / 2, centerY = el.canvas.clientHeight / 2) {
  const worldX = (centerX - state.view.tx) / state.view.scale;
  const worldY = (centerY - state.view.ty) / state.view.scale;
  state.view.scale = Math.max(0.08, Math.min(5, state.view.scale * factor));
  state.view.tx = centerX - worldX * state.view.scale;
  state.view.ty = centerY - worldY * state.view.scale;
  draw();
}

function showTooltip(node, x, y) {
  if (!node) {
    el.tooltip.style.display = 'none';
    return;
  }

  const metric = state.metrics.get(node.key) || { degree: 0, strength: 0, betweenness: 0, clustering: 0 };
  el.tooltip.innerHTML = `<b>${escapeHtml(node.name)}</b><br>Country: ${escapeHtml(countryText(node.countries))}<br>Family: ${escapeHtml(node.family)}<br>Community: ${state.communities.get(node.key) || '—'}<br>Degree: ${metric.degree} · Strength: ${metric.strength.toFixed(3)}<br>Betweenness: ${metric.betweenness.toFixed(4)} · Clustering: ${metric.clustering.toFixed(3)}`;
  el.tooltip.style.display = 'block';
  el.tooltip.style.left = `${Math.min(el.canvas.clientWidth - 330, x + 12)}px`;
  el.tooltip.style.top = `${Math.max(8, y + 12)}px`;
}
