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

// Saves edits to one card; the key is the same one used for "Update data".
export function saveGroup(id, payload, key) {
  return fetch(`/api/groups/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', 'X-Upload-Key': key },
    body: JSON.stringify(payload),
  }).then(json);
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

function saveBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

const stamp = (date) => date || new Date().toISOString().slice(0, 10);

async function postReport(path, groupIds, date, dataVersion) {
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ groupIds, date, dataVersion }),
  });
  if (!res.ok) await json(res);
  return res;
}

// Full details (Arabic words, references, roots) of the selected groups.
export async function fetchSelectedGroups(groupIds, dataVersion) {
  const res = await postReport('/api/report/data', groupIds, undefined, dataVersion);
  return (await res.json()).groups;
}

export async function downloadReport(groupIds, date, dataVersion) {
  const res = await postReport('/api/report', groupIds, date, dataVersion);
  saveBlob(await res.blob(), `Comparison_of_Words_${stamp(date)}.xlsx`);
}

export async function downloadReportJpg(groupIds, date, dataVersion) {
  const res = await postReport('/api/report/jpg', groupIds, date, dataVersion);
  saveBlob(await res.blob(), `Comparison_of_Words_${stamp(date)}.jpg`);
}
