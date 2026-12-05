(function () {
  'use strict';

  if (window.__apdTelegramFeaturePatchLoaded) return;
  window.__apdTelegramFeaturePatchLoaded = true;

  function byId(id) {
    return document.getElementById(id);
  }

  function esc(v) {
    return String(v || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/\"/g, '&quot;');
  }

  function planCode(raw) {
    return String(raw || '').trim().toUpperCase();
  }

  function isInsigne(raw) {
    return planCode(raw) === 'INSIGNE';
  }

  function planDisplayName(raw) {
    const key = planCode(raw);
    if (!key) return 'tu plan';
    if (key === 'FREE') return 'Gratis';
    if (key === 'COMPLETO') return 'Completo';
    if (key === 'TRIAL_14D') return 'Prueba de Completo';
    if (key === 'TRIAL_7D') return 'Prueba 7 días';
    if (key === 'PLUS') return 'Plus';
    if (key === 'PREMIUM' || key === 'PRO') return 'Premium';
    if (key === 'INSIGNE') return 'Completo (acceso heredado)';
    return key;
  }

  function safeAllowed(status, channel) {
    return status?.allowed_by_plan === true;
  }

  function normalizePhone(raw) {
    const digits = String(raw || '').replace(/\D+/g, '');
    if (!digits || digits.length < 8 || /x/i.test(String(raw || ''))) return '';
    return digits;
  }

  function whatsappBotUrl(status) {
    const direct = String(status?.bot_link || status?.whatsapp_link || status?.wa_link || status?.connect_url || status?.deep_link || '').trim();
    if (/^https?:\/\//i.test(direct)) return direct;
    const phone = normalizePhone(status?.bot_phone || status?.whatsapp_phone || status?.phone || status?.phone_e164 || status?.from_number || status?.business_phone || '');
    if (phone) return `https://wa.me/${phone}?text=ALERTAS`;
    return '';
  }

  function renderWhatsAppButton(status, label) {
    const url = whatsappBotUrl(status || {});
    if (!url) return '';
    return `<a class="btn btn-primary" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label || 'Abrir WhatsApp')}</a>`;
  }

  // Account identifier and authenticated bearer are distinct.
  function channelScope() {
    const owner = String(typeof window.obtenerToken === 'function' ? window.obtenerToken() || '' : '').trim();
    const bearer = String(typeof window.obtenerAuthBearer === 'function' ? window.obtenerAuthBearer() || '' : '').trim();
    return owner && bearer ? { owner, bearer } : null;
  }
  function channelScopeCurrent(scope) {
    const current = channelScope();
    return !!scope && !!current && scope.owner === current.owner && scope.bearer === current.bearer;
  }

  const TELEGRAM_LINK_ENDPOINT = '/api/telegram/link';
  const TELEGRAM_START_TOKEN = /^[A-Za-z0-9_-]{43}$/;

  function normalizedTelegramBotUsername(raw) {
    const username = String(raw || '').trim().replace(/^@+/, '');
    return /^[A-Za-z0-9_]{5,32}$/.test(username) ? username : '';
  }

  function telegramConnectionActionHtml(status, label, connected) {
    if (status?.link_endpoint === TELEGRAM_LINK_ENDPOINT) {
      const botUser = normalizedTelegramBotUsername(status?.bot_username);
      if (!botUser) return '';
      if (connected) {
        const href = `https://t.me/${botUser}`;
        return `<a class="btn btn-outline" href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(label || 'Abrir bot')}</a>`;
      }
      return `<button type="button" class="btn btn-primary" data-telegram-link-action="1" data-telegram-bot="${esc(botUser)}">${esc(label || 'Conectar Telegram')}</button>`;
    }
    return ''; // Never render legacy account-ID start links.
  }

  function telegramConnectionHint(status) {
    if (status?.link_endpoint === TELEGRAM_LINK_ENDPOINT) {
      const botUser = normalizedTelegramBotUsername(status?.bot_username);
      return botUser ? `Al conectar, generamos un enlace temporal al bot @${botUser}. Abrilo y tocá Iniciar dentro de 5 minutos.` : 'No pudimos verificar el nombre del bot anunciado. Actualizá el estado antes de vincular Telegram.';
    }
    return 'La vinculación segura todavía no está confirmada. Actualizá el panel antes de conectar Telegram.';
  }

  function validateTelegramLinkResponse(data, expectedBot) {
    const botUser = normalizedTelegramBotUsername(expectedBot);
    if (!botUser || data?.ok !== true || Number(data?.expires_in) !== 300) throw new Error('Enlace de Telegram no verificado');
    let url;
    try { url = new URL(String(data?.bot_link || '')); } catch { throw new Error('Enlace de Telegram no verificado'); }
    if (url.protocol !== 'https:' || url.hostname !== 't.me' || url.port || url.username || url.password || url.hash || url.pathname !== `/${botUser}`) throw new Error('Enlace de Telegram no verificado');
    const params = [...url.searchParams.entries()];
    if (params.length !== 1 || params[0][0] !== 'start' || !TELEGRAM_START_TOKEN.test(params[0][1])) throw new Error('Enlace de Telegram no verificado');
    return url.href;
  }

  window.APD_telegramConnectionActionHtml = telegramConnectionActionHtml;
  window.APD_telegramConnectionHint = telegramConnectionHint;
  window.APD_validateTelegramLinkResponse = validateTelegramLinkResponse;

  let telegramLinkInFlight = false;
  function bindTelegramLinkAction() {
    document.addEventListener('click', async event => {
      const button = event.target?.closest?.('[data-telegram-link-action]');
      if (!button) return;
      event.preventDefault();
      if (button.disabled || telegramLinkInFlight) return;
      const botUser = normalizedTelegramBotUsername(button.dataset.telegramBot);
      const session = channelScope();
      if (!botUser || !session || typeof window.workerFetchJson !== 'function') {
        const note = byId('telegram-pref-note');
        if (note) note.textContent = 'Tu sesión o el bot no pudieron verificarse. Actualizá el panel e intentá nuevamente.';
        return;
      }
      const originalLabel = button.textContent || 'Conectar Telegram';
      telegramLinkInFlight = true;
      button.disabled = true;
      button.textContent = 'Generando enlace...';
      try {
        const result = await window.workerFetchJson(TELEGRAM_LINK_ENDPOINT, { method: 'POST', headers: { Authorization: 'Bearer ' + session.bearer }, body: JSON.stringify({}), credentials: 'omit', redirect: 'error', cache: 'no-store' });
        if (!channelScopeCurrent(session)) throw new Error('La sesión cambió');
        const href = validateTelegramLinkResponse(result, botUser);
        window.location.assign(href);
      } catch {
        if (channelScopeCurrent(session)) {
          const note = byId('telegram-pref-note');
          if (note) note.textContent = 'No pudimos generar un enlace temporal verificado. Actualizá el estado e intentá nuevamente.';
        }
      } finally {
        telegramLinkInFlight = false;
        button.disabled = false;
        button.textContent = originalLabel;
      }
    });
  }
  function patchPlanesPayload(data) {
    // Catalog flags are authoritative; do not rewrite commercial entitlements.
    return data;
  }

  function patchWorkerFetchJson() {
    if (typeof window.workerFetchJson !== 'function' || window.workerFetchJson.__apdChannelsPatched) return;
    const original = window.workerFetchJson;

    window.workerFetchJson = async function () {
      const path = String(arguments[0] || '');
      const data = await original.apply(this, arguments);
      if (path === '/api/planes' || path.startsWith('/api/planes?')) {
        return patchPlanesPayload(data);
      }
      return data;
    };

    window.workerFetchJson.__apdChannelsPatched = true;
  }

  async function fetchTelegramStatus(scope) {
    if (!channelScopeCurrent(scope) || typeof window.workerFetchJson !== 'function') return null;
    try {
      const data = await window.workerFetchJson('/api/telegram/status', {headers:{Authorization:'Bearer '+scope.bearer},credentials:'omit',redirect:'error',cache:'no-store'});
      return channelScopeCurrent(scope) ? data : null;
    } catch { return null; }
  }

  async function fetchWhatsAppStatus(scope) {
    if (!channelScopeCurrent(scope) || typeof window.workerFetchJson !== 'function') return null;
    try {
      const data = await window.workerFetchJson('/api/whatsapp/status', {headers:{Authorization:'Bearer '+scope.bearer},credentials:'omit',redirect:'error',cache:'no-store'});
      return channelScopeCurrent(scope) ? data : null;
    } catch { return null; }
  }

  function requestedFlag(status, fallback) {
    if (status && typeof status.alerts_requested === 'boolean') return status.alerts_requested;
    return !!fallback;
  }

  function findChecksHost(form) {
    const email = byId('pref-alertas-email');
    const whatsapp = byId('pref-alertas-whatsapp');
    const emailHost = email?.closest('label')?.parentElement;
    const whatsappHost = whatsapp?.closest('label')?.parentElement;

    if (emailHost && whatsappHost && emailHost === whatsappHost) return emailHost;
    if (emailHost) return emailHost;
    if (whatsappHost) return whatsappHost;
    return form.querySelector('.checks-grid') || form;
  }

  function ensureInlineCheck(form, id, labelText, afterId) {
    const host = findChecksHost(form);
    if (!host) return null;

    let input = byId(id);
    let label = input?.closest('label') || null;

    if (!label) {
      label = document.createElement('label');
      label.className = 'apd-inline-check';
      input = document.createElement('input');
      input.type = 'checkbox';
      input.id = id;
      label.appendChild(input);
      label.appendChild(document.createTextNode(` ${labelText}`));
    } else {
      label.classList.add('apd-inline-check');
      const textNode = Array.from(label.childNodes).find((node) => node.nodeType === Node.TEXT_NODE);
      if (textNode) {
        textNode.textContent = ` ${labelText}`;
      } else if (!label.textContent.includes(labelText)) {
        label.appendChild(document.createTextNode(` ${labelText}`));
      }
    }

    const afterLabel = byId(afterId)?.closest('label');
    if (afterLabel && afterLabel.parentElement === host) {
      if (afterLabel.nextSibling !== label) {
        host.insertBefore(label, afterLabel.nextSibling);
      }
    } else if (label.parentElement !== host) {
      host.appendChild(label);
    }

    label.style.display = '';
    label.style.marginRight = '18px';
    label.style.whiteSpace = 'nowrap';
    return input;
  }

  function ensureBoxes(form) {
    if (!form || byId('telegram-pref-box')) return;

    const actions = form.querySelector('.form-actions');
    if (!actions) return;

    const telegramBox = document.createElement('div');
    telegramBox.id = 'telegram-pref-box';
    telegramBox.className = 'channel-pref-box';
    telegramBox.style.cssText = 'margin-top:12px;padding:14px;border:1px solid rgba(15,52,96,.12);border-radius:14px;background:#fff';
    telegramBox.innerHTML = [
      '<div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:center">',
      '<strong style="color:#0f3460">📨 Telegram</strong>',
      '<span id="telegram-pref-pill" style="display:inline-block;padding:6px 10px;border-radius:999px;background:#eef4ff;color:#0f3460;border:1px solid #d6e4ff;font-size:12px;font-weight:700">Disponible</span>',
      '</div>',
      '<div id="telegram-pref-note" style="font-size:13px;line-height:1.45;color:#475569;margin-top:8px"></div>',
      '<div id="telegram-pref-actions" style="display:flex;gap:10px;flex-wrap:wrap;margin-top:10px"></div>',
      '<div id="telegram-pref-mini" style="font-size:12px;color:#64748b;margin-top:8px"></div>'
    ].join('');

    const whatsappBox = document.createElement('div');
    whatsappBox.id = 'whatsapp-pref-box';
    whatsappBox.className = 'channel-pref-box';
    whatsappBox.style.cssText = 'margin-top:12px;padding:14px;border:1px solid rgba(15,52,96,.12);border-radius:14px;background:#fff';
    whatsappBox.innerHTML = [
      '<div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:center">',
      '<strong style="color:#0f3460">💬 WhatsApp</strong>',
      '<span id="whatsapp-pref-pill" style="display:inline-block;padding:6px 10px;border-radius:999px;background:#eef4ff;color:#0f3460;border:1px solid #d6e4ff;font-size:12px;font-weight:700">Disponible</span>',
      '</div>',
      '<div id="whatsapp-pref-note" style="font-size:13px;line-height:1.45;color:#475569;margin-top:8px"></div>',
      '<div id="whatsapp-pref-actions" style="display:flex;gap:10px;flex-wrap:wrap;margin-top:10px"></div>',
      '<div id="whatsapp-pref-mini" style="font-size:12px;color:#64748b;margin-top:8px"></div>'
    ].join('');

    actions.parentNode.insertBefore(telegramBox, actions);
    actions.parentNode.insertBefore(whatsappBox, actions);
  }

  function ensureUi() {
    const form = byId('form-preferencias');
    if (!form) return;
    ensureInlineCheck(form, 'pref-alertas-telegram', 'Avisar por Telegram', 'pref-alertas-whatsapp');
    ensureInlineCheck(form, 'pref-alertas-whatsapp', 'Avisar por WhatsApp', 'pref-alertas-email');
    ensureBoxes(form);
  }

  function setPill(pill, text, bg, color, border) {
    if (!pill) return;
    pill.textContent = text;
    pill.style.background = bg;
    pill.style.color = color;
    pill.style.borderColor = border;
  }

  function renderTelegramStatus(status, requested) {
    ensureUi();
    const pill = byId('telegram-pref-pill');
    const note = byId('telegram-pref-note');
    const actions = byId('telegram-pref-actions');
    const mini = byId('telegram-pref-mini');
    const checkbox = byId('pref-alertas-telegram');
    if (!pill || !note || !actions || !mini || !checkbox) return;

    const connected = !!status?.connected;
    const masked = String(status?.chat_id_masked || '').trim();
    const user = String(status?.username || '').trim();
    const allowedByPlan = safeAllowed(status, 'telegram');
    const planName = planDisplayName(status?.plan_name || status?.plan_code || '');
    const isRequested = !!requested;

    checkbox.disabled = !allowedByPlan;
    checkbox.checked = allowedByPlan ? isRequested : false;

    if (!allowedByPlan) {
      setPill(pill, 'Según plan', '#f8fafc', '#475569', '#cbd5e1');
      note.textContent = `Telegram depende de los permisos vigentes de tu plan. Si el estado no coincide, recargá Preferencias.`;
      actions.innerHTML = '';
      mini.textContent = planName ? `Plan detectado: ${planName}` : '';
      return;
    }

    if (connected) {
      setPill(
        pill,
        isRequested ? 'Conectado y activo' : 'Conectado',
        isRequested ? '#ecfdf3' : '#eef4ff',
        isRequested ? '#166534' : '#0f3460',
        isRequested ? '#bbf7d0' : '#d6e4ff'
      );
      note.textContent = isRequested
        ? 'Telegram está vinculado para consultas manuales. Escribí ALERTAS en el bot.'
        : 'Telegram está vinculado. Podés consultar escribiendo ALERTAS en el bot.';
      actions.innerHTML = telegramConnectionActionHtml(status, 'Abrir bot', true);
      mini.textContent = [planName ? `Plan: ${planName}` : '', masked ? `Chat: ${masked}` : '', user ? `Usuario: @${user}` : '']
        .filter(Boolean)
        .join(' · ');
      return;
    }

    setPill(pill, isRequested ? 'Pendiente de conexión' : 'Disponible', '#fff7ed', '#9a3412', '#fed7aa');
    note.textContent = telegramConnectionHint(status);
    actions.innerHTML = telegramConnectionActionHtml(status, 'Conectar Telegram', false);
    mini.textContent = `Incluido en ${planName || 'tu plan'}.`;
  }

  function renderWhatsAppStatus(status, requested) {
    ensureUi();
    const pill = byId('whatsapp-pref-pill');
    const note = byId('whatsapp-pref-note');
    const actions = byId('whatsapp-pref-actions');
    const mini = byId('whatsapp-pref-mini');
    const checkbox = byId('pref-alertas-whatsapp');
    if (!pill || !note || !actions || !mini || !checkbox) return;

    const allowedByPlan = safeAllowed(status, 'whatsapp');
    const connected = !!status?.connected;
    const planName = planDisplayName(status?.plan_name || status?.plan_code || '');
    const phoneMasked = String(status?.phone_masked || '').trim();
    const connectHint = String(status?.connect_hint || '').trim();
    const botButton = renderWhatsAppButton(status, connected ? 'Abrir bot de WhatsApp' : 'Conectar WhatsApp');
    const isRequested = !!requested;

    checkbox.disabled = !allowedByPlan;
    checkbox.checked = allowedByPlan ? isRequested : false;

    if (!allowedByPlan) {
      setPill(pill, 'Según plan', '#f8fafc', '#475569', '#cbd5e1');
      note.textContent = 'WhatsApp depende del acceso confirmado por el servidor.';
      actions.innerHTML = botButton;
      mini.textContent = planName ? `Plan detectado: ${planName}` : '';
      return;
    }

    if (connected) {
      setPill(
        pill,
        isRequested ? 'Conectado y activo' : 'Conectado',
        isRequested ? '#ecfdf3' : '#eef4ff',
        isRequested ? '#166534' : '#0f3460',
        isRequested ? '#bbf7d0' : '#d6e4ff'
      );
      note.textContent = isRequested
        ? 'WhatsApp quedó listo para consultas desde el número vinculado. Escribí ALERTAS en el bot para pedir tus alertas del momento.'
        : 'WhatsApp ya está vinculado, pero el canal está apagado en tus preferencias. Igual podés abrir el bot y escribir ALERTAS.';
      actions.innerHTML = botButton;
      mini.textContent = [planName ? `Plan: ${planName}` : '', phoneMasked ? `Número: ${phoneMasked}` : '']
        .filter(Boolean)
        .join(' · ');
      return;
    }

    setPill(pill, isRequested ? 'Pendiente de conexión' : 'Disponible', '#fff7ed', '#9a3412', '#fed7aa');
    note.textContent = connectHint || 'WhatsApp está disponible según tu plan. Abrí el bot, escribí ALERTAS y seguí las indicaciones.';
    actions.innerHTML = botButton;
    mini.textContent = planName ? `Incluido en ${planName}.` : '';
  }

  function renderChannelSummary(pref) {
    const tgCode = pref.telegram_plan_code || pref.telegram_plan_name || '';
    const telegramAllowed = pref.telegram_allowed_by_plan === true;
    const telegramRequested = !!pref.alertas_telegram;
    const telegramLabel = !telegramAllowed
      ? 'Según plan'
      : pref.telegram_connected
        ? (telegramRequested ? 'Conectado y activo' : 'Conectado')
        : (telegramRequested ? 'Pendiente de conexión' : 'Disponible');

    const waCode = pref.whatsapp_plan_code || pref.whatsapp_plan_name || '';
    const whatsappAllowed = pref.whatsapp_allowed_by_plan === true;
    const whatsappRequested = !!pref.alertas_whatsapp;
    const whatsappLabel = !whatsappAllowed
      ? 'Según plan'
      : pref.whatsapp_connected
        ? (whatsappRequested ? 'Conectado y activo' : 'Conectado')
        : (whatsappRequested ? 'Pendiente de conexión' : 'Disponible');

    const resumen = byId('panel-preferencias-resumen');
    if (resumen) {
      let tg = resumen.querySelector('[data-telegram-summary="1"]');
      if (!tg) {
        resumen.insertAdjacentHTML('beforeend', '<p data-telegram-summary="1"><strong>Telegram:</strong> -</p>');
        tg = resumen.querySelector('[data-telegram-summary="1"]');
      }
      if (tg) tg.innerHTML = `<strong>Telegram:</strong> ${esc(telegramLabel)}`;

      let wa = resumen.querySelector('[data-whatsapp-summary="1"]');
      if (!wa) {
        resumen.insertAdjacentHTML('beforeend', '<p data-whatsapp-summary="1"><strong>WhatsApp:</strong> -</p>');
        wa = resumen.querySelector('[data-whatsapp-summary="1"]');
      }
      if (wa) wa.innerHTML = `<strong>WhatsApp:</strong> ${esc(whatsappLabel)}`;
    }
  }

  let lastTelegramStatus = null;
  let lastWhatsAppStatus = null;

  function patchFunctions() {
    patchWorkerFetchJson();

    if (typeof window.buildPreferenciasPayload === 'function' && !window.buildPreferenciasPayload.__channelsPatched) {
      const orig = window.buildPreferenciasPayload;
      window.buildPreferenciasPayload = function () {
        const out = orig.apply(this, arguments) || {};
        out.alertas_telegram = !!byId('pref-alertas-telegram')?.checked;
        out.alertas_whatsapp = !!byId('pref-alertas-whatsapp')?.checked;
        return out;
      };
      window.buildPreferenciasPayload.__channelsPatched = true;
    }

    if (typeof window.obtenerPreferenciasPorUserId === 'function' && !window.obtenerPreferenciasPorUserId.__channelsPatched) {
      const orig = window.obtenerPreferenciasPorUserId;
      window.obtenerPreferenciasPorUserId = async function (userId) {
        const scope = channelScope();
        if (!scope || scope.owner !== String(userId || '').trim()) throw new Error('Sesión de canales no verificada');
        const pref = await orig.apply(this, arguments) || {};
        if (!channelScopeCurrent(scope)) throw new Error('La sesión cambió');
        const [tg, wa] = await Promise.all([
          fetchTelegramStatus(scope),
          fetchWhatsAppStatus(scope)
        ]);
        if (!channelScopeCurrent(scope)) throw new Error('La sesión cambió');

        if (typeof pref.alertas_telegram !== 'boolean') {
          pref.alertas_telegram = requestedFlag(tg, false);
        }
        if (typeof pref.alertas_whatsapp !== 'boolean') {
          pref.alertas_whatsapp = requestedFlag(wa, false);
        }

        if (tg) {
          pref.telegram_connected = !!tg.connected;
          pref.telegram_allowed_by_plan = safeAllowed(tg, 'telegram');
          pref.telegram_plan_name = tg.plan_name || tg.plan_code || '';
          pref.telegram_plan_code = tg.plan_code || '';
          pref.telegram_bot_link = ''; // Never store a legacy start link.
          pref.telegram_link_endpoint = tg.link_endpoint || '';
          pref.telegram_bot_username = tg.bot_username || '';
          pref.telegram_chat_id_masked = tg.chat_id_masked || '';
          pref.telegram_username = tg.username || '';
        } else {
          pref.telegram_allowed_by_plan = false;
        }

        if (wa) {
          pref.whatsapp_connected = !!wa.connected;
          pref.whatsapp_allowed_by_plan = safeAllowed(wa, 'whatsapp');
          pref.whatsapp_plan_name = wa.plan_name || wa.plan_code || '';
          pref.whatsapp_plan_code = wa.plan_code || '';
          pref.whatsapp_phone_masked = wa.phone_masked || '';
          pref.whatsapp_connect_hint = wa.connect_hint || '';
          pref.whatsapp_bot_link = wa.bot_link || wa.whatsapp_link || wa.wa_link || wa.connect_url || wa.deep_link || '';
          pref.whatsapp_bot_phone = wa.bot_phone || wa.whatsapp_phone || wa.phone || wa.phone_e164 || wa.from_number || wa.business_phone || '';
        }

        return pref;
      };
      window.obtenerPreferenciasPorUserId.__channelsPatched = true;
    }

    if (typeof window.cargarPrefsEnFormulario === 'function' && !window.cargarPrefsEnFormulario.__channelsPatched) {
      const orig = window.cargarPrefsEnFormulario;
      window.cargarPrefsEnFormulario = function (data) {
        const out = orig.apply(this, arguments);
        ensureUi();

        const pref = data?.preferencias || {};
        const tgRequested = !!pref.alertas_telegram;
        const waRequested = !!pref.alertas_whatsapp;

        const tgCheck = byId('pref-alertas-telegram');
        const waCheck = byId('pref-alertas-whatsapp');
        if (tgCheck) tgCheck.checked = tgRequested;
        if (waCheck) waCheck.checked = waRequested;

        lastTelegramStatus = {
          connected: !!pref.telegram_connected,
          allowed_by_plan: pref.telegram_allowed_by_plan === true,
          plan_name: pref.telegram_plan_name || '',
          plan_code: pref.telegram_plan_code || '',
          bot_link: pref.telegram_bot_link || '',
          link_endpoint: pref.telegram_link_endpoint || '',
          bot_username: pref.telegram_bot_username || '',
          chat_id_masked: pref.telegram_chat_id_masked || '',
          username: pref.telegram_username || ''
        };

        lastWhatsAppStatus = {
          connected: !!pref.whatsapp_connected,
          allowed_by_plan: pref.whatsapp_allowed_by_plan === true,
          plan_name: pref.whatsapp_plan_name || '',
          plan_code: pref.whatsapp_plan_code || '',
          phone_masked: pref.whatsapp_phone_masked || '',
          connect_hint: pref.whatsapp_connect_hint || '',
          bot_link: pref.whatsapp_bot_link || '',
          bot_phone: pref.whatsapp_bot_phone || ''
        };

        renderTelegramStatus(lastTelegramStatus, tgRequested);
        renderWhatsAppStatus(lastWhatsAppStatus, waRequested);

        renderChannelSummary(pref);
        return out;
      };
      window.cargarPrefsEnFormulario.__channelsPatched = true;
    }
  }

  function bindPreviewOnChange(id, type) {
    const box = byId(id);
    if (!box || box.dataset.channelsBound === '1') return;
    box.addEventListener('change', () => {
      const requested = !!box.checked;
      if (type === 'telegram') {
        renderTelegramStatus(lastTelegramStatus || { allowed_by_plan: false }, requested);
      } else {
        renderWhatsAppStatus(lastWhatsAppStatus || { allowed_by_plan: false }, requested);
      }
    });
    box.dataset.channelsBound = '1';
  }

  function boot() {
    bindTelegramLinkAction();
    let tries = 0;
    const tick = () => {
      tries += 1;
      ensureUi();
      patchFunctions();
      bindPreviewOnChange('pref-alertas-telegram', 'telegram');
      bindPreviewOnChange('pref-alertas-whatsapp', 'whatsapp');
      if (tries < 20 && (!byId('form-preferencias') || typeof window.buildPreferenciasPayload !== 'function')) {
        setTimeout(tick, 500);
      }
    };
    tick();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})();