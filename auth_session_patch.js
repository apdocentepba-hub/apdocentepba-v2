(function () {
  'use strict';

  if (window.__apdAuthSessionPatchLoaded) return;
  window.__apdAuthSessionPatchLoaded = true;

  const USER_TOKEN_KEY = 'apd_token_v2';
  const SESSION_TOKEN_KEY = 'apd_session_token_v1';
  const WORKER_URL = 'https://ancient-wildflower-cd37.apdocentepba.workers.dev';

  function getUserToken() {
    if (typeof window.obtenerToken === 'function') {
      return String(window.obtenerToken() || '').trim();
    }
    return String(localStorage.getItem(USER_TOKEN_KEY) || '').trim();
  }

  function getSessionToken() {
    return String(localStorage.getItem(SESSION_TOKEN_KEY) || '').trim();
  }

  function getAuthBearer() {
    return getSessionToken();
  }

  function saveAuthSession(data) {
    const userId = String(data?.user?.id || '').trim();
    const sessionToken = String(data?.session_token || '').trim();
    if (!userId || !sessionToken) return false;

    if (typeof window.guardarToken === 'function') {
      if (!window.guardarToken(userId)) return false;
    } else {
      localStorage.setItem(USER_TOKEN_KEY, userId);
    }
    localStorage.setItem(SESSION_TOKEN_KEY, sessionToken);
    return getUserToken() === userId && getSessionToken() === sessionToken;
  }

  function clearAuthSession() {
    localStorage.removeItem(SESSION_TOKEN_KEY);
  }

  function clearUserToken() {
    if (typeof window.borrarToken === 'function') window.borrarToken();
    else localStorage.removeItem(USER_TOKEN_KEY);
  }

  function invalidateAuthSession() {
    clearAuthSession();
    clearUserToken();
    if (typeof window.actualizarNav === 'function') window.actualizarNav();
    if (typeof window.mostrarSeccion === 'function') window.mostrarSeccion('login');
    if (typeof window.showMsg === 'function') {
      window.showMsg('login-msg', 'Tu sesión venció. Ingresá nuevamente.', 'info');
    }
  }

  function invalidateOnlyMatchingSession(owner, bearer, authorization) {
    if (!owner || !bearer || authorization !== 'Bearer ' + bearer) return false;
    if (getUserToken() !== owner || getAuthBearer() !== bearer) return false;
    invalidateAuthSession();
    return true;
  }

  function clearLegacyAuthIfNeeded() {
    const userId = getUserToken();
    const session = getSessionToken();
    if (!userId || session) return false;

    clearAuthSession();
    clearUserToken();
    return true;
  }

  window.obtenerSessionToken = getSessionToken;
  window.obtenerAuthBearer = getAuthBearer;
  window.guardarSesionAPD = saveAuthSession;
  window.getAdminToken = getAuthBearer;

  const originalLogout = window.logout;
  const logoutPending = new Map();
  if (typeof originalLogout === 'function') {
    window.logout = function patchedLogout(...args) {
      const bearer = getAuthBearer();
      clearAuthSession();
      originalLogout.apply(this, args);
      if (!bearer) return Promise.resolve({ local: true, remote: false, reason: 'no_session' });
      if (logoutPending.has(bearer)) return logoutPending.get(bearer);
      const revoke = (async () => {
        let confirmed = false;
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 8000);
        try {
          const res = await fetch(WORKER_URL + '/api/account/logout', {
            method: 'POST',
            headers: { Authorization: 'Bearer ' + bearer },
            signal: controller.signal,
            cache: 'no-store',
            redirect: 'error',
            credentials: 'omit'
          });
          const data = await res.json().catch(() => null);
          confirmed = res.ok && data?.ok === true;
        } catch {
          // Never log bearer or response; local logout has already completed.
        } finally {
          clearTimeout(timeout);
          logoutPending.delete(bearer);
        }
        if (!confirmed && !getSessionToken() && !getUserToken()) {
          if (typeof window.mostrarSeccion === 'function') window.mostrarSeccion('login');
          if (typeof window.showMsg === 'function') {
            window.showMsg('login-msg', 'Cerraste la sesión en este navegador, pero no se pudo confirmar su revocación en el servidor.', 'info');
          }
        }
        return { local: true, remote: confirmed };
      })();
      logoutPending.set(bearer, revoke);
      return revoke;
    };
  }

  if (typeof window.workerFetchJson === 'function') {
    window.workerFetchJson = async function patchedWorkerFetchJson(path, options = {}) {
      const headers = { ...(options.headers || {}) };
      const bearer = getAuthBearer();
      const owner = getUserToken();

      if (bearer && !headers.Authorization) {
        headers.Authorization = `Bearer ${bearer}`;
      }

      if (options.body && !headers['Content-Type']) {
        headers['Content-Type'] = 'application/json';
      }

      const authorization = headers.Authorization;
      const res = await fetch(`${WORKER_URL}${path}`, {
        ...options,
        headers
      });
      const text = await res.text();
      let data = null;

      try {
        data = text ? JSON.parse(text) : null;
      } catch {
        if (res.status === 401) {
          invalidateOnlyMatchingSession(owner, bearer, authorization);
          throw new Error('Tu sesión venció. Ingresá nuevamente.');
        }
        throw new Error('El Worker no devolvió JSON válido');
      }

      if (res.status === 401) {
        invalidateOnlyMatchingSession(owner, bearer, authorization);
        throw new Error(data?.message || data?.error || 'Tu sesión venció. Ingresá nuevamente.');
      }

      if (!res.ok || !data?.ok) {
        throw new Error(data?.message || data?.error || `Worker ${res.status}`);
      }

      return data;
    };
  }

  if (typeof window.obtenerMisAlertas === 'function' && typeof window.workerFetchJson === 'function') {
    window.obtenerMisAlertas = async function patchedObtenerMisAlertas(userId) {
      const data = await window.workerFetchJson(
        `/api/mis-alertas?user_id=${encodeURIComponent(userId)}`
      );
      const rows = Array.isArray(data?.resultados) ? data.resultados : [];
      return typeof window.filtrarAlertasVigentes === 'function'
        ? window.filtrarAlertasVigentes(rows)
        : rows;
    };
  }

  window.adminApiGet = async function patchedAdminApiGet(path) {
    const bearer = getAuthBearer();
    const owner = getUserToken();
    const res = await fetch(`${WORKER_URL}${path}`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': bearer ? `Bearer ${bearer}` : ''
      }
    });

    const data = await res.json().catch(() => ({}));
    if (res.status === 401) {
      invalidateOnlyMatchingSession(owner, bearer, bearer ? 'Bearer ' + bearer : '');
      throw new Error(data.error || data.message || 'Tu sesión venció. Ingresá nuevamente.');
    }
    if (!res.ok) throw new Error(data.error || data.message || `HTTP ${res.status}`);
    return data;
  };

  async function handlePasswordLoginPatched(event) {
    event.preventDefault();
    event.stopImmediatePropagation();

    const form = event.currentTarget;
    const emailInput = document.getElementById('login-email');
    const email = String(emailInput?.value || '').trim();
    const passwordInput = document.getElementById('login-password');
    if (!email) {
      window.showAuthValidation?.('login-email', 'Ingresá tu email', 'login-msg');
      return;
    }
    if (emailInput && !emailInput.checkValidity()) {
      window.showAuthValidation?.('login-email', 'Ingresá un email válido', 'login-msg');
      return;
    }
    if (!passwordInput || passwordInput.value.length === 0) {
      window.showAuthValidation?.('login-password', 'Ingresá tu contraseña', 'login-msg');
      return;
    }
    const btn = event.submitter || form.querySelector("button[type='submit']");
    if (typeof window.btnLoad === 'function') window.btnLoad(btn, 'Ingresando...');
    if (typeof window.showMsg === 'function') window.showMsg('login-msg', 'Verificando credenciales...', 'info');

    try {
      const res = await fetch(`${WORKER_URL}/api/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: String(document.getElementById('login-email')?.value || '').trim(),
          password: String(document.getElementById('login-password')?.value || '')
        })
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok || !data?.user?.id || !data?.session_token) {
        throw new Error(data?.message || 'Login incorrecto');
      }
      if (!saveAuthSession(data)) throw new Error('No se pudo guardar la sesión segura en el navegador');

      if (typeof window.actualizarNav === 'function') window.actualizarNav();
      if (typeof window.showMsg === 'function') window.showMsg('login-msg', 'Ingresando...', 'ok');
      if (typeof window.cargarDashboard === 'function') await window.cargarDashboard();
    } catch (err) {
      console.error('LOGIN SESSION ERROR:', err);
      if (typeof window.showMsg === 'function') {
        window.showMsg('login-msg', err?.message || 'Error de conexión. Intentá de nuevo.', 'error');
      }
    } finally {
      if (typeof window.btnRestore === 'function') window.btnRestore(btn);
    }
  }

  async function handleGoogleCredentialPatched(response) {
    const loginVisible = !document.getElementById('login')?.classList.contains('hidden');
    const target = loginVisible ? 'login-msg' : 'registro-msg';
    if (typeof window.showMsg === 'function') window.showMsg(target, 'Validando Google...', 'info');

    try {
      const res = await fetch(`${WORKER_URL}/api/google-auth`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ credential: response?.credential || '' })
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok || !data?.user?.id || !data?.session_token) {
        throw new Error(data?.message || 'No se pudo ingresar con Google');
      }
      if (!saveAuthSession(data)) throw new Error('No se pudo guardar la sesión segura de Google');

      if (typeof window.actualizarNav === 'function') window.actualizarNav();
      if (typeof window.showMsg === 'function') window.showMsg(target, 'Ingresando...', 'ok');
      if (typeof window.cargarDashboard === 'function') await window.cargarDashboard();
    } catch (err) {
      console.error('GOOGLE SESSION ERROR:', err);
      if (typeof window.showMsg === 'function') {
        window.showMsg(target, err?.message || 'No se pudo ingresar con Google', 'error');
      }
    }
  }

  // app_v2.js is a classic script. Replacing the global property updates the callback
  // used by Google Identity when initGoogleButtons runs on DOMContentLoaded.
  window.handleGoogleCredential = handleGoogleCredentialPatched;

  function bindPatchedLogin() {
    const form = document.getElementById('form-login');
    if (!form || form.dataset.authSessionPatched === '1') return;
    form.dataset.authSessionPatched = '1';
    form.addEventListener('submit', handlePasswordLoginPatched, true);
  }

  const clearedLegacy = clearLegacyAuthIfNeeded();
  if (clearedLegacy && typeof window.actualizarNav === 'function') window.actualizarNav();

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bindPatchedLogin, { once: true });
  } else {
    bindPatchedLogin();
  }
})();
