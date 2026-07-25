function edgeWeight(edge) {
  return Math.max(0, Math.min(1, edge.similarity));
}

function edgeDistance(edge) {
  return Math.max(1e-6, 1 - edgeWeight(edge));
}

function buildAdj() {
  const adjacency = new Map(state.selectedNodes.map(node => [node.key, []]));
  state.edgeLookup = new Map();

  for (const edge of state.edges) {
    const weight = edgeWeight(edge);
    const distance = edgeDistance(edge);
    adjacency.get(edge.a)?.push({ key: edge.b, w: weight, d: distance, e: edge });
    adjacency.get(edge.b)?.push({ key: edge.a, w: weight, d: distance, e: edge });
    const edgeId = edge.a < edge.b ? `${edge.a}|${edge.b}` : `${edge.b}|${edge.a}`;
    state.edgeLookup.set(edgeId, edge);
  }
  return adjacency;
}

class MinHeap {
  constructor() {
    this.items = [];
  }

  push(item) {
    this.items.push(item);
    let index = this.items.length - 1;
    while (index > 0) {
      const parent = Math.floor((index - 1) / 2);
      if (this.items[parent].priority <= item.priority) break;
      this.items[index] = this.items[parent];
      index = parent;
    }
    this.items[index] = item;
  }

  pop() {
    if (!this.items.length) return null;
    const root = this.items[0];
    const last = this.items.pop();
    if (!this.items.length) return root;

    let index = 0;
    while (true) {
      let left = index * 2 + 1;
      let right = left + 1;
      if (left >= this.items.length) break;
      let child = right < this.items.length && this.items[right].priority < this.items[left].priority ? right : left;
      if (this.items[child].priority >= last.priority) break;
      this.items[index] = this.items[child];
      index = child;
    }
    this.items[index] = last;
    return root;
  }

  get size() {
    return this.items.length;
  }
}

function compactCommunities(communityMap) {
  const labels = [...new Set(communityMap.values())];
  const remap = new Map(labels.map((label, index) => [label, index + 1]));
  return new Map([...communityMap].map(([key, label]) => [key, remap.get(label)]));
}

function weightedLouvain(adjacency) {
  const keys = state.selectedNodes.map(node => node.key);
  const communities = new Map(keys.map((key, index) => [key, index]));
  const degree = new Map(keys.map(key => [key, (adjacency.get(key) || []).reduce((sum, neighbor) => sum + neighbor.w, 0)]));
  const communityTotal = new Map(keys.map((key, index) => [index, degree.get(key)]));
  const doubledWeight = [...degree.values()].reduce((sum, value) => sum + value, 0) || 1;

  for (let pass = 0; pass < 40; pass++) {
    let moved = 0;
    const order = keys.slice().sort((a, b) => degree.get(b) - degree.get(a) || a.localeCompare(b));

    for (const key of order) {
      const nodeDegree = degree.get(key);
      const oldCommunity = communities.get(key);
      communityTotal.set(oldCommunity, (communityTotal.get(oldCommunity) || 0) - nodeDegree);

      const weightByCommunity = new Map();
      for (const neighbor of adjacency.get(key) || []) {
        const community = communities.get(neighbor.key);
        weightByCommunity.set(community, (weightByCommunity.get(community) || 0) + neighbor.w);
      }

      let bestCommunity = oldCommunity;
      let bestGain = 0;
      for (const [community, internalWeight] of weightByCommunity) {
        const gain = internalWeight - ((communityTotal.get(community) || 0) * nodeDegree / doubledWeight);
        if (gain > bestGain + 1e-12) {
          bestGain = gain;
          bestCommunity = community;
        }
      }

      communities.set(key, bestCommunity);
      communityTotal.set(bestCommunity, (communityTotal.get(bestCommunity) || 0) + nodeDegree);
      if (bestCommunity !== oldCommunity) moved++;
    }
    if (!moved) break;
  }

  return compactCommunities(communities);
}

function weightedLabelPropagation(adjacency) {
  const keys = state.selectedNodes.map(node => node.key);
  const labels = new Map(keys.map((key, index) => [key, index]));

  for (let pass = 0; pass < 60; pass++) {
    let changed = 0;
    const order = keys.slice().sort((a, b) => (adjacency.get(b)?.length || 0) - (adjacency.get(a)?.length || 0));

    for (const key of order) {
      const scores = new Map();
      for (const neighbor of adjacency.get(key) || []) {
        const label = labels.get(neighbor.key);
        scores.set(label, (scores.get(label) || 0) + neighbor.w);
      }

      let bestLabel = labels.get(key);
      let bestScore = -1;
      for (const [label, score] of scores) {
        if (score > bestScore + 1e-12 || (Math.abs(score - bestScore) < 1e-12 && label < bestLabel)) {
          bestLabel = label;
          bestScore = score;
        }
      }

      if (bestLabel !== labels.get(key)) {
        labels.set(key, bestLabel);
        changed++;
      }
    }
    if (!changed) break;
  }

  return compactCommunities(labels);
}

function computeModularity(adjacency, communities) {
  const totalEdgeWeight = state.edges.reduce((sum, edge) => sum + edgeWeight(edge), 0);
  if (!totalEdgeWeight) return 0;

  const weightedDegree = new Map(state.selectedNodes.map(node => [
    node.key,
    (adjacency.get(node.key) || []).reduce((sum, neighbor) => sum + neighbor.w, 0)
  ]));

  const internalWeight = new Map();
  const communityTotal = new Map();

  for (const node of state.selectedNodes) {
    const community = communities.get(node.key);
    communityTotal.set(community, (communityTotal.get(community) || 0) + weightedDegree.get(node.key));
  }

  for (const edge of state.edges) {
    const sourceCommunity = communities.get(edge.a);
    const targetCommunity = communities.get(edge.b);
    if (sourceCommunity === targetCommunity) {
      internalWeight.set(sourceCommunity, (internalWeight.get(sourceCommunity) || 0) + edgeWeight(edge));
    }
  }

  let modularity = 0;
  for (const community of uniq([...communities.values()])) {
    modularity += (internalWeight.get(community) || 0) / totalEdgeWeight
      - Math.pow((communityTotal.get(community) || 0) / (2 * totalEdgeWeight), 2);
  }
  return modularity;
}

function dijkstra(source, adjacency) {
  const keys = state.selectedNodes.map(node => node.key);
  const distances = new Map(keys.map(key => [key, Infinity]));
  const previous = new Map();
  const heap = new MinHeap();
  distances.set(source, 0);
  heap.push({ key: source, priority: 0 });

  while (heap.size) {
    const current = heap.pop();
    if (!current || current.priority > distances.get(current.key) + 1e-12) continue;

    for (const neighbor of adjacency.get(current.key) || []) {
      const alternative = current.priority + neighbor.d;
      if (alternative < distances.get(neighbor.key) - 1e-12) {
        distances.set(neighbor.key, alternative);
        previous.set(neighbor.key, current.key);
        heap.push({ key: neighbor.key, priority: alternative });
      }
    }
  }

  return { dist: distances, prev: previous };
}

function selectCentralitySources(keys, metrics) {
  if (keys.length <= EXACT_CENTRALITY_NODE_LIMIT) return keys.slice();
  const ordered = keys.slice().sort((a, b) => {
    const metricA = metrics.get(a);
    const metricB = metrics.get(b);
    return metricB.degree - metricA.degree || metricB.strength - metricA.strength || a.localeCompare(b);
  });
  const count = Math.min(CENTRALITY_SAMPLE_LIMIT, ordered.length);
  const sources = [];
  for (let index = 0; index < count; index++) {
    const position = Math.min(ordered.length - 1, Math.floor(index * ordered.length / count));
    sources.push(ordered[position]);
  }
  return uniq(sources);
}

function weightedBrandesFromSource(source, adjacency, keys) {
  const distances = new Map(keys.map(key => [key, Infinity]));
  const sigma = new Map(keys.map(key => [key, 0]));
  const predecessors = new Map(keys.map(key => [key, []]));
  const stack = [];
  const heap = new MinHeap();

  distances.set(source, 0);
  sigma.set(source, 1);
  heap.push({ key: source, priority: 0 });

  while (heap.size) {
    const current = heap.pop();
    if (!current || current.priority > distances.get(current.key) + 1e-10) continue;
    stack.push(current.key);

    for (const neighbor of adjacency.get(current.key) || []) {
      const alternative = current.priority + neighbor.d;
      if (alternative < distances.get(neighbor.key) - 1e-10) {
        distances.set(neighbor.key, alternative);
        sigma.set(neighbor.key, sigma.get(current.key));
        predecessors.set(neighbor.key, [current.key]);
        heap.push({ key: neighbor.key, priority: alternative });
      } else if (Math.abs(alternative - distances.get(neighbor.key)) < 1e-10) {
        sigma.set(neighbor.key, sigma.get(neighbor.key) + sigma.get(current.key));
        predecessors.get(neighbor.key).push(current.key);
      }
    }
  }

  const dependency = new Map(keys.map(key => [key, 0]));
  const betweennessContribution = new Map(keys.map(key => [key, 0]));

  while (stack.length) {
    const target = stack.pop();
    for (const predecessor of predecessors.get(target)) {
      const sigmaTarget = sigma.get(target);
      if (sigmaTarget > 0) {
        dependency.set(predecessor, dependency.get(predecessor)
          + (sigma.get(predecessor) / sigmaTarget) * (1 + dependency.get(target)));
      }
    }
    if (target !== source) betweennessContribution.set(target, dependency.get(target));
  }

  return { distances, betweennessContribution };
}

function computeMetrics() {
  const adjacency = buildAdj();
  const keys = state.selectedNodes.map(node => node.key);
  const nodeCount = keys.length;

  state.communities = el.communityAlgorithm.value === 'label'
    ? weightedLabelPropagation(adjacency)
    : weightedLouvain(adjacency);
  state.communityCount = uniq([...state.communities.values()]).length;
  state.modularity = computeModularity(adjacency, state.communities);

  state.communityColors.clear();
  uniq([...state.communities.values()]).sort((a, b) => a - b).forEach((community, index) => {
    state.communityColors.set(community, PALETTE[index % PALETTE.length]);
  });

  const maximumWeight = Math.max(1e-9, ...state.edges.map(edgeWeight));
  const metrics = new Map();

  for (const key of keys) {
    const neighbors = adjacency.get(key) || [];
    const degree = neighbors.length;
    const strength = neighbors.reduce((sum, neighbor) => sum + neighbor.w, 0);
    let triangles = 0;
    let weightedTriangles = 0;

    for (let left = 0; left < neighbors.length; left++) {
      for (let right = left + 1; right < neighbors.length; right++) {
        const leftKey = neighbors[left].key;
        const rightKey = neighbors[right].key;
        const edgeId = leftKey < rightKey ? `${leftKey}|${rightKey}` : `${rightKey}|${leftKey}`;
        const closingEdge = state.edgeLookup.get(edgeId);
        if (!closingEdge) continue;
        triangles++;
        weightedTriangles += Math.cbrt(
          (neighbors[left].w / maximumWeight)
          * (neighbors[right].w / maximumWeight)
          * (edgeWeight(closingEdge) / maximumWeight)
        );
      }
    }

    metrics.set(key, {
      degree,
      strength,
      neighbors,
      clustering: degree > 1 ? 2 * triangles / (degree * (degree - 1)) : 0,
      weightedClustering: degree > 1 ? 2 * weightedTriangles / (degree * (degree - 1)) : 0,
      betweenness: 0,
      closeness: 0,
      eigenvector: 0
    });
  }

  const centralitySources = selectCentralitySources(keys, metrics);
  const exactCentrality = centralitySources.length === keys.length;
  const betweenness = new Map(keys.map(key => [key, 0]));
  const distanceSums = new Map(keys.map(key => [key, 0]));
  const distanceCounts = new Map(keys.map(key => [key, 0]));
  let pathSum = 0;
  let pathCount = 0;
  let diameter = 0;

  for (const source of centralitySources) {
    const { distances, betweennessContribution } = weightedBrandesFromSource(source, adjacency, keys);

    for (const key of keys) {
      betweenness.set(key, betweenness.get(key) + betweennessContribution.get(key));
      const distance = distances.get(key);
      if (key !== source && Number.isFinite(distance)) {
        distanceSums.set(key, distanceSums.get(key) + distance);
        distanceCounts.set(key, distanceCounts.get(key) + 1);
        pathSum += distance;
        pathCount++;
        diameter = Math.max(diameter, distance);
      }
    }
  }

  const betweennessNormalization = nodeCount > 2 ? 2 / ((nodeCount - 1) * (nodeCount - 2)) : 0;
  const sampleScale = exactCentrality ? 1 : nodeCount / centralitySources.length;

  for (const key of keys) {
    const metric = metrics.get(key);
    metric.betweenness = (betweenness.get(key) / 2) * sampleScale * betweennessNormalization;

    const count = distanceCounts.get(key);
    const sum = distanceSums.get(key);
    if (count && sum > 0) {
      const denominator = exactCentrality
        ? Math.max(1, nodeCount - 1)
        : Math.max(1, centralitySources.length - (centralitySources.includes(key) ? 1 : 0));
      const reachableRatio = count / denominator;
      const meanDistance = sum / count;
      metric.closeness = reachableRatio / meanDistance;
    }
  }

  let eigenvector = new Map(keys.map(key => [key, 1 / Math.sqrt(Math.max(1, nodeCount))]));
  for (let iteration = 0; iteration < 100; iteration++) {
    const next = new Map(keys.map(key => [key, 0]));
    for (const key of keys) {
      for (const neighbor of adjacency.get(key) || []) {
        next.set(key, next.get(key) + neighbor.w * eigenvector.get(neighbor.key));
      }
    }

    const norm = Math.sqrt([...next.values()].reduce((sum, value) => sum + value * value, 0)) || 1;
    let difference = 0;
    for (const key of keys) {
      next.set(key, next.get(key) / norm);
      difference = Math.max(difference, Math.abs(next.get(key) - eigenvector.get(key)));
    }
    eigenvector = next;
    if (difference < 1e-8) break;
  }

  for (const key of keys) metrics.get(key).eigenvector = eigenvector.get(key) || 0;
  state.metrics = metrics;
  updateMetricRanges();

  state.analysisMode = `${state.analysisMode.split(' · ')[0]} · ${exactCentrality ? 'exact centrality/path metrics' : `sampled centrality/path metrics (${centralitySources.length} source nodes)`}`;
  computeSummary(adjacency, { pathSum, pathCount, diameter });
  populateCommunityFocus();
  populatePathSelectors();
}

function computeSummary(adjacency, pathMetrics) {
  const nodeCount = state.selectedNodes.length;
  const edgeCount = state.edges.length;
  let components = 0;
  let largest = 0;
  let isolates = 0;
  const seen = new Set();

  for (const node of state.selectedNodes) {
    const key = node.key;
    if ((adjacency.get(key) || []).length === 0) isolates++;
    if (seen.has(key)) continue;

    components++;
    let size = 0;
    const stack = [key];
    seen.add(key);
    while (stack.length) {
      const current = stack.pop();
      size++;
      for (const neighbor of adjacency.get(current) || []) {
        if (!seen.has(neighbor.key)) {
          seen.add(neighbor.key);
          stack.push(neighbor.key);
        }
      }
    }
    largest = Math.max(largest, size);
  }

  const metricValues = [...state.metrics.values()];
  const averageDegree = nodeCount ? metricValues.reduce((sum, metric) => sum + metric.degree, 0) / nodeCount : 0;
  const averageStrength = nodeCount ? metricValues.reduce((sum, metric) => sum + metric.strength, 0) / nodeCount : 0;
  const averageClustering = nodeCount ? metricValues.reduce((sum, metric) => sum + metric.clustering, 0) / nodeCount : 0;

  let closedTriplets = 0;
  let triplets = 0;
  for (const metric of metricValues) {
    const localTriplets = metric.degree * (metric.degree - 1) / 2;
    triplets += localTriplets;
    closedTriplets += metric.clustering * localTriplets;
  }

  state.summary = {
    components,
    largest,
    isolates,
    density: nodeCount > 1 ? 2 * edgeCount / (nodeCount * (nodeCount - 1)) : 0,
    avgDegree: averageDegree,
    avgStrength: averageStrength,
    avgClustering: averageClustering,
    transitivity: triplets ? closedTriplets / triplets : 0,
    avgSimilarity: edgeCount ? state.edges.reduce((sum, edge) => sum + edgeWeight(edge), 0) / edgeCount : 0,
    diameter: pathMetrics.pathCount ? pathMetrics.diameter : null,
    avgPath: pathMetrics.pathCount ? pathMetrics.pathSum / pathMetrics.pathCount : null
  };
}
