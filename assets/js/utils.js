function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>\"]/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'
  }[char]));
}

function uniq(values) {
  return [...new Set(values.filter(Boolean))];
}

function countryName(code) {
  return COUNTRY_MAP[code] || code || 'Unspecified';
}

function countryText(codes) {
  return codes?.length ? codes.map(countryName).join(', ') : 'Unspecified';
}

function csvEscape(value) {
  const text = String(value ?? '');
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function downloadText(name, text, type = 'text/csv;charset=utf-8') {
  const blob = new Blob([text], { type });
  const anchor = document.createElement('a');
  anchor.href = URL.createObjectURL(blob);
  anchor.download = name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(anchor.href), 1000);
}

function setProgress(percent, text) {
  el.progressBar.style.width = `${Math.max(0, Math.min(100, percent))}%`;
  el.progressText.textContent = text;
}

function formatInteger(value) {
  return Number(value || 0).toLocaleString();
}

function formatPairCount(count) {
  if (count >= 1_000_000_000) return `${(count / 1_000_000_000).toFixed(2)} billion`;
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(2)} million`;
  if (count >= 1_000) return `${(count / 1_000).toFixed(1)} thousand`;
  return count.toLocaleString();
}

function debounce(fn, delay = 140) {
  let timer = null;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}

function parseCSV(text) {
  const rows = [];
  let row = [];
  let field = '';
  let index = 0;
  let quoted = false;

  while (index < text.length) {
    const char = text[index];
    if (quoted) {
      if (char === '"') {
        if (text[index + 1] === '"') {
          field += '"';
          index += 2;
          continue;
        }
        quoted = false;
        index++;
        continue;
      }
      field += char;
      index++;
      continue;
    }
    if (char === '"') {
      quoted = true;
      index++;
      continue;
    }
    if (char === ',') {
      row.push(field);
      field = '';
      index++;
      continue;
    }
    if (char === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      index++;
      continue;
    }
    if (char === '\r') {
      index++;
      continue;
    }
    field += char;
    index++;
  }

  if (field.length || row.length) {
    row.push(field);
    rows.push(row);
  }

  const header = rows.shift() || [];
  return rows
    .filter(currentRow => currentRow.some(value => value !== ''))
    .map(currentRow => Object.fromEntries(header.map((name, columnIndex) => [name, currentRow[columnIndex] ?? ''])));
}

function parseCSVLine(line) {
  const output = [];
  let field = '';
  let quoted = false;

  for (let index = 0; index < line.length; index++) {
    const char = line[index];
    if (quoted) {
      if (char === '"') {
        if (line[index + 1] === '"') {
          field += '"';
          index++;
        } else {
          quoted = false;
        }
      } else {
        field += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ',') {
      output.push(field);
      field = '';
    } else {
      field += char;
    }
  }

  output.push(field);
  return output;
}

async function fetchText(url) {
  const response = await fetch(url, { cache: 'no-store' });
  if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
  return response.text();
}

function normalizeHeaderMap(header) {
  const map = new Map();
  header.forEach((name, index) => map.set(String(name || '').trim().toLowerCase(), index));
  return map;
}

function firstColumnIndex(headerMap, names) {
  for (const name of names) {
    const index = headerMap.get(name.toLowerCase());
    if (index !== undefined) return index;
  }
  return undefined;
}

async function streamCSVFile(file, onRow, onProgress = () => {}) {
  const reader = file.stream().getReader();
  const decoder = new TextDecoder();
  let carry = '';
  let loaded = 0;
  let header = null;
  let headerMap = null;

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    loaded += value.byteLength;
    carry += decoder.decode(value, { stream: true });
    const lines = carry.split(/\r?\n/);
    carry = lines.pop() || '';

    for (const line of lines) {
      if (!header) {
        header = parseCSVLine(line);
        headerMap = normalizeHeaderMap(header);
        continue;
      }
      if (!line) continue;
      onRow(parseCSVLine(line), header, headerMap);
    }
    onProgress(file.size ? loaded / file.size : 0);
  }

  if (carry) {
    if (!header) {
      header = parseCSVLine(carry);
      headerMap = normalizeHeaderMap(header);
    } else {
      onRow(parseCSVLine(carry), header, headerMap);
    }
  }
}
