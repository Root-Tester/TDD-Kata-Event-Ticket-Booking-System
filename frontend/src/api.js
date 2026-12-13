export const apiRequest = async (path, options = {}) => {
  const headers = new Headers(options.headers || {});
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(path, {
    ...options,
    headers,
    credentials: 'include',
  });

  let data = null;
  const contentType = response.headers?.get?.('content-type') || '';
  const shouldParseJson =
    typeof response.json === 'function' &&
    (!response.headers || contentType.includes('application/json'));
  if (shouldParseJson) {
    try {
      data = await response.json();
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    const error = new Error(
      data?.message ||
      data?.errors?.formErrors?.[0] ||
      'The request could not be completed'
    );
    error.status = response.status;
    error.data = data;
    throw error;
  }

  return data;
};

export const apiWithToken = (token, path, options = {}) => {
  const headers = new Headers(options.headers || {});
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  return apiRequest(path, { ...options, headers });
};

const postRefreshRequest = () => apiRequest('/api/auth/refresh', {
  method: 'POST',
  credentials: 'include',
});

export const refreshAuthSession = () => {
  // Refresh tokens rotate on every request. Coordinate tabs on the same origin
  // so they cannot submit the same cookie concurrently and revoke its family.
  if (typeof navigator !== 'undefined' && navigator.locks?.request) {
    return navigator.locks.request(
      'eventsphere-auth-refresh',
      postRefreshRequest
    );
  }

  return postRefreshRequest();
};

export const logoutAuthSession = () => {
  return apiRequest('/api/auth/logout', {
    method: 'POST',
    credentials: 'include',
  });
};
