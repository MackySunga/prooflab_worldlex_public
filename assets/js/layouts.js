function applyLayout() {
  if (!state.selectedNodes.length) return;
  state.layoutRunning = false;
  cancelAnimationFrame(state.simulation);

  const mode = el.layoutMode.value;
  if (mode === 'force') layoutForce();
  else if (mode === 'circular') layoutCircular();
  else if (mode === 'concentric') layoutConcentric();
  else if (mode === 'communityRadial') layoutCommunityRadial();
  else layoutCommunity();

  fitView();
  window.ProofLabWorkspaceBridge?.publishSnapshotSoon(mode === 'force' ? 900 : 80);
}

function layoutForce() {
  const width = el.canvas.clientWidth;
  const height = el.canvas.clientHeight;
  const centerX = width / 2;
  const centerY = height / 2;
  const radius = Math.min(width, height) * 0.32;

  state.selectedNodes.forEach((node, index) => {
    const angle = 2 * Math.PI * index / Math.max(1, state.selectedNodes.length);
    node.x = centerX + Math.cos(angle) * radius * (0.75 + ((index * 17) % 23) / 100);
    node.y = centerY + Math.sin(angle) * radius * (0.75 + ((index * 29) % 23) / 100);
    node.vx = 0;
    node.vy = 0;
  });
  startSimulation();
}

function layoutCircular() {
  const width = el.canvas.clientWidth;
  const height = el.canvas.clientHeight;
  const centerX = width / 2;
  const centerY = height / 2;
  const radius = Math.min(width, height) * 0.39 * spreadFactor();
  const nodes = state.selectedNodes.slice().sort((a, b) =>
    (state.communities.get(a.key) || 0) - (state.communities.get(b.key) || 0)
    || a.name.localeCompare(b.name)
  );

  nodes.forEach((node, index) => {
    const angle = -Math.PI / 2 + 2 * Math.PI * index / Math.max(1, nodes.length);
    node.x = centerX + Math.cos(angle) * radius;
    node.y = centerY + Math.sin(angle) * radius;
    node.vx = 0;
    node.vy = 0;
  });
  draw();
}

function layoutCommunity() {
  const width = el.canvas.clientWidth;
  const height = el.canvas.clientHeight;
  const centerX = width / 2;
  const centerY = height / 2;
  const groups = new Map();

  for (const node of state.selectedNodes) {
    const community = state.communities.get(node.key) || 0;
    if (!groups.has(community)) groups.set(community, []);
    groups.get(community).push(node);
  }

  const orderedGroups = [...groups.entries()].sort((a, b) => b[1].length - a[1].length);
  const groupOrbit = Math.min(width, height) * 0.30 * spreadFactor();

  orderedGroups.forEach(([, nodes], groupIndex) => {
    const groupAngle = -Math.PI / 2 + 2 * Math.PI * groupIndex / Math.max(1, orderedGroups.length);
    const groupX = centerX + Math.cos(groupAngle) * groupOrbit;
    const groupY = centerY + Math.sin(groupAngle) * groupOrbit;
    const localRadius = Math.min(120 * spreadFactor(), 24 + Math.sqrt(nodes.length) * 18 * spreadFactor());
    nodes.sort((a, b) => metricValue(b, 'strength') - metricValue(a, 'strength'));

    nodes.forEach((node, index) => {
      const radius = localRadius * Math.sqrt((index + 1) / Math.max(1, nodes.length));
      const angle = index * 2.399963;
      node.x = groupX + Math.cos(angle) * radius;
      node.y = groupY + Math.sin(angle) * radius;
      node.vx = 0;
      node.vy = 0;
    });
  });
  draw();
}

function layoutCommunityRadial() {
  const width = el.canvas.clientWidth;
  const height = el.canvas.clientHeight;
  const centerX = width / 2;
  const centerY = height / 2;
  const groups = new Map();

  for (const node of state.selectedNodes) {
    const community = state.communities.get(node.key) || 0;
    if (!groups.has(community)) groups.set(community, []);
    groups.get(community).push(node);
  }

  const orderedGroups = [...groups.entries()].sort((a, b) => b[1].length - a[1].length);
  const groupOrbit = Math.min(width, height) * 0.33 * spreadFactor();

  orderedGroups.forEach(([, nodes], groupIndex) => {
    const groupAngle = -Math.PI / 2 + 2 * Math.PI * groupIndex / Math.max(1, orderedGroups.length);
    const groupX = centerX + Math.cos(groupAngle) * groupOrbit;
    const groupY = centerY + Math.sin(groupAngle) * groupOrbit;
    const localRadius = Math.min(120, 26 + Math.sqrt(nodes.length) * 11) * spreadFactor();
    nodes.sort((a, b) => metricValue(b, 'strength') - metricValue(a, 'strength'));

    nodes.forEach((node, index) => {
      const angle = -Math.PI / 2 + 2 * Math.PI * index / Math.max(1, nodes.length);
      node.x = groupX + Math.cos(angle) * localRadius;
      node.y = groupY + Math.sin(angle) * localRadius;
      node.vx = 0;
      node.vy = 0;
    });
  });
  draw();
}

function layoutConcentric() {
  const width = el.canvas.clientWidth;
  const height = el.canvas.clientHeight;
  const centerX = width / 2;
  const centerY = height / 2;
  const metric = el.ringMetric.value;
  const nodes = state.selectedNodes.slice().sort((a, b) => metricValue(b, metric) - metricValue(a, metric));
  const ringCount = Math.min(7, Math.max(2, Math.ceil(Math.sqrt(nodes.length) / 2)));
  const chunkSize = Math.ceil(nodes.length / ringCount);
  const maximumRadius = Math.min(width, height) * 0.42 * spreadFactor();

  nodes.forEach((node, index) => {
    const ring = Math.min(ringCount - 1, Math.floor(index / chunkSize));
    const ringStart = ring * chunkSize;
    const ringNodeCount = Math.min(chunkSize, nodes.length - ringStart);
    const indexInRing = index - ringStart;
    const radius = maximumRadius * (ring + 1) / ringCount;
    const angle = -Math.PI / 2 + 2 * Math.PI * indexInRing / Math.max(1, ringNodeCount);
    node.x = centerX + Math.cos(angle) * radius;
    node.y = centerY + Math.sin(angle) * radius;
    node.vx = 0;
    node.vy = 0;
  });
  draw();
}

function startSimulation() {
  if (!state.selectedNodes.length) return;
  state.layoutRunning = true;
  let ticks = 0;
  const maximumTicks = state.selectedNodes.length > 1000 ? 210 : state.selectedNodes.length > 400 ? 300 : 450;
  cancelAnimationFrame(state.simulation);

  function frame() {
    const substeps = state.selectedNodes.length > 800 ? 1 : 3;
    for (let step = 0; step < substeps; step++) forceTick();
    draw();
    ticks += substeps;
    if (ticks < maximumTicks && state.layoutRunning) state.simulation = requestAnimationFrame(frame);
    else state.layoutRunning = false;
  }
  state.simulation = requestAnimationFrame(frame);
}

function applyRepulsion(a, b) {
  let deltaX = b.x - a.x;
  let deltaY = b.y - a.y;
  const distanceSquared = deltaX * deltaX + deltaY * deltaY + 1;
  if (distanceSquared >= 36000) return;
  const force = 900 / distanceSquared;
  const distance = Math.sqrt(distanceSquared);
  deltaX /= distance;
  deltaY /= distance;
  a.vx -= deltaX * force;
  b.vx += deltaX * force;
  a.vy -= deltaY * force;
  b.vy += deltaY * force;
}

function forceTick() {
  const nodes = state.selectedNodes;
  const width = el.canvas.clientWidth;
  const height = el.canvas.clientHeight;
  const nodeByKey = new Map(nodes.map(node => [node.key, node]));

  if (nodes.length <= 350) {
    for (let left = 0; left < nodes.length; left++) {
      for (let right = left + 1; right < nodes.length; right++) applyRepulsion(nodes[left], nodes[right]);
    }
  } else {
    const samplesPerNode = nodes.length > 1500 ? 12 : 24;
    for (let index = 0; index < nodes.length; index++) {
      for (let sample = 1; sample <= samplesPerNode; sample++) {
        const targetIndex = (index + sample * 97) % nodes.length;
        if (targetIndex !== index) applyRepulsion(nodes[index], nodes[targetIndex]);
      }
    }
  }

  for (const edge of state.edges) {
    const source = nodeByKey.get(edge.a);
    const target = nodeByKey.get(edge.b);
    if (!source || !target) continue;

    let deltaX = target.x - source.x;
    let deltaY = target.y - source.y;
    const distance = Math.sqrt(deltaX * deltaX + deltaY * deltaY) + 0.01;
    const targetDistance = 165 - edgeWeight(edge) * 105;
    const force = (distance - targetDistance) * 0.0036;
    deltaX /= distance;
    deltaY /= distance;
    source.vx += deltaX * force;
    target.vx -= deltaX * force;
    source.vy += deltaY * force;
    target.vy -= deltaY * force;
  }

  const centerX = width / 2;
  const centerY = height / 2;
  for (const node of nodes) {
    node.vx += (centerX - node.x) * 0.00065;
    node.vy += (centerY - node.y) * 0.00065;
    node.vx *= 0.86;
    node.vy *= 0.86;

    if (state.pointer.dragNode !== node) {
      node.x += node.vx;
      node.y += node.vy;
    }
    node.x = Math.max(25, Math.min(width - 25, node.x));
    node.y = Math.max(25, Math.min(height - 25, node.y));
  }
}

const ctx = el.canvas.getContext('2d');
