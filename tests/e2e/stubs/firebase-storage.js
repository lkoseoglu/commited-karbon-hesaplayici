// Test saplamasi: bellek ici Firebase Storage.
// window.__fbTest.files = { "yol": { size, contentType, name } }
const S = (window.__fbTest = window.__fbTest || { users: {}, current: null, listeners: [], calls: [] });
S.files = S.files || {};
export function getStorage() { return { __storage: true }; }
export function ref(storage, path) { return { path }; }
export async function uploadBytes(r, file, meta) {
  S.calls.push(['uploadBytes', r.path]);
  if (S.denyUpload) { const e = new Error('storage/unauthorized'); e.code = 'storage/unauthorized'; throw e; }
  S.files[r.path] = { size: file.size, contentType: (meta && meta.contentType) || file.type, name: file.name };
  return { ref: r, metadata: S.files[r.path] };
}
export async function deleteObject(r) {
  S.calls.push(['deleteObject', r.path]);
  delete S.files[r.path];
}
export async function getDownloadURL(r) { return 'blob:test/' + encodeURIComponent(r.path); }
