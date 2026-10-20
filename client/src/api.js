async function json(res) {
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `Request failed (${res.status})`);
  }
  return res.json();
}

export function searchGroups(q, type, signal) {
  const params = new URLSearchParams({ q, type });
  return fetch(`/api/search?${params}`, { signal }).then(json);
}

export function fetchStats() {
  return fetch('/api/stats').then(json);
}

// dryRun validates the workbook and returns its counts without saving anything.
export function uploadWorkbook(file, key, { dryRun }) {
  return fetch(`/api/admin/upload${dryRun ? '?dryRun=1' : ''}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/octet-stream',
      'X-Upload-Key': key,
      'X-File-Name': encodeURIComponent(file.name),
    },
    body: file,
  }).then(json);
}

export async function downloadReport(groupIds, date, dataVersion) {
  const res = await fetch('/api/report', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ groupIds, date, dataVersion }),
  });
  if (!res.ok) await json(res);
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Comparison_of_Words_${date || new Date().toISOString().slice(0, 10)}.xlsx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
