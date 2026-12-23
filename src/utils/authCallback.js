export function readAuthCallback({ search = '', hash = '' } = {}) {
  const query = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const fragment = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash);

  const errorCode = query.get('error_code') || fragment.get('error_code') || '';
  const errorDescription =
    query.get('error_description') ||
    fragment.get('error_description') ||
    query.get('error') ||
    fragment.get('error') ||
    '';
  const code = query.get('code') || '';

  return {
    errorCode,
    errorDescription: errorDescription ? errorDescription.replace(/\+/g, ' ') : '',
    code,
  };
}
